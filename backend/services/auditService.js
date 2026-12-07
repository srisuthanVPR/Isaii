const { AuditLog, Notification } = require('../models');
const { emitClusterEvent, emitEvent } = require('./socketService');

const logAudit = async ({ req, action, resourceType, resourceId = '', details = {}, clusterId = null }) => {
  try {
    await AuditLog.create({
      userId: req?.user?._id && req.user._id !== '000000000000000000000000' ? req.user._id : null,
      userEmail: req?.user?.email || '',
      userRole: req?.user?.role || '',
      clusterId: clusterId || req?.user?.clusterId || null,
      action,
      resourceType,
      resourceId: String(resourceId || ''),
      details,
      ipAddress: req?.ip || '',
    });
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('[AuditLog Error]', err.message);
    }
  }
};

const createNotification = async ({
  userId = null,
  clusterId = null,
  targetRole = '',
  type = 'system',
  severity = 'info',
  title,
  message,
  link = '',
}) => {
  const doc = await Notification.create({
    userId,
    clusterId,
    targetRole,
    type,
    severity,
    title,
    message,
    link,
  });

  if (userId) {
    emitEvent('notification:new', doc, `user:${userId}`);
  } else if (clusterId) {
    emitClusterEvent(clusterId, 'notification:new', doc);
  } else {
    emitEvent('notification:new', doc);
  }

  return doc;
};

module.exports = { logAudit, createNotification };
