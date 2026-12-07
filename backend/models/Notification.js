const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', default: null, index: true },
    targetRole: { type: String, default: '' },
    type: {
      type: String,
      enum: ['order', 'inventory', 'production', 'quality', 'payment', 'collaboration', 'agent', 'system'],
      default: 'system',
    },
    severity: { type: String, enum: ['info', 'warning', 'error', 'success'], default: 'info' },
    title: { type: String, required: true },
    message: { type: String, required: true },
    link: { type: String, default: '' },
    isRead: { type: Boolean, default: false, index: true },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Notification', notificationSchema);
