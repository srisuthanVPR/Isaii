const { Order, OrderItem, Product, Customer, Cluster, Invoice, ProductionTask, ProcurementRequest, RawMaterial } = require('../models');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { getPagination, sendSuccess } = require('../utils/response');
const { callAiService } = require('../services/aiClient');
const { evaluateOrderFeasibility } = require('../services/feasibilityService');
const { reserveMaterialForOrder } = require('../services/inventoryService');
const { logAudit, createNotification } = require('../services/auditService');
const { emitClusterEvent } = require('../services/socketService');

const LIFECYCLE_ORDER = [
  'Pending',
  'Confirmed',
  'Material Procurement',
  'In Production',
  'Quality Inspection',
  'Ready for Dispatch',
  'Delivered',
];

exports.listOrders = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};

  if (req.user.role === 'customer' && req.customerProfile) {
    filter.customerId = req.customerProfile._id;
  } else if (req.effectiveClusterId) {
    filter.clusterId = req.effectiveClusterId;
  }

  if (req.query.status) filter.status = req.query.status;
  if (req.query.priority) filter.priority = req.query.priority;
  if (req.query.search) {
    filter.$or = [
      { orderNumber: { $regex: req.query.search, $options: 'i' } },
      { productName: { $regex: req.query.search, $options: 'i' } },
    ];
  }

  const sortField = req.query.sortBy || 'createdAt';
  const sortOrder = req.query.sortOrder === 'asc' ? 1 : -1;

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('customerId', 'name companyName email phone')
      .populate('clusterId', 'name village district code dailyCapacityUnits')
      .populate('productId', 'name sku category unitPrice')
      .sort({ [sortField]: sortOrder })
      .skip(skip)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
  ]);

  return sendSuccess(res, orders, 'Orders fetched', 200, { page, limit, total });
});

exports.getOrder = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id)
    .populate('customerId', 'name companyName email phone address')
    .populate('clusterId', 'name village district code dailyCapacityUnits')
    .populate('productId')
    .lean();

  if (!order) throw new ApiError(404, 'Order not found');

  if (req.user.role === 'customer' && req.customerProfile && String(order.customerId?._id) !== String(req.customerProfile._id)) {
    throw new ApiError(403, 'Access denied to another customer order');
  }
  if (req.user.role === 'cluster_admin' && String(order.clusterId?._id) !== String(req.user.clusterId)) {
    throw new ApiError(403, 'Cross-cluster order access denied');
  }

  const items = await OrderItem.find({ orderId: order._id }).lean();
  return sendSuccess(res, { ...order, items });
});

exports.createOrder = asyncHandler(async (req, res) => {
  const { productId, quantity, deliveryDeadline, priority = 'medium', notes = '', customerId: bodyCustomerId, unitPrice: customPrice } =
    req.body;

  const product = await Product.findById(productId).lean();
  if (!product) throw new ApiError(404, 'Product not found');

  let customerId = bodyCustomerId;
  if (req.user.role === 'customer') {
    if (!req.customerProfile) throw new ApiError(400, 'Customer profile missing');
    customerId = req.customerProfile._id;
  }
  if (!customerId) throw new ApiError(400, 'customerId is required');

  const clusterId = req.effectiveClusterId || product.clusterId;
  const cluster = await Cluster.findById(clusterId).lean();
  if (!cluster) throw new ApiError(404, 'Cluster not found');

  const qty = Number(quantity);
  const price = Number(customPrice ?? product.unitPrice);
  const totalAmount = Math.round(qty * price * 100) / 100;
  const estimatedCost = Math.round(qty * product.estimatedCostPerUnit * 100) / 100;

  const aiDelivery = await callAiService(
    '/ai/predict-delivery',
    {
      quantity: qty,
      daily_capacity: cluster.dailyCapacityUnits,
      active_backlog_units: 120,
      priority,
    },
    async () => {
      const daysNeeded = Math.max(2, Math.ceil(qty / Math.max(10, cluster.dailyCapacityUnits * 0.85)));
      const est = new Date(Date.now() + daysNeeded * 86400000);
      return { estimated_days: daysNeeded, estimated_completion_date: est.toISOString(), risk_level: daysNeeded > 14 ? 'High' : 'Low' };
    }
  );

  const orderNumber = `ORD-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;

  const order = await Order.create({
    orderNumber,
    clusterId,
    customerId,
    productId: product._id,
    productName: product.name,
    quantity: qty,
    unitPrice: price,
    totalAmount,
    estimatedCost,
    estimatedProfit: Math.round((totalAmount - estimatedCost) * 100) / 100,
    priority,
    status: 'Pending',
    deliveryDeadline: new Date(deliveryDeadline),
    aiEstimatedCompletionDate: aiDelivery.estimated_completion_date ? new Date(aiDelivery.estimated_completion_date) : null,
    isCollaborative: qty > cluster.dailyCapacityUnits * 5,
    notes,
    createdBy: req.user._id !== '000000000000000000000000' ? req.user._id : null,
    statusHistory: [
      {
        status: 'Pending',
        changedAt: new Date(),
        changedBy: req.user._id !== '000000000000000000000000' ? req.user._id : null,
        note: 'Order created',
      },
    ],
  });

  await OrderItem.create({
    orderId: order._id,
    clusterId,
    productId: product._id,
    productName: product.name,
    quantity: qty,
    unitPrice: price,
    subtotal: totalAmount,
    allocatedClusterId: clusterId,
  });

  await Customer.findByIdAndUpdate(customerId, { $inc: { totalOrders: 1, totalSpent: totalAmount } });

  await createNotification({
    clusterId,
    targetRole: 'cluster_admin',
    type: 'order',
    severity: order.isCollaborative ? 'warning' : 'info',
    title: `New Order ${orderNumber}`,
    message: `${qty} × ${product.name} placed (₹${totalAmount.toLocaleString('en-IN')}).${
      order.isCollaborative ? ' Exceeds single-cluster short-term capacity — consider inter-village collaboration.' : ''
    }`,
    link: '/admin/orders',
  });

  emitClusterEvent(clusterId, 'order:updated', { orderId: order._id, orderNumber, status: order.status });
  await logAudit({ req, action: 'ORDER_CREATED', resourceType: 'Order', resourceId: order._id, clusterId });

  return sendSuccess(res, order, 'Order created', 201);
});

exports.updateOrderStatus = asyncHandler(async (req, res) => {
  const { status, note = '' } = req.body;
  if (!Order.STATUSES.includes(status)) {
    throw new ApiError(400, `Invalid status. Allowed: ${Order.STATUSES.join(', ')}`);
  }

  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, 'Order not found');

  if (req.user.role === 'cluster_admin' && String(order.clusterId) !== String(req.user.clusterId)) {
    throw new ApiError(403, 'Cross-cluster order modification forbidden');
  }

  if (order.status === 'Delivered' || order.status === 'Cancelled') {
    throw new ApiError(400, `Cannot change status of a ${order.status} order`);
  }

  if (status !== 'Cancelled') {
    const currentIdx = LIFECYCLE_ORDER.indexOf(order.status);
    const targetIdx = LIFECYCLE_ORDER.indexOf(status);
    if (targetIdx < currentIdx) {
      throw new ApiError(400, `Invalid lifecycle transition from ${order.status} to ${status}`);
    }
  }

  order.status = status;
  order.statusHistory.push({
    status,
    changedAt: new Date(),
    changedBy: req.user._id !== '000000000000000000000000' ? req.user._id : null,
    note: note || `Transitioned to ${status}`,
  });

  if (status === 'Delivered') {
    order.completedQuantity = order.quantity;
  }

  // Interconnected lifecycle: Confirming an order automatically reserves BOM materials,
  // flags shortages for procurement, and spawns stage-dependent ProductionTasks.
  let lifecycleActions = null;
  if (status === 'Confirmed') {
    const product = await Product.findById(order.productId).lean();
    const materials = await RawMaterial.find({ clusterId: order.clusterId }).lean();
    const reserved = [];
    const shortages = [];

    for (const item of product?.billOfMaterials || []) {
      const mat =
        materials.find((m) => item.rawMaterialId && String(m._id) === String(item.rawMaterialId)) ||
        materials.find((m) => m.name.toLowerCase().includes(item.materialName.toLowerCase().split(' ')[0]));
      if (!mat) continue;
      const reqQty = Math.ceil(order.quantity * item.quantityPerUnit * (1 + (item.wastagePercent ?? 4) / 100));
      const avail = Math.max(0, mat.stockQuantity - mat.reservedQuantity);

      if (avail >= reqQty) {
        const resDoc = await reserveMaterialForOrder({
          clusterId: order.clusterId,
          orderId: order._id,
          rawMaterialId: mat._id,
          quantity: reqQty,
          userId: req.user._id,
        });
        reserved.push({ material: mat.name, quantity: reqQty, reservationId: resDoc._id });
      } else {
        if (avail > 0) {
          await reserveMaterialForOrder({
            clusterId: order.clusterId,
            orderId: order._id,
            rawMaterialId: mat._id,
            quantity: avail,
            userId: req.user._id,
          });
        }
        const deficit = reqQty - avail;
        shortages.push({ material: mat.name, deficit, unit: mat.unit });
        await ProcurementRequest.create({
          requestNumber: `PR-ORD-${Date.now().toString().slice(-5)}-${shortages.length}`,
          clusterId: order.clusterId,
          rawMaterialId: mat._id,
          materialName: mat.name,
          requestedQuantity: deficit,
          unit: mat.unit,
          urgency: order.priority === 'urgent' ? 'critical' : 'high',
          requestedBy: req.user._id !== '000000000000000000000000' ? req.user._id : null,
        });
      }
    }

    const existingTasks = await ProductionTask.countDocuments({ orderId: order._id });
    const createdTasks = [];
    if (existingTasks === 0) {
      const stages = (product?.manufacturingStages || []).length
        ? product.manufacturingStages
        : [
            { stageName: 'Cutting', sequenceOrder: 1, durationMinutes: 10, requiredSkill: 'Tailoring' },
            { stageName: 'Stitching', sequenceOrder: 2, durationMinutes: 25, requiredSkill: 'Handloom Weaving' },
            { stageName: 'Finishing', sequenceOrder: 3, durationMinutes: 5, requiredSkill: 'Hand Finishing' },
          ];
      let prevTaskId = null;
      for (const st of [...stages].sort((a, b) => a.sequenceOrder - b.sequenceOrder)) {
        const t = await ProductionTask.create({
          taskCode: `TSK-${Date.now().toString().slice(-5)}-${st.sequenceOrder}`,
          clusterId: order.clusterId,
          orderId: order._id,
          productId: order.productId,
          title: `${order.productName} — ${st.stageName}`,
          manufacturingStage: st.stageName,
          stageSequence: st.sequenceOrder,
          dependsOnTaskId: prevTaskId,
          machineName: st.machineType || '',
          requiredSkill: st.requiredSkill,
          targetQuantity: order.quantity,
          dailyTarget: Math.min(order.quantity, 40),
          estimatedHours: Math.max(2, Math.ceil((order.quantity * (st.durationMinutes || 15)) / 60)),
          priority: order.priority,
          status: 'queued',
          deadline: order.deliveryDeadline,
        });
        prevTaskId = t._id;
        createdTasks.push(t);
      }
    }

    await createNotification({
      clusterId: order.clusterId,
      targetRole: 'cluster_admin',
      type: 'production',
      severity: shortages.length ? 'warning' : 'success',
      title: `Order ${order.orderNumber} Confirmed & Planned`,
      message: `Reserved ${reserved.length} material(s), spawned ${createdTasks.length} stage task(s). ${
        shortages.length ? `Procurement raised for ${shortages.map((s) => `${s.deficit} ${s.unit} ${s.material}`).join(', ')}.` : ''
      }`,
      link: '/admin/production',
    });

    lifecycleActions = { reserved, shortages, createdTasksCount: createdTasks.length };
  }

  await order.save();
  emitClusterEvent(order.clusterId, 'order:updated', { orderId: order._id, orderNumber: order.orderNumber, status });
  await logAudit({ req, action: 'ORDER_STATUS_UPDATED', resourceType: 'Order', resourceId: order._id, details: { status } });

  return sendSuccess(res, { ...order.toObject(), lifecycleActions }, `Order status updated to ${status}`);
});

exports.checkOrderFeasibility = asyncHandler(async (req, res) => {
  const { productId, quantity, deliveryDeadline, clusterId } = req.body;
  const result = await evaluateOrderFeasibility({
    productId,
    quantity,
    deliveryDeadline: deliveryDeadline || new Date(Date.now() + 10 * 86400000).toISOString(),
    clusterId: req.effectiveClusterId || clusterId,
  });
  return sendSuccess(res, result, 'Order feasibility evaluated');
});

exports.submitOrderFeedback = asyncHandler(async (req, res) => {
  const { rating, comment = '' } = req.body;
  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, 'Order not found');

  if (req.user.role === 'customer' && req.customerProfile && String(order.customerId) !== String(req.customerProfile._id)) {
    throw new ApiError(403, 'Cannot submit feedback for another customer order');
  }

  order.feedback = { rating: Number(rating), comment, submittedAt: new Date() };
  await order.save();
  return sendSuccess(res, order, 'Feedback recorded');
});

// ---- Invoices ----
exports.listInvoices = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role === 'customer' && req.customerProfile) {
    filter.customerId = req.customerProfile._id;
  } else if (req.effectiveClusterId) {
    filter.clusterId = req.effectiveClusterId;
  }
  const invoices = await Invoice.find(filter)
    .populate('orderId', 'orderNumber productName quantity status')
    .populate('customerId', 'name companyName email')
    .sort({ issuedAt: -1 })
    .lean();
  return sendSuccess(res, invoices);
});

exports.generateInvoice = asyncHandler(async (req, res) => {
  const { orderId, taxRatePercent = 5 } = req.body;
  const order = await Order.findById(orderId).lean();
  if (!order) throw new ApiError(404, 'Order not found');

  const existing = await Invoice.findOne({ orderId }).lean();
  if (existing) return sendSuccess(res, existing, 'Invoice already exists');

  const subtotal = order.totalAmount;
  const taxAmount = Math.round(subtotal * (Number(taxRatePercent) / 100) * 100) / 100;
  const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;

  const invoice = await Invoice.create({
    invoiceNumber: `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`,
    clusterId: order.clusterId,
    orderId: order._id,
    customerId: order.customerId,
    subtotal,
    taxRatePercent,
    taxAmount,
    totalAmount,
    dueDate: new Date(Date.now() + 15 * 86400000),
  });

  return sendSuccess(res, invoice, 'Invoice generated', 201);
});
