const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User, Artisan, Customer, Supplier } = require('../models');
const { ApiError } = require('./errorHandler');

const authenticate = async (req, res, next) => {
  try {
    // Allow internal AI microservice authenticated calls when X-AI-Service-Key matches
    const serviceKey = req.headers['x-ai-service-key'];
    if (serviceKey && serviceKey === env.aiServiceApiKey) {
      req.user = {
        _id: '000000000000000000000000',
        name: 'GramaForge AI Microservice',
        email: 'ai-service@gramaforge.internal',
        role: 'super_admin',
        clusterId: req.headers['x-cluster-id'] || null,
        isAiService: true,
      };
      return next();
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(new ApiError(401, 'Authentication token missing'));
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, env.jwtSecret);

    const user = await User.findById(decoded.userId).lean();
    if (!user || !user.isActive) {
      return next(new ApiError(401, 'User account not found or inactive'));
    }

    req.user = user;

    // Attach role profile IDs for strict ownership enforcement
    if (user.role === 'artisan') {
      const artisan = await Artisan.findOne({ userId: user._id }).select('_id clusterId').lean();
      req.artisanProfile = artisan || null;
    } else if (user.role === 'customer') {
      const customer = await Customer.findOne({ userId: user._id }).select('_id').lean();
      req.customerProfile = customer || null;
    } else if (user.role === 'supplier') {
      const supplier = await Supplier.findOne({ userId: user._id }).select('_id').lean();
      req.supplierProfile = supplier || null;
    }

    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new ApiError(401, 'Session token expired'));
    }
    if (err.name === 'JsonWebTokenError') {
      return next(new ApiError(401, 'Invalid authentication token'));
    }
    return next(err);
  }
};

const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(new ApiError(403, `Access denied for role: ${req.user.role}`));
  }
  next();
};

/**
 * Enforces cluster-level tenant isolation for cluster-scoped roles.
 * Super admins can inspect any cluster or pass ?clusterId=...
 * Cluster admins and artisans are locked to req.user.clusterId.
 */
const enforceClusterScope = (req, res, next) => {
  if (!req.user) return next(new ApiError(401, 'Authentication required'));

  if (req.user.role === 'super_admin') {
    req.effectiveClusterId = req.query.clusterId || req.body.clusterId || req.user.clusterId || null;
    return next();
  }

  if (['cluster_admin', 'artisan'].includes(req.user.role)) {
    if (!req.user.clusterId) {
      return next(new ApiError(403, 'User is not assigned to any cluster'));
    }
    const requestedClusterId = req.query.clusterId || req.body?.clusterId || req.params?.clusterId;
    if (requestedClusterId && String(requestedClusterId) !== String(req.user.clusterId)) {
      return next(new ApiError(403, 'Cross-cluster data access is prohibited'));
    }
    req.effectiveClusterId = req.user.clusterId;
    return next();
  }

  req.effectiveClusterId = req.query.clusterId || req.body?.clusterId || null;
  next();
};

module.exports = { authenticate, authorize, enforceClusterScope };
