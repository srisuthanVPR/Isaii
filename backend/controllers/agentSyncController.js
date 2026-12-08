const {
  AiAgent,
  AgentExecutionLog,
  AiRecommendation,
  ApprovalRequest,
  Notification,
  Order,
  Artisan,
  RawMaterial,
  ProductionTask,
  ProductionLog,
  Attendance,
  QualityReport,
  Payment,
  WasteMaterial,
  CollaborationRequest,
  Cluster,
  ProcurementRequest,
  MaterialReservation,
} = require('../models');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { callAiService, checkAiHealth } = require('../services/aiClient');
const { emitClusterEvent } = require('../services/socketService');
const { logAudit, createNotification } = require('../services/auditService');

// ---- 1. Multi-Agent Control Centre & Voice ----
exports.getAgentsOverview = asyncHandler(async (req, res) => {
  const clusterFilter = req.effectiveClusterId ? { clusterId: req.effectiveClusterId } : {};

  const [agents, logs, recommendations, aiHealth] = await Promise.all([
    AiAgent.find().sort({ agentKey: 1 }).lean(),
    AgentExecutionLog.find(clusterFilter).sort({ createdAt: -1 }).limit(40).lean(),
    AiRecommendation.find(clusterFilter).sort({ createdAt: -1 }).limit(30).lean(),
    checkAiHealth(),
  ]);

  return sendSuccess(res, { agents, logs, recommendations, aiServiceHealth: aiHealth });
});

exports.executeAgents = asyncHandler(async (req, res) => {
  const clusterId = req.effectiveClusterId || req.body.clusterId;
  const triggerEvent = req.body.triggerEvent || 'manual_orchestration';

  const clusterFilter = clusterId ? { clusterId } : {};
  const [orders, materials, tasks, qualityReports, waste, payments] = await Promise.all([
    Order.find({ ...clusterFilter, status: { $nin: ['Delivered', 'Cancelled'] } }).lean(),
    RawMaterial.find(clusterFilter).lean(),
    ProductionTask.find({ ...clusterFilter, status: { $ne: 'completed' } }).lean(),
    QualityReport.find(clusterFilter).sort({ createdAt: -1 }).limit(20).lean(),
    WasteMaterial.find({ ...clusterFilter, status: 'available' }).lean(),
    Payment.find({ ...clusterFilter, status: 'pending_approval' }).lean(),
  ]);

  const contextPayload = {
    cluster_id: clusterId ? String(clusterId) : 'all',
    trigger_event: triggerEvent,
    summary_metrics: {
      active_orders: orders.length,
      urgent_orders: orders.filter((o) => o.priority === 'urgent' || o.priority === 'high').length,
      low_stock_materials: materials
        .filter((m) => m.stockQuantity <= m.minimumThreshold)
        .map((m) => ({ name: m.name, stock: m.stockQuantity, threshold: m.minimumThreshold })),
      queued_tasks: tasks.filter((t) => t.status === 'queued').length,
      recent_fail_reports: qualityReports.filter((q) => q.aiStatus !== 'Pass').length,
      available_waste_kg: waste.reduce((s, w) => s + (w.reusableKg || 0), 0),
      pending_payments_count: payments.length,
    },
  };

  const agentRun = await callAiService('/ai/agents/execute', contextPayload, async (p) => {
    const m = p.summary_metrics;
    const results = [
      {
        agent_key: 'master_coordinator',
        agent_name: 'Master Coordinator Agent',
        summary: `Consolidated cluster state: ${m.active_orders} active orders, ${m.low_stock_materials.length} stock alerts, ${m.queued_tasks} unassigned tasks.`,
        uncertainty_note: 'Evaluated via deterministic fallback rules.',
        recommendation: null,
      },
      {
        agent_key: 'order_intelligence',
        agent_name: 'Order Intelligence Agent',
        summary: `Monitored ${m.active_orders} orders (${m.urgent_orders} high/urgent priority).`,
        recommendation:
          m.urgent_orders > 0
            ? {
                category: 'order',
                title: `Prioritize ${m.urgent_orders} High/Urgent Orders`,
                description: 'Allocate top-rated artisans and verify material reservations for upcoming deadlines.',
                priority: 'high',
              }
            : null,
      },
      {
        agent_key: 'inventory_intelligence',
        agent_name: 'Inventory Intelligence Agent',
        summary: `${m.low_stock_materials.length} materials below minimum threshold.`,
        recommendation:
          m.low_stock_materials.length > 0
            ? {
                category: 'inventory',
                title: `Procurement Needed for ${m.low_stock_materials.map((x) => x.name).slice(0, 2).join(', ')}`,
                description: 'Raise supplier procurement requests to prevent loom stoppage.',
                priority: 'critical',
                requires_approval: true,
              }
            : null,
      },
      {
        agent_key: 'waste_management',
        agent_name: 'Waste Management Agent',
        summary: `Identified ${m.available_waste_kg} kg reusable scrap available for upcycling.`,
        recommendation:
          m.available_waste_kg > 5
            ? {
                category: 'waste',
                title: 'Convert Leftover Fabric Scraps into Upcycled Accessories',
                description: `${m.available_waste_kg} kg scrap can yield handbags/hair accessories for extra cluster revenue.`,
                priority: 'medium',
              }
            : null,
      },
    ];
    return { operating_mode: 'backend_rule_based_fallback', agent_results: results };
  });

  const now = new Date();
  const createdRecs = [];

  for (const r of agentRun.agent_results || []) {
    await AiAgent.findOneAndUpdate(
      { agentKey: r.agent_key },
      {
        $set: {
          status: 'idle',
          currentTask: r.summary,
          lastExecutionTime: now,
          lastConfidence: r.confidence ?? null,
          operatingMode: agentRun.operating_mode || 'langgraph_hybrid',
        },
        $inc: { executionCount: 1 },
      },
      { upsert: true }
    );

    await AgentExecutionLog.create({
      clusterId: clusterId || null,
      agentKey: r.agent_key,
      agentName: r.agent_name,
      triggerEvent,
      status: 'success',
      summary: r.summary,
      confidence: r.confidence ?? null,
      uncertaintyNote: r.uncertainty_note || '',
      executionMs: r.execution_ms ?? null,
      operatingMode: agentRun.operating_mode || 'langgraph_hybrid',
    });

    if (r.recommendation) {
      const rec = await AiRecommendation.create({
        clusterId: clusterId || null,
        agentKey: r.agent_key,
        category: r.recommendation.category || 'production',
        title: r.recommendation.title,
        description: r.recommendation.description,
        priority: r.recommendation.priority || 'medium',
        confidence: r.confidence ?? null,
        requiresApproval: Boolean(r.recommendation.requires_approval),
      });
      createdRecs.push(rec);
    }
  }

  emitClusterEvent(clusterId, 'agent:activity', { triggerEvent, recommendationsCount: createdRecs.length });
  return sendSuccess(res, { operatingMode: agentRun.operating_mode, results: agentRun.agent_results, recommendations: createdRecs });
});

exports.updateRecommendationStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['accepted', 'dismissed', 'executed'].includes(status)) {
    throw new ApiError(400, 'Invalid recommendation status');
  }
  const filter = { _id: req.params.id };
  if (req.effectiveClusterId) filter.clusterId = req.effectiveClusterId;
  const rec = await AiRecommendation.findOneAndUpdate(filter, { status }, { new: true });
  if (!rec) throw new ApiError(404, 'Recommendation not found');
  return sendSuccess(res, rec, 'Recommendation updated');
});

exports.processVoiceCommand = asyncHandler(async (req, res) => {
  const { text = '', language = 'auto', confirmAction = false, proposedAction = null } = req.body;

  // Step 7: Execute only after explicit user confirmation
  if (confirmAction && proposedAction) {
    const { intent, entities = {} } = proposedAction;

    if (intent === 'update_production' && req.artisanProfile) {
      const task = await ProductionTask.findOne({
        artisanId: req.artisanProfile._id,
        status: { $in: ['assigned', 'in_progress', 'rework'] },
      }).sort({ deadline: 1 });

      if (!task) throw new ApiError(404, 'No active assigned task found for production update');
      const units = Math.max(1, Number(entities.quantity || 1));

      await ProductionLog.create({
        clusterId: task.clusterId,
        taskId: task._id,
        artisanId: req.artisanProfile._id,
        unitsProduced: units,
        notes: `Logged via Voice Assistant: "${text}"`,
        source: 'voice',
      });
      task.completedQuantity += units;
      if (task.status === 'assigned') task.status = 'in_progress';
      await task.save();
      await Order.findByIdAndUpdate(task.orderId, { $inc: { completedQuantity: units } });

      return sendSuccess(res, {
        executed: true,
        intent,
        task,
        replyEn: `Updated ${units} completed units on ${task.title}.`,
        replyTa: `${task.title} பணியில் ${units} அலகுகள் வெற்றிகரமாக பதிவு செய்யப்பட்டன.`,
      });
    }

    if (intent === 'mark_attendance' && req.artisanProfile) {
      const today = new Date().toISOString().slice(0, 10);
      const record = await Attendance.findOneAndUpdate(
        { artisanId: req.artisanProfile._id, date: today },
        { clusterId: req.artisanProfile.clusterId, artisanId: req.artisanProfile._id, date: today, status: 'present', checkInTime: new Date() },
        { new: true, upsert: true }
      );
      return sendSuccess(res, {
        executed: true,
        intent,
        record,
        replyEn: 'Attendance check-in recorded for today.',
        replyTa: 'இன்றைய வருகைப்பதிவு வெற்றிகரமாக பதிவு செய்யப்பட்டது.',
      });
    }

    if (intent === 'report_difficulty' && req.artisanProfile) {
      await createNotification({
        clusterId: req.artisanProfile.clusterId,
        targetRole: 'cluster_admin',
        type: 'production',
        severity: 'warning',
        title: 'Artisan Reported Production Difficulty (Voice)',
        message: text || entities.issue || 'Artisan reported machine/material difficulty via voice assistant.',
        link: '/admin/production',
      });
      return sendSuccess(res, {
        executed: true,
        intent,
        replyEn: 'Your production difficulty has been escalated to the Cluster Administrator.',
        replyTa: 'உங்கள் பணிச் சிக்கல் கிளஸ்டர் நிர்வாகிக்கு தெரிவிக்கப்பட்டது.',
      });
    }
  }

  // Step 1-6: Parse speech/text, identify language, extract intent & entities, fetch read-only queries immediately
  const parsed = await callAiService(
    '/ai/process-voice',
    { text, language, role: req.user.role },
    async (p) => {
      const lower = (p.text || '').toLowerCase();
      const isTamil = /[\u0B80-\u0BFF]/.test(p.text || '') || p.language === 'ta';
      const qtyMatch = (p.text || '').match(/\d+/);
      const qty = qtyMatch ? parseInt(qtyMatch[0], 10) : 0;

      let intent = 'unknown';
      if (lower.includes('சம்பளம்') || lower.includes('salary') || lower.includes('earning') || lower.includes('wage')) {
        intent = 'query_earnings';
      } else if (lower.includes('வேலை') || lower.includes('task') || lower.includes('work')) {
        intent = 'query_tasks';
      } else if (lower.includes('நெய்') || lower.includes('முடி') || lower.includes('completed') || lower.includes('finished') || qty > 0) {
        intent = 'update_production';
      } else if (lower.includes('வருகை') || lower.includes('attendance') || lower.includes('present') || lower.includes('check in')) {
        intent = 'mark_attendance';
      } else if (lower.includes('சிக்கல்') || lower.includes('problem') || lower.includes('issue') || lower.includes('broken')) {
        intent = 'report_difficulty';
      } else if (lower.includes('stock') || lower.includes('inventory') || lower.includes('இருப்பு')) {
        intent = 'query_inventory';
      }

      return {
        detected_language: isTamil ? 'ta' : 'en',
        intent,
        entities: { quantity: qty, issue: p.text },
        requires_confirmation: ['update_production', 'mark_attendance', 'report_difficulty'].includes(intent),
        operating_mode: 'multilingual_rule_parser_fallback',
      };
    }
  );

  // Fulfill read-only enquiries with real MongoDB data for the authenticated user
  let queryData = null;
  let replyEn = 'Command understood. Please confirm if you want to proceed.';
  let replyTa = 'உங்கள் கட்டளை புரிந்துகொள்ளப்பட்டது. தொடர உறுதிப்படுத்தவும்.';

  if (parsed.intent === 'query_earnings' && req.artisanProfile) {
    const payments = await Payment.find({ artisanId: req.artisanProfile._id }).lean();
    const paid = payments.filter((p) => p.status === 'paid').reduce((s, p) => s + p.totalAmount, 0);
    const pending = payments.filter((p) => p.status !== 'paid').reduce((s, p) => s + p.totalAmount, 0);
    queryData = { paidInr: paid, pendingInr: pending };
    replyEn = `Your paid earnings total ₹${paid.toLocaleString('en-IN')}, with ₹${pending.toLocaleString('en-IN')} pending approval.`;
    replyTa = `உங்கள் பெறப்பட்ட சம்பளம் ₹${paid.toLocaleString('en-IN')}. ஒப்புதலுக்காக காத்திருப்பது ₹${pending.toLocaleString('en-IN')}.`;
  } else if (parsed.intent === 'query_tasks' && req.artisanProfile) {
    const tasks = await ProductionTask.find({
      artisanId: req.artisanProfile._id,
      status: { $ne: 'completed' },
    })
      .select('taskCode title targetQuantity completedQuantity status')
      .lean();
    queryData = { tasks };
    replyEn =
      tasks.length > 0
        ? `You have ${tasks.length} active task(s): ${tasks.map((t) => `${t.title} (${t.completedQuantity}/${t.targetQuantity})`).join(', ')}.`
        : 'You have no pending tasks right now.';
    replyTa =
      tasks.length > 0
        ? `உங்களுக்கு ${tasks.length} பணிகள் உள்ளன: ${tasks.map((t) => `${t.title} (${t.completedQuantity}/${t.targetQuantity})`).join(', ')}.`
        : 'தற்போது நிலுவையில் உள்ள பணிகள் இல்லை.';
  } else if (parsed.intent === 'query_inventory' && ['super_admin', 'cluster_admin'].includes(req.user.role)) {
    const lowStock = await RawMaterial.find({
      ...(req.effectiveClusterId ? { clusterId: req.effectiveClusterId } : {}),
      $expr: { $lte: ['$stockQuantity', '$minimumThreshold'] },
    })
      .select('name stockQuantity unit')
      .lean();
    queryData = { lowStock };
    replyEn = `${lowStock.length} material(s) are currently below minimum stock threshold.`;
    replyTa = `${lowStock.length} மூலப்பொருட்கள் குறைந்தபட்ச அளவிற்கு கீழே உள்ளன.`;
  } else if (parsed.intent === 'update_production') {
    const qty = parsed.entities?.quantity || 0;
    replyEn = `Proposed action: Log ${qty} completed units to your active production task. Confirm to save.`;
    replyTa = `முன்மொழியப்பட்ட செயல்: உங்கள் பணியில் ${qty} அலகுகள் முடிந்ததாக பதிவு செய்யவா? உறுதிப்படுத்தவும்.`;
  } else if (parsed.intent === 'mark_attendance') {
    replyEn = 'Proposed action: Mark today as Present (Check-in). Confirm to save.';
    replyTa = 'முன்மொழியப்பட்ட செயல்: இன்றைய வருகையை பதிவு செய்யவா? உறுதிப்படுத்தவும்.';
  } else if (parsed.intent === 'report_difficulty') {
    replyEn = 'Proposed action: Send production difficulty alert to your Cluster Admin. Confirm to send.';
    replyTa = 'முன்மொழியப்பட்ட செயல்: உங்கள் பணிச் சிக்கலை நிர்வாகிக்கு அனுப்பவா? உறுதிப்படுத்தவும்.';
  }

  return sendSuccess(res, {
    ...parsed,
    queryData,
    replyEn,
    replyTa,
  });
});

// ---- 2. Approvals & Notifications ----
exports.listApprovals = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.effectiveClusterId) filter.clusterId = req.effectiveClusterId;
  if (req.query.status) filter.status = req.query.status;

  const approvals = await ApprovalRequest.find(filter).sort({ createdAt: -1 }).lean();
  return sendSuccess(res, approvals);
});

exports.decideApproval = asyncHandler(async (req, res) => {
  const { status, decisionNotes = '' } = req.body;
  if (!['approved', 'rejected'].includes(status)) throw new ApiError(400, 'Invalid decision status');

  const approval = await ApprovalRequest.findByIdAndUpdate(
    req.params.id,
    { status, decisionNotes, reviewedBy: req.user._id, reviewedAt: new Date() },
    { new: true }
  );
  if (!approval) throw new ApiError(404, 'Approval request not found');

  await logAudit({ req, action: 'APPROVAL_DECISION', resourceType: 'ApprovalRequest', resourceId: approval._id, details: { status } });
  return sendSuccess(res, approval, `Approval request ${status}`);
});

const notificationScope = (user) => {
  const orConditions = [{ userId: user._id }];
  if (user.clusterId) {
    orConditions.push({ userId: null, clusterId: user.clusterId, targetRole: user.role });
    orConditions.push({ userId: null, clusterId: user.clusterId, targetRole: '' });
  }
  orConditions.push({ userId: null, clusterId: null, targetRole: user.role });

  return { $or: orConditions };
};

exports.listNotifications = asyncHandler(async (req, res) => {
  const notifications = await Notification.find(notificationScope(req.user)).sort({ createdAt: -1 }).limit(50).lean();
  return sendSuccess(res, notifications);
});

exports.markNotificationRead = asyncHandler(async (req, res) => {
  const doc = await Notification.findOneAndUpdate(
    { _id: req.params.id, ...notificationScope(req.user) }, { isRead: true }, { new: true }
  );
  if (!doc) throw new ApiError(404, 'Notification not found');
  return sendSuccess(res, doc);
});

// ---- 3. Offline-First Sync ----
exports.getSyncBootstrap = asyncHandler(async (req, res) => {
  if (!req.artisanProfile) {
    return sendSuccess(res, { tasks: [], attendance: [], lastSyncedAt: new Date().toISOString() });
  }
  const [tasks, attendance] = await Promise.all([
    ProductionTask.find({ artisanId: req.artisanProfile._id, status: { $ne: 'completed' } })
      .populate('productId', 'name sku')
      .lean(),
    Attendance.find({ artisanId: req.artisanProfile._id }).sort({ date: -1 }).limit(14).lean(),
  ]);
  return sendSuccess(res, { tasks, attendance, lastSyncedAt: new Date().toISOString() });
});

exports.batchSyncOfflineQueue = asyncHandler(async (req, res) => {
  const { operations = [] } = req.body;
  if (!req.artisanProfile) throw new ApiError(403, 'Artisan profile required');
  if (!Array.isArray(operations)) throw new ApiError(400, 'Operations must be an array');
  const { _id: artisanId, clusterId } = req.artisanProfile;
  const results = [];

  for (const op of operations) {
    const { idempotencyKey, type, payload = {} } = op || {};
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      results.push({ idempotencyKey, status: 'error', message: 'Invalid operation details' });
      continue;
    }
    try {
      if (type === 'attendance') {
        const dup = idempotencyKey ? await Attendance.findOne({ idempotencyKey, artisanId, clusterId }).lean() : null;
        if (dup) {
          results.push({ idempotencyKey, status: 'deduplicated', recordId: dup._id });
          continue;
        }
        const today = payload.date || new Date().toISOString().slice(0, 10);
        const existingDate = await Attendance.findOne({ artisanId, date: today });
        if (existingDate) {
          results.push({ idempotencyKey, status: 'conflict_resolved_existing', recordId: existingDate._id });
          continue;
        }
        const created = await Attendance.create({
          clusterId,
          artisanId,
          date: today,
          status: payload.status || 'present',
          checkInTime: payload.checkInTime ? new Date(payload.checkInTime) : new Date(),
          idempotencyKey,
        });
        results.push({ idempotencyKey, status: 'synced', recordId: created._id });
      } else if (type === 'production_log') {
        const task = await ProductionTask.findOne({ _id: payload.taskId, artisanId, clusterId });
        if (!task) {
          results.push({ idempotencyKey, status: 'error', message: 'Assigned task not found' });
          continue;
        }
        const dup = idempotencyKey
          ? await ProductionLog.findOne({ idempotencyKey, artisanId, taskId: task._id }).lean()
          : null;
        if (dup) {
          results.push({ idempotencyKey, status: 'deduplicated', recordId: dup._id });
          continue;
        }
        const units = Math.max(0, Number(payload.unitsProduced || 0));
        const log = await ProductionLog.create({
          clusterId: task.clusterId,
          taskId: task._id,
          artisanId,
          unitsProduced: units,
          hoursWorked: Number(payload.hoursWorked || 0),
          notes: payload.notes || 'Offline synced log',
          source: 'offline_sync',
          idempotencyKey,
        });
        task.completedQuantity += units;
        if (task.status === 'assigned') task.status = 'in_progress';
        await task.save();
        await Order.findByIdAndUpdate(task.orderId, { $inc: { completedQuantity: units } });
        results.push({ idempotencyKey, status: 'synced', recordId: log._id });
      } else {
        results.push({ idempotencyKey, status: 'unsupported_type' });
      }
    } catch (err) {
      results.push({ idempotencyKey, status: 'error', message: err.code === 11000 ? 'Operation key is already in use' : 'Could not sync this operation' });
    }
  }

  return sendSuccess(res, { results, syncedAt: new Date().toISOString() }, 'Offline batch processed');
});

// ---- 4. Dynamic Dashboard Analytics & Reports ----
exports.getDemandForecast = asyncHandler(async (req, res) => {
  const now = new Date();
  const currentMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const months = Array.from({ length: 6 }, (_, index) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 6 + index, 1)));
  const filter = { createdAt: { $gte: months[0], $lt: currentMonth }, status: { $ne: 'Cancelled' } };
  if (req.effectiveClusterId) filter.clusterId = req.effectiveClusterId;
  // Mongoose queries cast the tenant identifier before fetching only the timestamps.
  const cursor = Order.find(filter).select('createdAt -_id').lean().cursor();
  const counts = new Map(months.map((month) => [month.toISOString().slice(0, 7), 0]));
  for await (const { createdAt } of cursor) {
    const key = createdAt.toISOString().slice(0, 7);
    counts.set(key, counts.get(key) + 1);
  }
  const history = [...counts].map(([month, orders]) => ({ month, orders }));
  const firstObserved = history.findIndex(({ orders }) => orders > 0);
  const observed = firstObserved < 0 ? [] : history.slice(firstObserved);
  if (observed.filter(({ orders }) => orders > 0).length < 2) {
    return sendSuccess(res, { history: observed, forecast: [], status: 'insufficient_history' });
  }

  let result;
  try {
    result = await callAiService('/ai/predict-demand', {
      historical_monthly_orders: observed.map(({ orders }) => orders),
      horizon_months: 3,
      season_factor: 1,
    });
  } catch {
    throw new ApiError(503, 'Demand forecasting is unavailable. Try again when the AI service is online.');
  }
  const values = result.predicted_monthly_orders;
  if (!Array.isArray(values) || values.length !== 3 || values.some((n) => !Number.isSafeInteger(n) || n < 0)) {
    throw new ApiError(502, 'The AI service returned an invalid demand forecast.');
  }
  const forecast = values.map((orders, index) => ({
    month: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + index, 1)).toISOString().slice(0, 7),
    orders,
  }));
  return sendSuccess(res, { history: observed, forecast, status: 'ready', mode: result.operating_mode, note: result.note });
});

exports.getDashboardAnalytics = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.effectiveClusterId) filter.clusterId = req.effectiveClusterId;

  const { startDate, endDate } = req.query;
  const dateFilter = {};
  if (startDate || endDate) {
    dateFilter.createdAt = {};
    if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
    if (endDate) dateFilter.createdAt.$lte = new Date(endDate);
  }

  const [
    orders,
    artisans,
    materials,
    tasks,
    qualityReports,
    payments,
    recommendations,
    clusters,
    collaborations,
    wasteMaterials,
  ] = await Promise.all([
    Order.find({ ...filter, ...dateFilter }).lean(),
    Artisan.find(filter).lean(),
    RawMaterial.find(filter).lean(),
    ProductionTask.find(filter).lean(),
    QualityReport.find(filter).lean(),
    Payment.find(filter).lean(),
    AiRecommendation.find({ ...filter, status: 'active' }).sort({ createdAt: -1 }).limit(6).lean(),
    Cluster.find({ approvalStatus: 'approved' }).lean(),
    CollaborationRequest.find(req.effectiveClusterId ? { leadClusterId: req.effectiveClusterId } : {}).lean(),
    WasteMaterial.find(filter).lean(),
  ]);

  const totalOrders = orders.length;
  const completedOrders = orders.filter((o) => o.status === 'Delivered').length;
  const pendingOrders = orders.filter((o) => o.status === 'Pending').length;
  const activeOrders = orders.filter((o) => !['Delivered', 'Cancelled', 'Pending'].includes(o.status)).length;

  const monthlyRevenue = orders
    .filter((o) => o.status !== 'Cancelled')
    .reduce((s, o) => s + (o.totalAmount || 0), 0);
  const monthlyExpenses = orders
    .filter((o) => o.status !== 'Cancelled')
    .reduce((s, o) => s + (o.estimatedCost || 0), 0);
  const estimatedProfit = Math.round((monthlyRevenue - monthlyExpenses) * 100) / 100;

  const totalArtisans = artisans.length;
  const activeArtisans = artisans.filter((a) => a.availabilityStatus !== 'inactive' && a.availabilityStatus !== 'on_leave').length;

  const inventoryAlerts = materials.filter((m) => m.stockQuantity <= m.minimumThreshold).length;

  const totalTargetUnits = tasks.reduce((s, t) => s + (t.targetQuantity || 0), 0);
  const totalCompletedUnits = tasks.reduce((s, t) => s + (t.completedQuantity || 0), 0);
  const productionEfficiency = totalTargetUnits > 0 ? Math.min(100, Math.round((totalCompletedUnits / totalTargetUnits) * 1000) / 10) : 0;

  const inspectedUnits = qualityReports.reduce((s, q) => s + (q.batchSize || 0), 0);
  const rejectedUnits = qualityReports.reduce((s, q) => s + (q.rejectedUnits || 0), 0);
  const qualityRejectionRate = inspectedUnits > 0 ? Math.round((rejectedUnits / inspectedUnits) * 1000) / 10 : 0;

  const pendingArtisanPayments = payments
    .filter((p) => p.recipientType === 'artisan' && p.status === 'pending_approval')
    .reduce((s, p) => s + (p.totalAmount || 0), 0);

  // Order status breakdown for Pie Chart
  const statusMap = {};
  for (const o of orders) {
    statusMap[o.status] = (statusMap[o.status] || 0) + 1;
  }
  const orderStatusDistribution = Object.entries(statusMap).map(([name, value]) => ({ name, value }));

  // Monthly revenue vs expenses series from orders
  const monthBuckets = {};
  for (const o of orders) {
    if (o.status === 'Cancelled') continue;
    const key = new Date(o.createdAt).toISOString().slice(0, 7);
    if (!monthBuckets[key]) monthBuckets[key] = { month: key, revenue: 0, expenses: 0, profit: 0 };
    monthBuckets[key].revenue += o.totalAmount || 0;
    monthBuckets[key].expenses += o.estimatedCost || 0;
    monthBuckets[key].profit = Math.round(monthBuckets[key].revenue - monthBuckets[key].expenses);
  }
  const financialTrend = Object.values(monthBuckets).sort((a, b) => a.month.localeCompare(b.month));

  // Cluster capacity comparison for Bar Chart
  const clusterPerformance = clusters.map((c) => {
    const cOrders = orders.filter((o) => String(o.clusterId) === String(c._id));
    return {
      name: c.village,
      dailyCapacity: c.dailyCapacityUnits,
      orderUnits: cOrders.reduce((s, o) => s + (o.quantity || 0), 0),
      qualityRating: c.qualityRating,
    };
  });

  // Order Fulfilment Funnel stages
  const funnelCounts = [
    { stage: 'Enquiry / Pending', count: orders.filter((o) => ['Enquiry', 'Pending'].includes(o.status)).length },
    { stage: 'Confirmed', count: orders.filter((o) => o.status === 'Confirmed').length },
    { stage: 'In Production', count: orders.filter((o) => ['In Production', 'Collaborated'].includes(o.status)).length },
    { stage: 'Quality Check', count: orders.filter((o) => o.status === 'Quality Check').length },
    { stage: 'Ready / Delivered', count: orders.filter((o) => ['Ready for Dispatch', 'Delivered'].includes(o.status)).length },
  ];

  return sendSuccess(res, {
    kpis: {
      totalOrders,
      activeOrders,
      completedOrders,
      pendingOrders,
      totalArtisans,
      activeArtisans,
      monthlyRevenue: Math.round(monthlyRevenue),
      monthlyExpenses: Math.round(monthlyExpenses),
      estimatedProfit: Math.round(estimatedProfit),
      inventoryAlerts,
      productionEfficiency,
      qualityRejectionRate,
      pendingArtisanPayments: Math.round(pendingArtisanPayments),
      activeCollaborations: collaborations.length,
      reusableWasteKg: Math.round(wasteMaterials.reduce((s, w) => s + (w.reusableKg || 0), 0) * 10) / 10,
    },
    charts: {
      orderStatusDistribution,
      orderFulfilmentFunnel: funnelCounts,
      financialTrend,
      clusterPerformance,
    },
    recentOrders: orders.slice(0, 8),
    aiRecommendations: recommendations,
  });
});

exports.getReportsSummary = asyncHandler(async (req, res) => {
  const filter = req.effectiveClusterId ? { clusterId: req.effectiveClusterId } : {};
  const { startDate, endDate } = req.query;
  const dateFilter = {};
  if (startDate || endDate) {
    dateFilter.createdAt = {};
    if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
    if (endDate) dateFilter.createdAt.$lte = new Date(endDate);
  }

  const [orders, payments, quality, waste, materials, procurements, reservations, tasks, attendance, artisans] = await Promise.all([
    Order.find({ ...filter, ...dateFilter }).lean(),
    Payment.find({ ...filter, ...dateFilter }).lean(),
    QualityReport.find({ ...filter, ...dateFilter }).lean(),
    WasteMaterial.find({ ...filter, ...dateFilter }).lean(),
    RawMaterial.find(filter).lean(),
    ProcurementRequest.find({ ...filter, ...dateFilter }).lean(),
    MaterialReservation.find(filter).lean(),
    ProductionTask.find(filter).lean(),
    Attendance.find(filter).lean(),
    Artisan.find(filter).lean(),
  ]);

  const nonCancelledOrders = orders.filter((o) => o.status !== 'Cancelled');
  const recordedRevenueInr = nonCancelledOrders.reduce((s, o) => s + (o.totalAmount || 0), 0);
  const estimatedOrderCostsInr = nonCancelledOrders.reduce((s, o) => s + (o.estimatedCost || 0), 0);
  const paidPayrollInr = payments.filter((p) => p.status === 'paid').reduce((s, p) => s + (p.totalAmount || 0), 0);
  const approvedPayrollInr = payments.filter((p) => p.status === 'approved').reduce((s, p) => s + (p.totalAmount || 0), 0);
  const pendingPayrollInr = payments.filter((p) => p.status === 'pending_approval').reduce((s, p) => s + (p.totalAmount || 0), 0);
  const totalTargetUnits = tasks.reduce((s, t) => s + (t.targetQuantity || 0), 0);
  const totalCompletedUnits = tasks.reduce((s, t) => s + (t.completedQuantity || 0), 0);
  const inspectedUnits = quality.reduce((s, q) => s + (q.batchSize || 0), 0);
  const approvedInspections = quality.filter((q) => q.humanDecision === 'approved');
  const passedUnits = approvedInspections.reduce((s, q) => s + (q.approvedUnits || 0), 0);
  const firstPassUnits = approvedInspections
    .filter((q) => !q.postRepairImageUrl)
    .reduce((s, q) => s + (q.approvedUnits || 0), 0);
  const rejectedUnits = quality.reduce((s, q) => s + (q.rejectedUnits || 0), 0);
  const totalWasteKg = waste.reduce((s, w) => s + (w.quantityKg || 0), 0);
  const utilizedWasteKg = waste.reduce((s, w) => s + (w.utilizedKg || 0), 0);

  return sendSuccess(res, {
    generatedAt: new Date().toISOString(),
    period: { startDate: startDate || null, endDate: endDate || null },
    ordersSummary: {
      total: orders.length,
      delivered: orders.filter((o) => o.status === 'Delivered').length,
      inProgress: orders.filter((o) => ['Confirmed', 'In Production', 'Quality Check', 'Ready for Dispatch'].includes(o.status)).length,
      totalRevenueInr: Math.round(recordedRevenueInr),
      estimatedCostsInr: Math.round(estimatedOrderCostsInr),
      estimatedGrossMarginInr: Math.round(recordedRevenueInr - estimatedOrderCostsInr),
    },
    inventoryProcurementSummary: {
      totalMaterials: materials.length,
      lowStockCount: materials.filter((m) => m.stockQuantity <= m.minimumThreshold).length,
      totalReservedUnits: Math.round(reservations.reduce((s, r) => s + (r.reservedQuantity || 0), 0) * 10) / 10,
      totalConsumedUnits: Math.round(reservations.reduce((s, r) => s + (r.consumedQuantity || 0), 0) * 10) / 10,
      procurementRequestsTotal: procurements.length,
      procurementOpenCount: procurements.filter((p) => !['delivered', 'cancelled'].includes(p.status)).length,
    },
    productionSummary: {
      totalTasks: tasks.length,
      completedTasks: tasks.filter((t) => t.status === 'completed').length,
      totalTargetUnits,
      totalCompletedUnits,
      completionRatePercent: totalTargetUnits > 0 ? Math.min(100, Math.round((totalCompletedUnits / totalTargetUnits) * 1000) / 10) : 0,
    },
    qualitySummary: {
      inspectionsCount: quality.length,
      inspectedUnits,
      passedUnits,
      rejectedUnits,
      firstPassYieldPercent: inspectedUnits > 0 ? Math.round((firstPassUnits / inspectedUnits) * 1000) / 10 : 100,
      avgQualityScore:
        quality.length > 0 ? Math.round((quality.reduce((s, q) => s + q.qualityScore, 0) / quality.length) * 10) / 10 : 100,
    },
    workforceAttendanceSummary: {
      totalArtisans: artisans.length,
      attendanceRecords: attendance.length,
      presentRecords: attendance.filter((a) => ['present', 'half_day'].includes(a.status)).length,
      attendanceRatePercent:
        attendance.length > 0
          ? Math.round((attendance.filter((a) => ['present', 'half_day'].includes(a.status)).length / attendance.length) * 1000) / 10
          : 0,
    },
    payrollSummary: {
      totalRecords: payments.length,
      totalDisbursedInr: Math.round(paidPayrollInr),
      approvedAwaitingDisbursementInr: Math.round(approvedPayrollInr),
      pendingApprovalInr: Math.round(pendingPayrollInr),
      disputedCount: payments.filter((p) => p.status === 'disputed').length,
    },
    sustainabilitySummary: {
      totalWasteKg: Math.round(totalWasteKg * 10) / 10,
      utilizedWasteKg: Math.round(utilizedWasteKg * 10) / 10,
      recoveryRatePercent: totalWasteKg > 0 ? Math.round((utilizedWasteKg / totalWasteKg) * 1000) / 10 : 0,
      verifiedSavingsInr: Math.round(waste.reduce((s, w) => s + (w.verifiedSavingsInr || 0), 0)),
      estimatedPotentialSavingsInr: Math.round(waste.reduce((s, w) => s + (w.estimatedPotentialSavingsInr || 0), 0)),
    },
    dataClassificationNote: 'All totals are computed directly from MongoDB records; estimated figures are explicitly labeled as estimated.',
  });
});

exports.getActionCentre = asyncHandler(async (req, res) => {
  const filter = req.effectiveClusterId ? { clusterId: req.effectiveClusterId } : {};
  const soon = new Date(Date.now() + 7 * 86400000);

  const [ordersAtRisk, lowMaterials, pendingApprovals, pendingPayments, pendingQc, openDisruptions] = await Promise.all([
    Order.find({ ...filter, status: { $nin: ['Delivered', 'Cancelled', 'Ready for Dispatch'] }, deliveryDeadline: { $lte: soon } })
      .select('orderNumber productName quantity completedQuantity deliveryDeadline status')
      .lean(),
    RawMaterial.find({ ...filter, $expr: { $lte: ['$stockQuantity', '$minimumThreshold'] } })
      .select('materialCode name stockQuantity minimumThreshold unit')
      .lean(),
    ApprovalRequest.find({ ...filter, status: 'pending' }).sort({ createdAt: -1 }).limit(10).lean(),
    Payment.find({ ...filter, status: 'pending_approval' }).populate('artisanId', 'fullName').lean(),
    QualityReport.find({ ...filter, humanDecision: 'pending' }).select('reportNumber aiStatus qualityScore').lean(),
    require('../models').DisruptionEvent.find({ ...filter, status: { $in: ['detected', 'plan_generated'] } }).lean(),
  ]);

  const actions = [];

  openDisruptions.forEach((d) => {
    actions.push({
      id: `dsp-${d._id}`,
      urgency: 'critical',
      category: 'Production Disruption',
      title: `${d.eventCode}: ${d.title} (-${d.lostCapacityUnits} units)`,
      recommendedActions: [
        { label: 'Review Recovery Plans', to: '/admin/production' },
        { label: 'Check Cluster Network', to: '/admin/collaboration' },
      ],
    });
  });

  lowMaterials.forEach((m) => {
    actions.push({
      id: `mat-${m._id}`,
      urgency: m.stockQuantity === 0 ? 'critical' : 'high',
      category: 'Material Shortage',
      title: `${m.name} low (${m.stockQuantity}/${m.minimumThreshold} ${m.unit})`,
      recommendedActions: [
        { label: 'Review Procurement Options', to: '/admin/procurement' },
        { label: 'Check Material Exchange', to: '/admin/circular-marketplace' },
      ],
    });
  });

  ordersAtRisk.forEach((o) => {
    actions.push({
      id: `ord-${o._id}`,
      urgency: 'high',
      category: 'Order At Risk',
      title: `Order ${o.orderNumber} (${o.completedQuantity}/${o.quantity} units) due ${new Date(o.deliveryDeadline).toLocaleDateString('en-IN')}`,
      recommendedActions: [
        { label: 'Review Production Schedule', to: '/admin/production' },
        { label: 'Inspect Order Details', to: '/admin/orders' },
      ],
    });
  });

  pendingQc.forEach((q) => {
    actions.push({
      id: `qc-${q._id}`,
      urgency: q.aiStatus === 'Fail' ? 'high' : 'medium',
      category: 'Quality Review',
      title: `Quality Report ${q.reportNumber} (${q.aiStatus}, ${q.qualityScore}/100) awaiting sign-off`,
      recommendedActions: [{ label: 'Review Quality Report', to: '/admin/quality' }],
    });
  });

  pendingPayments.forEach((p) => {
    actions.push({
      id: `pay-${p._id}`,
      urgency: 'medium',
      category: 'Payroll Approval',
      title: `${p.paymentNumber} for ${p.artisanId?.fullName || 'Artisan'} (₹${p.totalAmount.toLocaleString('en-IN')})`,
      recommendedActions: [{ label: 'Approve Payment', to: '/admin/payments' }],
    });
  });

  const urgencyRank = { critical: 0, high: 1, medium: 2, low: 3 };
  actions.sort((a, b) => urgencyRank[a.urgency] - urgencyRank[b.urgency]);

  return sendSuccess(res, {
    summary: {
      criticalCount: actions.filter((a) => a.urgency === 'critical').length,
      highCount: actions.filter((a) => a.urgency === 'high').length,
      pendingApprovalsCount: pendingApprovals.length + pendingPayments.length,
    },
    actions,
  });
});
