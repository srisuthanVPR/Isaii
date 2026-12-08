const { ProductionTask, ProductionLog, Attendance, Artisan, Order, Cluster } = require('../models');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { callAiService } = require('../services/aiClient');
const { emitClusterEvent } = require('../services/socketService');
const { logAudit, createNotification } = require('../services/auditService');

exports.listTasks = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role === 'artisan') {
    if (!req.artisanProfile) throw new ApiError(403, 'Artisan profile required');
    filter.artisanId = req.artisanProfile._id;
  } else if (req.effectiveClusterId) {
    filter.clusterId = req.effectiveClusterId;
  }
  if (req.query.status) filter.status = req.query.status;
  if (req.query.orderId) filter.orderId = req.query.orderId;

  const tasks = await ProductionTask.find(filter)
    .populate('artisanId', 'fullName artisanCode skills dailyCapacityUnits maxWorkingHoursPerDay')
    .populate('orderId', 'orderNumber deliveryDeadline priority status')
    .populate('productId', 'name sku laborRatePerUnit')
    .sort({ deadline: 1 })
    .lean();

  return sendSuccess(res, tasks);
});

exports.createTask = asyncHandler(async (req, res) => {
  const { orderId, productId, artisanId, title, requiredSkill, targetQuantity, dailyTarget, estimatedHours, priority, deadline } =
    req.body;

  const orderFilter = { _id: orderId };
  if (req.effectiveClusterId) orderFilter.clusterId = req.effectiveClusterId;
  const order = await Order.findOne(orderFilter).select('clusterId productId').lean();
  if (!order) throw new ApiError(404, 'Production order was not found in the selected cluster');
  if (String(order.productId) !== String(productId)) throw new ApiError(400, 'Select the product listed on the order');
  const clusterId = order.clusterId;

  if (artisanId) {
    const artisan = await Artisan.findOne({ _id: artisanId, clusterId }).lean();
    if (!artisan) throw new ApiError(404, 'Artisan not found in cluster');

    // Guard against overloading artisan beyond configured capacity
    const activeTasks = await ProductionTask.find({
      artisanId,
      status: { $in: ['assigned', 'in_progress', 'rework'] },
    }).lean();
    const existingDailyLoad = activeTasks.reduce((sum, t) => sum + (t.dailyTarget || 0), 0);
    const requestedDaily = Number(dailyTarget || Math.min(artisan.dailyCapacityUnits, targetQuantity));
    if (existingDailyLoad + requestedDaily > artisan.dailyCapacityUnits * 1.15) {
      throw new ApiError(
        400,
        `Artisan capacity exceeded: current daily load ${existingDailyLoad} + ${requestedDaily} > max ${artisan.dailyCapacityUnits} units/day`
      );
    }
  }

  const task = await ProductionTask.create({
    taskCode: `TSK-${Date.now().toString().slice(-6)}`,
    clusterId,
    orderId,
    productId,
    artisanId: artisanId || null,
    title,
    requiredSkill: requiredSkill || 'Handloom Weaving',
    targetQuantity,
    dailyTarget: dailyTarget || 10,
    estimatedHours: estimatedHours || 8,
    priority: priority || 'medium',
    status: artisanId ? 'assigned' : 'queued',
    deadline: new Date(deadline),
  });

  if (artisanId) {
    const artisan = await Artisan.findById(artisanId).lean();
    if (artisan) {
      await createNotification({
        userId: artisan.userId,
        clusterId,
        type: 'production',
        title: `New Task Assigned: ${task.taskCode}`,
        message: `${title} (${targetQuantity} units).`,
        link: '/artisan/tasks',
      });
    }
  }

  emitClusterEvent(clusterId, 'production:updated', { taskId: task._id, status: task.status });
  return sendSuccess(res, task, 'Production task created', 201);
});

exports.updateTask = asyncHandler(async (req, res) => {
  const task = await ProductionTask.findById(req.params.id);
  if (!task) throw new ApiError(404, 'Production task not found');

  if (req.user.role === 'artisan') {
    if (!req.artisanProfile || String(task.artisanId) !== String(req.artisanProfile._id)) {
      throw new ApiError(403, 'Artisans can only update their own assigned tasks');
    }
  } else if (req.user.role === 'cluster_admin' && String(task.clusterId) !== String(req.user.clusterId)) {
    throw new ApiError(403, 'Cross-cluster task modification forbidden');
  }

  const { status, artisanId, difficultyReported, deadline } = req.body;
  if (status) task.status = status;
  if (artisanId !== undefined && req.user.role !== 'artisan') {
    if (artisanId && !(await Artisan.exists({ _id: artisanId, clusterId: task.clusterId }))) {
      throw new ApiError(404, 'Artisan was not found in the task cluster');
    }
    task.artisanId = artisanId;
    if (task.status === 'queued' && artisanId) task.status = 'assigned';
  }
  if (difficultyReported !== undefined) task.difficultyReported = difficultyReported;
  if (deadline && req.user.role !== 'artisan') task.deadline = new Date(deadline);

  await task.save();
  emitClusterEvent(task.clusterId, 'production:updated', { taskId: task._id, status: task.status });
  return sendSuccess(res, task, 'Task updated');
});

exports.logProductionProgress = asyncHandler(async (req, res) => {
  const { taskId, unitsProduced, hoursWorked = 0, scrapGeneratedKg = 0, notes = '', source = 'web', idempotencyKey } = req.body;

  const task = await ProductionTask.findById(taskId);
  if (!task) throw new ApiError(404, 'Production task not found');

  if (req.user.role === 'artisan'
    && (!req.artisanProfile || String(task.artisanId) !== String(req.artisanProfile._id))) {
    throw new ApiError(403, 'Cannot log progress for another artisan task');
  }
  if (req.effectiveClusterId && String(task.clusterId) !== String(req.effectiveClusterId)) {
    throw new ApiError(403, 'Cannot log progress outside the selected cluster');
  }
  const artisanId = req.artisanProfile?._id || task.artisanId || req.body.artisanId;
  if (!artisanId) throw new ApiError(400, 'Select an artisan before logging progress');
  if (!(await Artisan.exists({ _id: artisanId, clusterId: task.clusterId }))) {
    throw new ApiError(404, 'Artisan was not found in the task cluster');
  }

  if (idempotencyKey) {
    const duplicate = await ProductionLog.findOne({ idempotencyKey, taskId: task._id, artisanId }).lean();
    if (duplicate) return sendSuccess(res, duplicate, 'Duplicate production update skipped (idempotent)');
  }

  const units = Number(unitsProduced);
  const log = await ProductionLog.create({
    clusterId: task.clusterId,
    taskId: task._id,
    artisanId,
    unitsProduced: units,
    hoursWorked: Number(hoursWorked),
    scrapGeneratedKg: Number(scrapGeneratedKg),
    notes,
    source,
    idempotencyKey: idempotencyKey || undefined,
  });

  task.completedQuantity += units;
  if (task.status === 'assigned' || task.status === 'queued') {
    task.status = 'in_progress';
  }
  if (task.completedQuantity >= task.targetQuantity && task.status === 'in_progress') {
    task.status = 'quality_check';
  }
  await task.save();

  await Order.findByIdAndUpdate(task.orderId, { $inc: { completedQuantity: units } });
  await Artisan.findByIdAndUpdate(artisanId, { $inc: { totalCompletedUnits: units } });

  emitClusterEvent(task.clusterId, 'production:updated', { taskId: task._id, completedQuantity: task.completedQuantity });
  return sendSuccess(res, { log, task }, 'Production progress logged', 201);
});

exports.optimizeAllocation = asyncHandler(async (req, res) => {
  const clusterId = req.effectiveClusterId;
  if (!clusterId) throw new ApiError(400, 'Select a cluster before optimizing production allocation');
  if (!(await Cluster.exists({ _id: clusterId }))) throw new ApiError(404, 'Allocation cluster was not found');

  const [artisans, tasks] = await Promise.all([
    Artisan.find({ clusterId, availabilityStatus: { $in: ['available', 'busy'] } }).lean(),
    ProductionTask.find({ clusterId, status: { $in: ['queued', 'assigned', 'rework'] } }).lean(),
  ]);

  const payload = {
    artisans: artisans.map((a) => ({
      artisan_id: String(a._id),
      name: a.fullName,
      skills: a.skills,
      daily_capacity: a.dailyCapacityUnits,
      max_hours: a.maxWorkingHoursPerDay,
      quality_score: a.qualityScore,
    })),
    tasks: tasks.map((t) => ({
      task_id: String(t._id),
      title: t.title,
      required_skill: t.requiredSkill,
      remaining_units: Math.max(1, t.targetQuantity - t.completedQuantity),
      estimated_hours: t.estimatedHours,
      priority: t.priority,
      deadline_days: Math.max(1, Math.ceil((new Date(t.deadline) - Date.now()) / 86400000)),
    })),
  };

  const result = await callAiService('/ai/optimize-production', payload, async (p) => {
    const loadMap = {};
    p.artisans.forEach((a) => {
      loadMap[a.artisan_id] = 0;
    });
    const assignments = [];
    for (const t of p.tasks) {
      const candidates = p.artisans
        .filter((a) => loadMap[a.artisan_id] + Math.min(t.remaining_units, a.daily_capacity) <= a.daily_capacity * 3)
        .sort((a, b) => {
          const aMatch = a.skills.includes(t.required_skill) ? 1 : 0;
          const bMatch = b.skills.includes(t.required_skill) ? 1 : 0;
          if (bMatch !== aMatch) return bMatch - aMatch;
          return loadMap[a.artisan_id] - loadMap[b.artisan_id];
        });
      if (candidates.length > 0) {
        const chosen = candidates[0];
        loadMap[chosen.artisan_id] += Math.min(t.remaining_units, chosen.daily_capacity);
        assignments.push({
          task_id: t.task_id,
          task_title: t.title,
          artisan_id: chosen.artisan_id,
          artisan_name: chosen.name,
          skill_matched: chosen.skills.includes(t.required_skill),
          reason: `Matched on ${t.required_skill} with spare capacity (${chosen.daily_capacity} units/day)`,
        });
      }
    }
    return { solver: 'greedy_capacity_fallback', assignments, unassigned_count: p.tasks.length - assignments.length };
  });

  return sendSuccess(res, result);
});

// ---- Attendance ----
exports.listAttendance = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role === 'artisan' && req.artisanProfile) {
    filter.artisanId = req.artisanProfile._id;
  } else if (req.effectiveClusterId) {
    filter.clusterId = req.effectiveClusterId;
  }
  if (req.query.date) filter.date = req.query.date;

  const records = await Attendance.find(filter)
    .populate('artisanId', 'fullName artisanCode skills')
    .sort({ date: -1, createdAt: -1 })
    .limit(200)
    .lean();

  return sendSuccess(res, records);
});

exports.markAttendance = asyncHandler(async (req, res) => {
  const { action = 'check_in', date, status = 'present', leaveReason = '', idempotencyKey } = req.body;
  const artisanId = req.artisanProfile?._id || req.body.artisanId;
  if (!artisanId) throw new ApiError(400, 'artisanId is required');

  const artisan = await Artisan.findById(artisanId).lean();
  if (!artisan) throw new ApiError(404, 'Artisan not found');

  if (req.user.role === 'artisan' && String(artisan.userId) !== String(req.user._id)) {
    throw new ApiError(403, 'Artisans can only mark their own attendance');
  }

  if (idempotencyKey) {
    const dup = await Attendance.findOne({ idempotencyKey }).lean();
    if (dup) return sendSuccess(res, dup, 'Duplicate attendance skipped (idempotent)');
  }

  const today = date || new Date().toISOString().slice(0, 10);
  let record = await Attendance.findOne({ artisanId, date: today });

  if (action === 'leave') {
    record = await Attendance.findOneAndUpdate(
      { artisanId, date: today },
      {
        clusterId: artisan.clusterId,
        artisanId,
        date: today,
        status: 'leave',
        leaveReason,
        idempotencyKey: idempotencyKey || undefined,
      },
      { new: true, upsert: true }
    );
    return sendSuccess(res, record, 'Leave request submitted');
  }

  if (action === 'check_out') {
    if (!record || !record.checkInTime) {
      throw new ApiError(400, 'Cannot check out before checking in');
    }
    const now = new Date();
    const hoursWorked = Math.max(0.5, Math.round(((now - record.checkInTime) / 3600000) * 10) / 10);
    const maxHrs = artisan.maxWorkingHoursPerDay || 8;
    const overtimeHours = Math.max(0, Math.round((hoursWorked - maxHrs) * 10) / 10);

    record.checkOutTime = now;
    record.hoursWorked = hoursWorked;
    record.overtimeHours = overtimeHours;
    await record.save();
    return sendSuccess(res, record, 'Checked out successfully');
  }

  // Default: check_in
  if (!record) {
    record = await Attendance.create({
      clusterId: artisan.clusterId,
      artisanId,
      date: today,
      status,
      checkInTime: new Date(),
      idempotencyKey: idempotencyKey || undefined,
    });
  } else if (!record.checkInTime) {
    record.checkInTime = new Date();
    record.status = status;
    await record.save();
  }

  await logAudit({ req, action: 'ATTENDANCE_MARKED', resourceType: 'Attendance', resourceId: record._id, clusterId: artisan.clusterId });
  return sendSuccess(res, record, 'Attendance recorded');
});
