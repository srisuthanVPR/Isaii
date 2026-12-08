const { User, Cluster } = require('../models');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { getPagination, sendSuccess } = require('../utils/response');
const { logAudit, createNotification } = require('../services/auditService');

// ---- Users ----
exports.listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.user.role !== 'super_admin') {
    filter.clusterId = req.user.clusterId;
  } else if (req.query.clusterId) {
    filter.clusterId = req.query.clusterId;
  }
  if (req.query.role) filter.role = req.query.role;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 120) : '';
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = new RegExp(escaped, 'i');
    filter.$or = [{ name: matches }, { email: matches }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).populate('clusterId', 'name village code').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);

  return sendSuccess(res, users, 'Users fetched', 200, { page, limit, total });
});

exports.updateUserStatus = asyncHandler(async (req, res) => {
  const { isActive, role, clusterId } = req.body;
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');

  if (req.user.role !== 'super_admin' && String(user.clusterId) !== String(req.user.clusterId)) {
    throw new ApiError(403, 'Cross-cluster user modification forbidden');
  }

  if (typeof isActive === 'boolean') user.isActive = isActive;
  if (role && req.user.role === 'super_admin') user.role = role;
  if (clusterId && req.user.role === 'super_admin') user.clusterId = clusterId;
  await user.save();

  await logAudit({ req, action: 'USER_UPDATED', resourceType: 'User', resourceId: user._id });
  return sendSuccess(res, user, 'User updated');
});

// ---- Clusters ----
exports.listClusters = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.approvalStatus = req.query.status;
  if (req.query.publicOnly === 'true') filter.approvalStatus = 'approved';

  const clusters = await Cluster.find(filter).sort({ name: 1 }).lean();
  return sendSuccess(res, clusters);
});

exports.getCluster = asyncHandler(async (req, res) => {
  const cluster = await Cluster.findById(req.params.id).lean();
  if (!cluster) throw new ApiError(404, 'Cluster not found');
  return sendSuccess(res, cluster);
});

exports.createCluster = asyncHandler(async (req, res) => {
  const {
    code,
    name,
    village,
    district,
    state,
    location,
    specialties,
    dailyCapacityUnits,
    monthlyCapacityUnits,
    avgManufacturingCostPerUnit,
    contactPhone,
    contactEmail,
  } = req.body;

  const cluster = await Cluster.create({
    code: code || `CL-${Date.now().toString().slice(-4)}`,
    name,
    village,
    district,
    state: state || 'Tamil Nadu',
    location: location || { lat: 11.1271, lng: 78.6569 },
    specialties: specialties || ['Handloom Weaving'],
    dailyCapacityUnits: dailyCapacityUnits || 100,
    monthlyCapacityUnits: monthlyCapacityUnits || 2500,
    avgManufacturingCostPerUnit: avgManufacturingCostPerUnit || 180,
    contactPhone,
    contactEmail,
    approvalStatus: req.user?.role === 'super_admin' ? 'approved' : 'pending',
  });

  await logAudit({ req, action: 'CLUSTER_CREATED', resourceType: 'Cluster', resourceId: cluster._id });
  return sendSuccess(res, cluster, 'Cluster registered', 201);
});

exports.approveCluster = asyncHandler(async (req, res) => {
  const { approvalStatus } = req.body;
  if (!['approved', 'rejected', 'suspended'].includes(approvalStatus)) {
    throw new ApiError(400, 'Invalid approvalStatus');
  }

  const cluster = await Cluster.findByIdAndUpdate(req.params.id, { approvalStatus }, { new: true });
  if (!cluster) throw new ApiError(404, 'Cluster not found');

  await createNotification({
    clusterId: cluster._id,
    targetRole: 'cluster_admin',
    type: 'system',
    severity: approvalStatus === 'approved' ? 'success' : 'warning',
    title: `Cluster ${approvalStatus}`,
    message: `Cluster ${cluster.name} status updated to ${approvalStatus}.`,
  });

  await logAudit({ req, action: 'CLUSTER_APPROVAL_UPDATED', resourceType: 'Cluster', resourceId: cluster._id, details: { approvalStatus } });
  return sendSuccess(res, cluster, `Cluster ${approvalStatus}`);
});

exports.updateClusterConfig = asyncHandler(async (req, res) => {
  const cluster = await Cluster.findById(req.params.id);
  if (!cluster) throw new ApiError(404, 'Cluster not found');
  if (req.user.role === 'cluster_admin' && String(cluster._id) !== String(req.user.clusterId)) {
    throw new ApiError(403, 'Cannot configure another cluster');
  }

  const editable = [
    'name',
    'village',
    'district',
    'state',
    'specialties',
    'dailyCapacityUnits',
    'monthlyCapacityUnits',
    'avgManufacturingCostPerUnit',
    'contactPhone',
    'contactEmail',
    'availableMachines',
  ];
  for (const k of editable) {
    if (req.body[k] !== undefined) cluster[k] = req.body[k];
  }

  if (req.body.onboardingConfig && typeof req.body.onboardingConfig === 'object') {
    cluster.onboardingConfig = { ...(cluster.onboardingConfig?.toObject?.() || cluster.onboardingConfig || {}), ...req.body.onboardingConfig };
  }
  if (req.body.onboardingChecklist && typeof req.body.onboardingChecklist === 'object') {
    cluster.onboardingChecklist = { ...(cluster.onboardingChecklist?.toObject?.() || cluster.onboardingChecklist || {}), ...req.body.onboardingChecklist };
  } else if (req.body.onboardingConfig) {
    cluster.onboardingChecklist = {
      ...(cluster.onboardingChecklist?.toObject?.() || cluster.onboardingChecklist || {}),
      profileCompleted: true,
      wageRulesConfigured: Boolean(cluster.onboardingConfig?.wageCalculationMethod),
      materialsConfigured: Boolean(cluster.onboardingConfig?.defaultMaterialUnit),
      qualityStandardSet: Boolean(cluster.onboardingConfig?.qualityStandard),
    };
  }

  await cluster.save();
  await logAudit({ req, action: 'CLUSTER_CONFIG_UPDATED', resourceType: 'Cluster', resourceId: cluster._id, clusterId: cluster._id });
  return sendSuccess(res, cluster, 'Cluster configuration updated');
});
