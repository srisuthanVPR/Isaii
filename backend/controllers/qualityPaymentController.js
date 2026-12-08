const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { Types } = require('mongoose');
const env = require('../config/env');
const {
  QualityReport,
  ProductionTask,
  Payment,
  Artisan,
  Attendance,
  ApprovalRequest,
} = require('../models');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { callAiService } = require('../services/aiClient');
const { calculateArtisanWage } = require('../services/financeService');
const { logAudit, createNotification } = require('../services/auditService');

// ---- Quality Inspection ----
const qualityScope = (req) => {
  const scope = req.effectiveClusterId ? { clusterId: req.effectiveClusterId } : {};
  if (req.user.role === 'artisan') {
    if (!req.artisanProfile) throw new ApiError(403, 'Artisan profile required');
    scope.artisanId = req.artisanProfile._id;
  }
  return scope;
};
exports.listQualityReports = asyncHandler(async (req, res) => {
  const filter = qualityScope(req);
  if (req.query.humanDecision) filter.humanDecision = req.query.humanDecision;

  const reports = await QualityReport.find(filter)
    .populate('artisanId', 'fullName artisanCode')
    .populate('taskId', 'taskCode title targetQuantity')
    .populate('orderId', 'orderNumber productName')
    .sort({ createdAt: -1 })
    .lean();

  return sendSuccess(res, reports);
});

exports.inspectProductImage = asyncHandler(async (req, res) => {
  const { taskId, batchSize = 1, idempotencyKey, imageUrl: providedImageUrl } = req.body;

  if (idempotencyKey) {
    const dup = await QualityReport.findOne({ ...qualityScope(req), idempotencyKey }).lean();
    if (dup) return sendSuccess(res, { report: dup, aiMeta: null }, 'Inspection already submitted');
  }

  const task = await ProductionTask.findOne({ ...qualityScope(req), _id: taskId }).lean();
  if (!task) throw new ApiError(404, 'Production task not found');

  const artisanId = req.artisanProfile?._id || task.artisanId || req.body.artisanId;
  if (!artisanId) throw new ApiError(400, 'artisanId is required');

  const qty = Number(batchSize);
  if (!Number.isSafeInteger(qty) || qty < 1) throw new ApiError(400, 'Batch size must be a positive whole number');

  const reportId = new Types.ObjectId();
  const storedImage = req.file && !req.file.filename
    ? { bytes: req.file.buffer, contentType: req.file.mimetype }
    : undefined;
  const imageUrl = storedImage
    ? `/api/quality/${reportId}/images/inspection`
    : req.file ? `/uploads/${req.file.filename}` : providedImageUrl || '/uploads/sample-fabric-inspection.png';

  const aiInspection = await callAiService(
    '/ai/detect-defects',
    {
      task_id: String(task._id),
      image_url: imageUrl,
      image_base64: req.file?.buffer.toString('base64') || null,
    },
    async () => ({
      operating_mode: 'demonstration_opencv_heuristic',
      disclaimer: 'The AI service was unavailable. No automated inspection was performed.',
      quality_score: 0,
      ai_status: 'Review Required',
      defects: [],
      recommended_action: 'Inspect the product manually before sign-off.',
    })
  );

  const aiStatus = aiInspection.ai_status || 'Review Required';
  const approvedUnits = aiStatus === 'Pass' ? qty : 0;
  const rejectedUnits = aiStatus === 'Fail' ? qty : 0;

  const report = await QualityReport.create({
    _id: reportId,
    reportNumber: `QC-${randomUUID()}`,
    clusterId: task.clusterId,
    taskId: task._id,
    orderId: task.orderId,
    artisanId,
    productionBatch: req.body.productionBatch || task.taskCode,
    materialBatch: req.body.materialBatch || 'BATCH-2026-1',
    manufacturingStage: req.body.manufacturingStage || task.manufacturingStage || 'Finishing',
    machineName: req.body.machineName || task.machineName || 'Loom / Inspection Table',
    imageUrl,
    inspectionImage: storedImage,
    batchSize: qty,
    approvedUnits,
    rejectedUnits,
    qualityScore: aiInspection.quality_score ?? 0,
    aiStatus,
    operatingMode: aiInspection.operating_mode || 'demonstration_opencv_heuristic',
    defects: aiInspection.defects || [],
    recommendedAction: aiInspection.recommended_action || 'Human inspection recommended.',
    humanDecision: 'pending',
    idempotencyKey: idempotencyKey || undefined,
  });

  if (aiStatus !== 'Pass') {
    await ApprovalRequest.create({
      clusterId: task.clusterId,
      requestType: 'quality_rejection',
      referenceId: report._id,
      referenceModel: 'QualityReport',
      title: `Quality Review Required: ${report.reportNumber}`,
      description: `AI flagged ${aiStatus} (${report.defects.map((d) => d.category).join(', ') || 'anomaly'}). Human approval required before final rejection or rework.`,
      requestedByAgent: 'quality_monitoring_agent',
      payload: { taskId: task._id, reportId: report._id },
    });
  }

  const publicReport = report.toObject();
  delete publicReport.inspectionImage;
  return sendSuccess(res, { report: publicReport, aiMeta: aiInspection }, 'Quality inspection submitted for review', 201);
});

exports.reviewQualityReport = asyncHandler(async (req, res) => {
  const { humanDecision, reviewNotes = '', approvedUnits, rejectedUnits } = req.body;
  if (!['approved', 'rework_required', 'rejected'].includes(humanDecision)) {
    throw new ApiError(400, 'Invalid humanDecision');
  }

  const report = await QualityReport.findById(req.params.id);
  if (!report) throw new ApiError(404, 'Quality report not found');

  if (req.user.role === 'cluster_admin' && String(report.clusterId) !== String(req.user.clusterId)) {
    throw new ApiError(403, 'Cross-cluster quality decision forbidden');
  }

  report.humanDecision = humanDecision;
  report.reviewedBy = req.user._id;
  report.reviewedAt = new Date();
  report.reviewNotes = reviewNotes;
  if (approvedUnits !== undefined) report.approvedUnits = Number(approvedUnits);
  if (rejectedUnits !== undefined) report.rejectedUnits = Number(rejectedUnits);

  const task = await ProductionTask.findById(report.taskId);
  let reworkTask = null;

  if (humanDecision === 'approved') {
    report.approvedUnits = report.approvedUnits || report.batchSize;
    report.rejectedUnits = 0;
    if (task) {
      task.approvedQuantity += report.approvedUnits;
      if (task.approvedQuantity >= task.targetQuantity) task.status = 'completed';
      await task.save();
    }
  } else if (humanDecision === 'rework_required' || humanDecision === 'rejected') {
    const qtyToRework = Math.max(1, report.rejectedUnits || report.batchSize);
    if (task) {
      task.rejectedQuantity += qtyToRework;
      await task.save();
      reworkTask = await ProductionTask.create({
        taskCode: `RWK-${Date.now().toString().slice(-6)}`,
        clusterId: task.clusterId,
        orderId: task.orderId,
        productId: task.productId,
        artisanId: task.artisanId,
        title: `Rework: ${task.title}`,
        requiredSkill: task.requiredSkill,
        targetQuantity: qtyToRework,
        dailyTarget: Math.min(qtyToRework, task.dailyTarget || 5),
        estimatedHours: Math.max(2, Math.ceil(qtyToRework * 0.8)),
        priority: 'high',
        status: 'rework',
        deadline: task.deadline,
        isRework: true,
        parentTaskId: task._id,
      });
      report.reworkTaskId = reworkTask._id;
    }
  }

  await report.save();
  await logAudit({
    req,
    action: 'QUALITY_DECISION',
    resourceType: 'QualityReport',
    resourceId: report._id,
    clusterId: report.clusterId,
    details: { humanDecision },
  });

  return sendSuccess(res, { report, reworkTask }, `Quality report marked ${humanDecision}`);
});

exports.getInspectionImage = asyncHandler(async (req, res) => {
  const field = { inspection: 'inspectionImage', repair: 'repairImage' }[req.params.stage];
  if (!['inspectionImage', 'repairImage'].includes(field)) throw new ApiError(404, 'Inspection photograph not found');
  const report = await QualityReport.findOne({ ...qualityScope(req), _id: req.params.id })
    .select(`+${field}.bytes`);
  const image = report?.get(field);
  if (!image?.bytes) throw new ApiError(404, 'Inspection photograph not found');
  return res.set('Cache-Control', 'private, no-store').type(image.contentType).send(image.bytes);
});

exports.submitPostRepairInspection = asyncHandler(async (req, res) => {
  const report = await QualityReport.findOne({ ...qualityScope(req), _id: req.params.id })
    .select('+inspectionImage.bytes');
  if (!report) throw new ApiError(404, 'Quality report not found');
  if (!req.file && !req.body?.postRepairImageUrl) throw new ApiError(400, 'Attach a post-repair photograph');

  const storedImage = req.file && !req.file.filename
    ? { bytes: req.file.buffer, contentType: req.file.mimetype }
    : undefined;
  const postImageUrl = storedImage
    ? `/api/quality/${report.id}/images/repair`
    : req.file ? `/uploads/${req.file.filename}` : req.body.postRepairImageUrl;
  const postBase64 = req.file?.buffer.toString('base64');

  let preBase64 = report.inspectionImage?.bytes?.toString('base64');
  if (!preBase64 && report.imageUrl?.startsWith('/uploads/')) {
    const prePath = path.join(env.uploadDir, path.basename(report.imageUrl));
    preBase64 = await fs.readFile(prePath, 'base64').catch(() => null);
  }

  const ssimRes = await callAiService(
    '/ai/compare-repair',
    { pre_image_base64: preBase64 || null, post_image_base64: postBase64 || null },
    async () => ({
      ssim_score: null,
      comparable: false,
      note: 'Aligned pre/post images unavailable; supervisor visual inspection required.',
    })
  );

  report.postRepairImageUrl = postImageUrl;
  report.repairImage = storedImage;
  report.ssimScore = ssimRes.ssim_score;
  report.ssimComparisonNote = ssimRes.note;
  report.humanDecision = 'pending';
  await report.save();

  if (report.reworkTaskId) {
    await ProductionTask.findByIdAndUpdate(report.reworkTaskId, { status: 'quality_check' });
  }

  const publicReport = report.toObject();
  delete publicReport.inspectionImage;
  delete publicReport.repairImage;
  return sendSuccess(res, { report: publicReport, ssim: ssimRes }, 'Post-repair photograph submitted for supervisor approval');
});

exports.getQualityAnalytics = asyncHandler(async (req, res) => {
  const filter = req.effectiveClusterId ? { clusterId: req.effectiveClusterId } : {};
  const [reports, reworkTasks] = await Promise.all([
    QualityReport.find(filter).lean(),
    ProductionTask.find({ ...filter, isRework: true }).lean(),
  ]);

  const totalUnits = reports.reduce((s, r) => s + (r.batchSize || 0), 0);
  const firstPassApproved = reports.filter((r) => !r.postRepairImageUrl && r.humanDecision === 'approved').reduce((s, r) => s + (r.approvedUnits || 0), 0);
  const firstPassYield = totalUnits > 0 ? Math.round((firstPassApproved / totalUnits) * 1000) / 10 : 100;
  const reworkQty = reworkTasks.reduce((s, t) => s + (t.targetQuantity || 0), 0);
  const reworkCost = reports.reduce((s, r) => s + (r.reworkCostInr || 0), 0) + reworkQty * 45;

  const defectFreq = {};
  const batchIssues = {};
  reports.forEach((r) => {
    (r.defects || []).forEach((d) => {
      defectFreq[d.category] = (defectFreq[d.category] || 0) + 1;
    });
    if (r.aiStatus !== 'Pass' || r.rejectedUnits > 0) {
      const b = r.materialBatch || 'Unknown Batch';
      batchIssues[b] = (batchIssues[b] || 0) + 1;
    }
  });

  const paretoData = Object.entries(defectFreq)
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const materialBatchTrends = Object.entries(batchIssues).map(([batch, issueCount]) => ({ batch, issueCount }));

  return sendSuccess(res, {
    firstPassYieldPercent: firstPassYield,
    totalInspectedUnits: totalUnits,
    reworkQuantity: reworkQty,
    reworkCostInr: reworkCost,
    paretoData,
    materialBatchTrends,
    preventiveRecommendation:
      paretoData[0]
        ? `Recurring issue: ${paretoData[0].category} (${paretoData[0].count} occurrences). Inspect associated material batches and machine calibration.`
        : 'Quality yield within acceptable threshold.',
  });
});

// ---- Artisan Payments ----
exports.listPayments = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role === 'artisan') {
    if (!req.artisanProfile) throw new ApiError(403, 'Artisan profile not found');
    filter.artisanId = req.artisanProfile._id;
    filter.recipientType = 'artisan';
  } else if (req.user.role === 'supplier') {
    if (!req.supplierProfile) throw new ApiError(403, 'Supplier profile not found');
    filter.supplierId = req.supplierProfile._id;
    filter.recipientType = 'supplier';
  } else if (req.effectiveClusterId) {
    filter.clusterId = req.effectiveClusterId;
  }

  if (req.query.status) filter.status = req.query.status;

  const payments = await Payment.find(filter)
    .populate('artisanId', 'fullName artisanCode wageType pieceRatePerUnit')
    .populate('supplierId', 'name supplierCode')
    .sort({ createdAt: -1 })
    .lean();

  return sendSuccess(res, payments);
});

exports.calculateAndCreateArtisanPayment = asyncHandler(async (req, res) => {
  const { artisanId, periodStart, periodEnd, approvedUnitsOverride, deductions = 0 } = req.body;
  const artisan = await Artisan.findById(artisanId).lean();
  if (!artisan) throw new ApiError(404, 'Artisan not found');

  if (req.user.role === 'cluster_admin' && String(artisan.clusterId) !== String(req.user.clusterId)) {
    throw new ApiError(403, 'Cross-cluster payroll creation forbidden');
  }

  const start = periodStart ? new Date(periodStart) : new Date(Date.now() - 7 * 86400000);
  const end = periodEnd ? new Date(periodEnd) : new Date();
  const periodKey = req.body.periodKey || `${artisan._id}:${start.toISOString().slice(0, 10)}:${end.toISOString().slice(0, 10)}`;

  const existingDuplicate = await Payment.findOne({ periodKey, status: { $ne: 'rejected' } }).lean();
  if (existingDuplicate && req.body.allowDuplicate !== true) {
    throw new ApiError(409, `Duplicate wage calculation blocked for artisan period ${periodKey} (${existingDuplicate.paymentNumber})`);
  }

  const [approvedReports, attendanceRows] = await Promise.all([
    QualityReport.find({
      artisanId: artisan._id,
      humanDecision: 'approved',
      createdAt: { $gte: start, $lte: end },
    }).lean(),
    Attendance.find({
      artisanId: artisan._id,
      date: { $gte: start.toISOString().slice(0, 10), $lte: end.toISOString().slice(0, 10) },
      status: { $in: ['present', 'half_day'] },
    }).lean(),
  ]);

  const approvedUnits =
    approvedUnitsOverride !== undefined
      ? Number(approvedUnitsOverride)
      : approvedReports.reduce((sum, r) => sum + (r.approvedUnits || 0), 0);

  const daysWorked = attendanceRows.reduce((sum, a) => sum + (a.status === 'half_day' ? 0.5 : 1), 0);
  const hoursWorked = attendanceRows.reduce((sum, a) => sum + (a.hoursWorked || 8), 0);
  const overtimeHours = attendanceRows.reduce((sum, a) => sum + (a.overtimeHours || 0), 0);

  const calc = calculateArtisanWage({
    wageType: artisan.wageType,
    approvedUnits,
    pieceRatePerUnit: artisan.pieceRatePerUnit,
    daysWorked,
    dailyWageRate: artisan.dailyWageRate,
    hoursWorked,
    hourlyWageRate: artisan.hourlyWageRate || 85,
    overtimeHours,
    overtimeHourlyRate: artisan.overtimeHourlyRate,
    deductions,
  });

  const payment = await Payment.create({
    paymentNumber: `PAY-${Date.now().toString().slice(-6)}`,
    clusterId: artisan.clusterId,
    recipientType: 'artisan',
    artisanId: artisan._id,
    periodStart: start,
    periodEnd: end,
    periodKey,
    ...calc,
    status: 'pending_approval',
    auditHistory: [{ action: 'created', by: req.user._id, note: calc.calculationBreakdown }],
  });

  await ApprovalRequest.create({
    clusterId: artisan.clusterId,
    requestType: 'payment',
    referenceId: payment._id,
    referenceModel: 'Payment',
    title: `Artisan Wage Approval: ${artisan.fullName} (₹${payment.totalAmount})`,
    description: calc.calculationBreakdown,
    requestedByUser: req.user._id,
    payload: { paymentId: payment._id, totalAmount: payment.totalAmount },
  });

  return sendSuccess(res, payment, 'Payment calculated deterministically and queued for approval', 201);
});

exports.approveAndPay = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id);
  if (!payment) throw new ApiError(404, 'Payment record not found');

  if (req.user.role === 'cluster_admin' && String(payment.clusterId) !== String(req.user.clusterId)) {
    throw new ApiError(403, 'Cross-cluster payment approval forbidden');
  }

  const { action = 'pay' } = req.body;
  payment.approvedBy = req.user._id;
  payment.approvedAt = new Date();

  if (action === 'approve') {
    payment.status = 'approved';
  } else {
    payment.status = 'paid';
    payment.paidAt = new Date();
    payment.simulatedTransactionRef = `SIM-UPI-${Date.now().toString().slice(-8)}`;
  }

  await payment.save();

  if (payment.artisanId) {
    const artisan = await Artisan.findById(payment.artisanId).lean();
    if (artisan) {
      await createNotification({
        userId: artisan.userId,
        clusterId: payment.clusterId,
        type: 'payment',
        severity: 'success',
        title: `Payment ${payment.status === 'paid' ? 'Disbursed' : 'Approved'}: ₹${payment.totalAmount}`,
        message: `${payment.paymentNumber} (${payment.calculationBreakdown})`,
        link: '/artisan/payments',
      });
    }
  }

  await logAudit({
    req,
    action: 'PAYMENT_APPROVED',
    resourceType: 'Payment',
    resourceId: payment._id,
    clusterId: payment.clusterId,
    details: { status: payment.status, totalAmount: payment.totalAmount },
  });

  return sendSuccess(res, payment, `Payment ${payment.status}`);
});

exports.disputePayment = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id);
  if (!payment) throw new ApiError(404, 'Payment not found');

  if (req.user.role === 'artisan' && (!req.artisanProfile || String(payment.artisanId) !== String(req.artisanProfile._id))) {
    throw new ApiError(403, 'Artisans can only dispute their own payments');
  }

  payment.status = 'disputed';
  payment.disputeReason = req.body.disputeReason || 'Quantity or rate mismatch reported';
  await payment.save();

  await createNotification({
    clusterId: payment.clusterId,
    targetRole: 'cluster_admin',
    type: 'payment',
    severity: 'warning',
    title: `Payment Dispute: ${payment.paymentNumber}`,
    message: payment.disputeReason,
    link: '/admin/payments',
  });

  return sendSuccess(res, payment, 'Payment dispute submitted');
});
