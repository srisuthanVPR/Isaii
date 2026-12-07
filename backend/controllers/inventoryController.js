const {
  RawMaterial,
  InventoryTransaction,
  MaterialReservation,
  ProcurementRequest,
  SupplierQuotation,
  Supplier,
} = require('../models');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { recordStockMovement, reserveMaterialForOrder, issueReservedMaterial } = require('../services/inventoryService');
const { callAiService } = require('../services/aiClient');
const { logAudit, createNotification } = require('../services/auditService');

exports.listMaterials = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.effectiveClusterId) filter.clusterId = req.effectiveClusterId;
  if (req.query.category) filter.category = req.query.category;
  if (req.query.lowStockOnly === 'true') {
    filter.$expr = { $lte: ['$stockQuantity', '$minimumThreshold'] };
  }

  const materials = await RawMaterial.find(filter)
    .populate('supplierId', 'name supplierCode phone')
    .populate('clusterId', 'name code')
    .sort({ name: 1 })
    .lean();

  const enriched = materials.map((m) => ({
    ...m,
    availableQuantity: Math.max(0, m.stockQuantity - m.reservedQuantity),
    isLowStock: m.stockQuantity <= m.minimumThreshold,
  }));

  return sendSuccess(res, enriched);
});

exports.createMaterial = asyncHandler(async (req, res) => {
  const clusterId = req.effectiveClusterId || req.body.clusterId;
  if (!clusterId) throw new ApiError(400, 'clusterId is required');

  const material = await RawMaterial.create({
    ...req.body,
    clusterId,
    materialCode: req.body.materialCode || `MAT-${Date.now().toString().slice(-6)}`,
  });
  return sendSuccess(res, material, 'Raw material added', 201);
});

exports.moveStock = asyncHandler(async (req, res) => {
  const clusterId = req.effectiveClusterId || req.body.clusterId;
  if (!clusterId) throw new ApiError(400, 'clusterId is required');

  const result = await recordStockMovement({
    clusterId,
    rawMaterialId: req.body.rawMaterialId,
    type: req.body.type,
    quantity: req.body.quantity,
    batchNumber: req.body.batchNumber,
    orderId: req.body.orderId,
    referenceKey: req.body.referenceKey,
    reason: req.body.reason,
    performedBy: req.user._id,
  });

  await logAudit({
    req,
    action: 'INVENTORY_MOVEMENT',
    resourceType: 'RawMaterial',
    resourceId: req.body.rawMaterialId,
    clusterId,
    details: req.body,
  });

  return sendSuccess(res, result, 'Stock movement recorded');
});

exports.listTransactions = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.effectiveClusterId) filter.clusterId = req.effectiveClusterId;
  if (req.query.rawMaterialId) filter.rawMaterialId = req.query.rawMaterialId;

  const transactions = await InventoryTransaction.find(filter)
    .populate('rawMaterialId', 'name materialCode unit')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  return sendSuccess(res, transactions);
});

exports.reserveMaterial = asyncHandler(async (req, res) => {
  const clusterId = req.effectiveClusterId || req.body.clusterId;
  const reservation = await reserveMaterialForOrder({
    clusterId,
    orderId: req.body.orderId,
    rawMaterialId: req.body.rawMaterialId,
    quantity: req.body.quantity,
    userId: req.user._id,
  });
  return sendSuccess(res, reservation, 'Material reserved for order', 201);
});

exports.issueMaterial = asyncHandler(async (req, res) => {
  const clusterId = req.effectiveClusterId || req.body.clusterId;
  const issued = await issueReservedMaterial({
    clusterId,
    reservationId: req.body.reservationId,
    quantity: req.body.quantity,
    userId: req.user._id,
  });
  await logAudit({
    req,
    action: 'MATERIAL_ISSUED_TO_PRODUCTION',
    resourceType: 'MaterialReservation',
    resourceId: issued.reservation._id,
    clusterId,
    details: { quantity: req.body.quantity },
  });
  return sendSuccess(res, issued, 'Reserved material issued to production');
});

exports.listReservations = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.effectiveClusterId) filter.clusterId = req.effectiveClusterId;
  if (req.query.orderId) filter.orderId = req.query.orderId;

  const reservations = await MaterialReservation.find(filter)
    .populate('rawMaterialId', 'name unit stockQuantity')
    .populate('orderId', 'orderNumber productName status')
    .sort({ createdAt: -1 })
    .lean();
  return sendSuccess(res, reservations);
});

exports.forecastInventory = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.effectiveClusterId) filter.clusterId = req.effectiveClusterId;
  const materials = await RawMaterial.find(filter).lean();

  const payload = {
    materials: materials.map((m) => ({
      material_id: String(m._id),
      name: m.name,
      current_stock: m.stockQuantity,
      reserved_stock: m.reservedQuantity,
      minimum_threshold: m.minimumThreshold,
      avg_daily_consumption: Math.max(5, Math.round(m.minimumThreshold * 0.25)),
    })),
    horizon_days: Number(req.body.horizonDays || 14),
  };

  const forecast = await callAiService('/ai/predict-inventory', payload, async (p) => ({
    horizon_days: p.horizon_days,
    operating_mode: 'rule_based_linear_projection',
    forecasts: p.materials.map((m) => {
      const projectedNeed = m.avg_daily_consumption * p.horizon_days;
      const available = Math.max(0, m.current_stock - m.reserved_stock);
      const recommendedReorder = Math.max(0, Math.round(projectedNeed + m.minimum_threshold - available));
      return {
        material_id: m.material_id,
        name: m.name,
        projected_consumption: projectedNeed,
        days_until_stockout: Math.round(available / Math.max(1, m.avg_daily_consumption)),
        recommended_reorder_qty: recommendedReorder,
        risk: recommendedReorder > 0 ? 'Reorder Recommended' : 'Sufficient',
      };
    }),
  }));

  return sendSuccess(res, forecast);
});

// ---- Procurement & Quotations ----
exports.listProcurementRequests = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role !== 'supplier' && req.effectiveClusterId) {
    filter.clusterId = req.effectiveClusterId;
  }
  if (req.query.status) filter.status = req.query.status;

  const requests = await ProcurementRequest.find(filter)
    .populate('rawMaterialId', 'name unit materialCode')
    .populate('clusterId', 'name village code')
    .populate('selectedSupplierId', 'name supplierCode')
    .sort({ createdAt: -1 })
    .lean();

  const quotes = await SupplierQuotation.find({
    procurementRequestId: { $in: requests.map((r) => r._id) },
  })
    .populate('supplierId', 'name rating location')
    .lean();

  const enriched = requests.map((r) => ({
    ...r,
    quotations: quotes.filter((q) => String(q.procurementRequestId) === String(r._id)),
  }));

  return sendSuccess(res, enriched);
});

exports.createProcurementRequest = asyncHandler(async (req, res) => {
  const clusterId = req.effectiveClusterId || req.body.clusterId;
  const material = await RawMaterial.findOne({ _id: req.body.rawMaterialId, clusterId }).lean();
  if (!material) throw new ApiError(404, 'Raw material not found in cluster');

  const pr = await ProcurementRequest.create({
    requestNumber: `PR-${Date.now().toString().slice(-6)}`,
    clusterId,
    rawMaterialId: material._id,
    materialName: material.name,
    requestedQuantity: req.body.requestedQuantity,
    unit: material.unit,
    urgency: req.body.urgency || 'normal',
    requestedBy: req.user._id,
  });

  await createNotification({
    targetRole: 'supplier',
    type: 'inventory',
    severity: 'info',
    title: `New Procurement Request ${pr.requestNumber}`,
    message: `Requested ${pr.requestedQuantity} ${pr.unit} of ${pr.materialName}.`,
    link: '/supplier/requests',
  });

  return sendSuccess(res, pr, 'Procurement request created', 201);
});

exports.submitQuotation = asyncHandler(async (req, res) => {
  const pr = await ProcurementRequest.findById(req.params.id);
  if (!pr) throw new ApiError(404, 'Procurement request not found');

  let supplierId = req.body.supplierId;
  if (req.user.role === 'supplier') {
    if (!req.supplierProfile) throw new ApiError(400, 'Supplier profile missing');
    supplierId = req.supplierProfile._id;
  }
  if (!supplierId) throw new ApiError(400, 'supplierId is required');

  const unitPrice = Number(req.body.unitPrice);
  const totalPrice = Math.round(unitPrice * pr.requestedQuantity * 100) / 100;

  const quote = await SupplierQuotation.create({
    procurementRequestId: pr._id,
    clusterId: pr.clusterId,
    supplierId,
    unitPrice,
    totalPrice,
    deliveryDays: Number(req.body.deliveryDays || 3),
    notes: req.body.notes || '',
  });

  if (pr.status === 'open') {
    pr.status = 'quoted';
    await pr.save();
  }

  return sendSuccess(res, quote, 'Quotation submitted', 201);
});

exports.approveQuotation = asyncHandler(async (req, res) => {
  const quote = await SupplierQuotation.findById(req.params.quotationId);
  if (!quote) throw new ApiError(404, 'Quotation not found');

  const pr = await ProcurementRequest.findById(quote.procurementRequestId);
  if (!pr) throw new ApiError(404, 'Procurement request not found');

  if (req.user.role === 'cluster_admin' && String(pr.clusterId) !== String(req.user.clusterId)) {
    throw new ApiError(403, 'Cross-cluster procurement approval forbidden');
  }

  await SupplierQuotation.updateMany(
    { procurementRequestId: pr._id },
    { $set: { status: 'rejected' } }
  );
  quote.status = 'accepted';
  await quote.save();

  pr.status = 'approved';
  pr.selectedSupplierId = quote.supplierId;
  pr.approvedBy = req.user._id;
  pr.expectedDeliveryDate = new Date(Date.now() + quote.deliveryDays * 86400000);
  await pr.save();

  await logAudit({ req, action: 'PROCUREMENT_APPROVED', resourceType: 'ProcurementRequest', resourceId: pr._id });
  return sendSuccess(res, { procurement: pr, quotation: quote }, 'Procurement quotation approved');
});

exports.updateDeliveryStatus = asyncHandler(async (req, res) => {
  const { status, deliveryStatusNote = '' } = req.body;
  const pr = await ProcurementRequest.findById(req.params.id);
  if (!pr) throw new ApiError(404, 'Procurement request not found');

  if (!['ordered', 'in_transit', 'delivered'].includes(status)) {
    throw new ApiError(400, 'Invalid delivery status');
  }

  pr.status = status;
  pr.deliveryStatusNote = deliveryStatusNote;
  await pr.save();

  if (status === 'delivered') {
    await recordStockMovement({
      clusterId: pr.clusterId,
      rawMaterialId: pr.rawMaterialId,
      type: 'stock_in',
      quantity: pr.requestedQuantity,
      batchNumber: `BATCH-${pr.requestNumber}`,
      referenceKey: `pr-delivered-${pr._id}`,
      reason: `Procurement delivery ${pr.requestNumber}`,
      performedBy: req.user._id,
    });
  }

  return sendSuccess(res, pr, `Procurement delivery updated to ${status}`);
});

exports.getRankedSuppliers = asyncHandler(async (req, res) => {
  const { materialName = '', quantity = 100 } = req.query;
  const suppliers = await Supplier.find({ isVerified: true }).lean();
  const ranked = [];

  for (const s of suppliers) {
    const item =
      (s.catalogue || []).find((c) => !materialName || c.materialName.toLowerCase().includes(materialName.toLowerCase().split(' ')[0])) ||
      s.catalogue?.[0];
    if (!item) continue;
    const enough = item.availableStock >= Number(quantity);
    const score = Math.round((s.rating * 15 - item.leadTimeDays * 4 - item.unitPrice * 0.03 + (enough ? 20 : 0)) * 10) / 10;
    ranked.push({
      supplierId: s._id,
      supplierName: s.name,
      location: s.location,
      rating: s.rating,
      materialName: item.materialName,
      unitPrice: item.unitPrice,
      leadTimeDays: item.leadTimeDays,
      availableStock: item.availableStock,
      meetsQuantity: enough,
      rankScore: score,
    });
  }

  ranked.sort((a, b) => b.rankScore - a.rankScore);
  return sendSuccess(res, ranked);
});
