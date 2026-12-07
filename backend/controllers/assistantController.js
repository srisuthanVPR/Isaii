const {
  Order,
  RawMaterial,
  Cluster,
  QualityReport,
  ProductionTask,
  Payment,
  DisruptionEvent,
} = require('../models');
const { asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');

/**
 * Practical ERP-aware operational assistant.
 * Uses authorized MongoDB queries only (never unrestricted DB access or paid LLMs).
 */
exports.queryAssistant = asyncHandler(async (req, res) => {
  const rawQuery = req.body.query || req.body.question || '';
  const q = rawQuery.toLowerCase();
  const role = req.user.role;
  const clusterFilter = req.effectiveClusterId ? { clusterId: req.effectiveClusterId } : {};

  // Artisan-scoped queries (never exposes other artisans or admin financials)
  if (role === 'artisan') {
    if (!req.artisanProfile) {
      return sendSuccess(res, { answer: 'Artisan profile not linked.', records: [] });
    }
    if (q.includes('task') || q.includes('work') || q.includes('வேலை')) {
      const tasks = await ProductionTask.find({ artisanId: req.artisanProfile._id, status: { $ne: 'completed' } })
        .select('taskCode title manufacturingStage targetQuantity completedQuantity deadline status')
        .lean();
      return sendSuccess(res, {
        intent: 'artisan_tasks',
        answer:
          tasks.length > 0
            ? `You have ${tasks.length} active task(s): ${tasks.map((t) => `${t.taskCode} (${t.title}: ${t.completedQuantity}/${t.targetQuantity})`).join('; ')}.`
            : 'You have no pending tasks right now.',
        records: tasks,
      });
    }
    if (q.includes('earn') || q.includes('pay') || q.includes('salary') || q.includes('சம்பளம்')) {
      const payments = await Payment.find({ artisanId: req.artisanProfile._id }).sort({ createdAt: -1 }).lean();
      const paid = payments.filter((p) => p.status === 'paid').reduce((s, p) => s + p.totalAmount, 0);
      const pending = payments.filter((p) => p.status === 'pending_approval').reduce((s, p) => s + p.totalAmount, 0);
      const lastPaid = payments.find((p) => p.status === 'paid');
      return sendSuccess(res, {
        intent: 'artisan_earnings',
        answer: `Paid total: ₹${paid.toLocaleString('en-IN')}. Pending approval: ₹${pending.toLocaleString('en-IN')}.${
          lastPaid ? ` Last payment: ${lastPaid.paymentNumber} (₹${lastPaid.totalAmount}) on ${new Date(lastPaid.paidAt).toLocaleDateString('en-IN')}.` : ''
        }`,
        records: payments.slice(0, 5),
      });
    }
    const doneTasks = await ProductionTask.find({ artisanId: req.artisanProfile._id }).select('taskCode completedQuantity').lean();
    const totalUnits = doneTasks.reduce((s, t) => s + (t.completedQuantity || 0), 0);
    return sendSuccess(res, {
      intent: 'artisan_summary',
      answer: `You have completed ${totalUnits} total units across ${doneTasks.length} assigned task(s). Ask about "my tasks" or "my earnings".`,
      records: doneTasks.slice(0, 5),
    });
  }

  // Administrator / Cluster Admin operational queries
  if (q.includes('deadline') || q.includes('miss') || q.includes('risk') || q.includes('late')) {
    const soon = new Date(Date.now() + 7 * 86400000);
    const atRisk = await Order.find({
      ...clusterFilter,
      status: { $nin: ['Delivered', 'Cancelled', 'Ready for Dispatch'] },
      deliveryDeadline: { $lte: soon },
    })
      .select('orderNumber productName quantity completedQuantity deliveryDeadline status')
      .sort({ deliveryDeadline: 1 })
      .limit(8)
      .lean();
    return sendSuccess(res, {
      intent: 'deadline_risks',
      answer:
        atRisk.length > 0
          ? `${atRisk.length} active order(s) have deadlines within 7 days: ${atRisk.map((o) => `${o.orderNumber} (${o.completedQuantity}/${o.quantity}, due ${new Date(o.deliveryDeadline).toLocaleDateString('en-IN')})`).join('; ')}.`
          : 'No active orders are due within the next 7 days.',
      records: atRisk,
    });
  }

  if (q.includes('fabric') || q.includes('material') || q.includes('shortage') || q.includes('low') || q.includes('next five')) {
    const nextOrders = await Order.find({
      ...clusterFilter,
      status: { $nin: ['Delivered', 'Cancelled'] },
    })
      .populate('productId', 'billOfMaterials')
      .sort({ deliveryDeadline: 1 })
      .limit(5)
      .lean();

    let totalFabricMeters = 0;
    nextOrders.forEach((o) => {
      const bom = o.productId?.billOfMaterials || [];
      const fab = bom.find((b) => b.unit === 'meters' || b.materialName.toLowerCase().includes('fabric') || b.materialName.toLowerCase().includes('cloth'));
      totalFabricMeters += (o.quantity - o.completedQuantity) * (fab ? fab.quantityPerUnit : 2.5);
    });

    const lowMats = await RawMaterial.find({ ...clusterFilter, $expr: { $lte: ['$stockQuantity', '$minimumThreshold'] } })
      .select('materialCode name stockQuantity minimumThreshold unit')
      .lean();

    return sendSuccess(res, {
      intent: 'bom_material_demand',
      answer: `Next ${nextOrders.length} active order(s) require approximately ${Math.round(totalFabricMeters)} metres of fabric. ${lowMats.length} material(s) are currently at/below threshold.`,
      records: lowMats,
    });
  }

  if (q.includes('spare') || q.includes('cluster') || q.includes('capacity')) {
    const clusters = await Cluster.find({ approvalStatus: 'approved' }).select('code name village dailyCapacityUnits currentLoadUnits').lean();
    const tasks = await ProductionTask.find({ status: { $in: ['assigned', 'in_progress'] } }).select('clusterId targetQuantity completedQuantity').lean();
    const summary = clusters.map((c) => {
      const committed = tasks.filter((t) => String(t.clusterId) === String(c._id)).reduce((s, t) => s + Math.max(0, t.targetQuantity - t.completedQuantity), 0);
      const spare5d = Math.max(0, c.dailyCapacityUnits * 5 - committed);
      return { code: c.code, name: c.name, village: c.village, dailyCapacity: c.dailyCapacityUnits, spare5dUnits: spare5d };
    });
    return sendSuccess(res, {
      intent: 'cluster_capacity',
      answer: summary.map((s) => `${s.village}: ${s.spare5dUnits} spare units over 5 days (${s.dailyCapacity}/day)`).join(' | '),
      records: summary,
    });
  }

  if (q.includes('quality') || q.includes('defect') || q.includes('batch')) {
    const badReports = await QualityReport.find({
      ...clusterFilter,
      $or: [{ aiStatus: { $ne: 'Pass' } }, { rejectedUnits: { $gt: 0 } }],
    })
      .select('reportNumber materialBatch manufacturingStage aiStatus qualityScore defects')
      .sort({ createdAt: -1 })
      .limit(8)
      .lean();
    return sendSuccess(res, {
      intent: 'quality_batches',
      answer:
        badReports.length > 0
          ? `Found ${badReports.length} flagged inspection(s) across material batches: ${[...new Set(badReports.map((r) => r.materialBatch || 'Unassigned'))].join(', ')}.`
          : 'No recurring quality issues detected in recent material batches.',
      records: badReports,
    });
  }

  if (q.includes('delay') || q.includes('disruption') || q.includes('recover') || q.includes('machine')) {
    const disruptions = await DisruptionEvent.find(clusterFilter).sort({ createdAt: -1 }).limit(5).lean();
    return sendSuccess(res, {
      intent: 'disruption_recovery',
      answer:
        disruptions.length > 0
          ? `Latest disruption: ${disruptions[0].eventCode} — ${disruptions[0].title} (${disruptions[0].status}, -${disruptions[0].lostCapacityUnits} units). Use Production Planning → Recovery Plans to generate or approve OR-Tools redistribution.`
          : 'No active disruptions logged. All clusters operating normally.',
      records: disruptions,
    });
  }

  if (q.includes('wage') || q.includes('pay') || q.includes('payroll') || q.includes('salary')) {
    const pendingPayments = await Payment.find({ ...clusterFilter, status: 'pending_approval' })
      .populate('artisanId', 'fullName')
      .select('paymentNumber totalAmount periodLabel')
      .limit(10)
      .lean();
    const totalPending = pendingPayments.reduce((s, p) => s + (p.totalAmount || 0), 0);
    return sendSuccess(res, {
      intent: 'pending_payroll',
      answer: `${pendingPayments.length} payment record(s) awaiting approval totaling ₹${totalPending.toLocaleString('en-IN')}.`,
      records: pendingPayments,
    });
  }

  return sendSuccess(res, {
    intent: 'help',
    answer:
      'Ask me operational questions backed by live ERP records, such as: "Which orders are likely to miss their deadlines?", "How much fabric is required for the next five orders?", "Which cluster has spare capacity?", "Which material batches have recurring quality problems?", or "How many artisan wages await approval?".',
    records: [],
  });
});
