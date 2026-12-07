const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User, Artisan, Customer, Supplier, Cluster } = require('../models');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { logAudit } = require('../services/auditService');

const signToken = (user) =>
  jwt.sign({ userId: user._id, role: user.role, clusterId: user.clusterId }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });

const sanitizeUser = (userDoc) => {
  const obj = userDoc.toObject ? userDoc.toObject() : { ...userDoc };
  delete obj.password;
  return obj;
};

exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, phone, role = 'customer', clusterId, preferredLanguage = 'en', village, skills } =
    req.body;

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  // Prevent self-registration as super_admin
  const safeRole = ['cluster_admin', 'artisan', 'customer', 'supplier'].includes(role) ? role : 'customer';

  let resolvedClusterId = clusterId || null;
  if (['cluster_admin', 'artisan'].includes(safeRole) && !resolvedClusterId) {
    const firstApproved = await Cluster.findOne({ approvalStatus: 'approved' }).select('_id').lean();
    if (!firstApproved) {
      throw new ApiError(400, 'No approved manufacturing cluster available for registration');
    }
    resolvedClusterId = firstApproved._id;
  }

  const user = await User.create({
    name,
    email,
    password,
    phone,
    role: safeRole,
    clusterId: resolvedClusterId,
    preferredLanguage,
  });

  if (safeRole === 'artisan') {
    await Artisan.create({
      userId: user._id,
      clusterId: resolvedClusterId,
      artisanCode: `ART-${Date.now().toString().slice(-6)}`,
      fullName: name,
      village: village || '',
      skills: Array.isArray(skills) && skills.length ? skills : ['Handloom Weaving'],
      preferredLanguage,
    });
  } else if (safeRole === 'customer') {
    await Customer.create({
      userId: user._id,
      clusterId: resolvedClusterId,
      customerCode: `CUST-${Date.now().toString().slice(-6)}`,
      name,
      email,
      phone: phone || '',
    });
  } else if (safeRole === 'supplier') {
    await Supplier.create({
      userId: user._id,
      clusterId: resolvedClusterId,
      supplierCode: `SUP-${Date.now().toString().slice(-6)}`,
      name,
      contactPerson: name,
      email,
      phone: phone || '',
    });
  }

  const token = signToken(user);
  await logAudit({ req, action: 'USER_REGISTERED', resourceType: 'User', resourceId: user._id, clusterId: resolvedClusterId });

  return sendSuccess(res, { token, user: sanitizeUser(user) }, 'Registration successful', 201);
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(401, 'Invalid email or password');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Account is deactivated. Contact your cluster administrator.');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signToken(user);
  req.user = user;
  await logAudit({ req, action: 'USER_LOGIN', resourceType: 'User', resourceId: user._id, clusterId: user.clusterId });

  return sendSuccess(res, { token, user: sanitizeUser(user) }, 'Login successful');
});

exports.getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate('clusterId', 'name code village district').lean();
  if (!user) throw new ApiError(404, 'User not found');

  let profile = null;
  if (user.role === 'artisan') profile = await Artisan.findOne({ userId: user._id }).lean();
  if (user.role === 'customer') profile = await Customer.findOne({ userId: user._id }).lean();
  if (user.role === 'supplier') profile = await Supplier.findOne({ userId: user._id }).lean();

  return sendSuccess(res, { user, profile });
});

exports.updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, preferredLanguage, consentPublicName } = req.body;
  const updated = await User.findByIdAndUpdate(
    req.user._id,
    {
      ...(name !== undefined ? { name } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(preferredLanguage !== undefined ? { preferredLanguage } : {}),
      ...(consentPublicName !== undefined ? { consentPublicName } : {}),
    },
    { new: true }
  ).lean();

  if (req.user.role === 'artisan' && consentPublicName !== undefined) {
    await Artisan.updateOne({ userId: req.user._id }, { consentDisplayNameOnPassport: consentPublicName });
  }

  return sendSuccess(res, updated, 'Profile updated');
});
