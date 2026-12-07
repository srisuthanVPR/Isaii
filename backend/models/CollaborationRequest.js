const mongoose = require('mongoose');

const collaborationRequestSchema = new mongoose.Schema(
  {
    requestNumber: { type: String, required: true, unique: true, trim: true },
    leadClusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    productName: { type: String, required: true },
    totalOrderQuantity: { type: Number, required: true, min: 1 },
    leadClusterCapacity: { type: Number, required: true, min: 0 },
    overflowQuantity: { type: Number, required: true, min: 1 },
    deliveryDeadline: { type: Date, required: true },
    status: {
      type: String,
      enum: ['draft', 'pending_approval', 'approved', 'in_progress', 'completed', 'rejected'],
      default: 'pending_approval',
      index: true,
    },
    aiExplanation: { type: String, default: '' },
    optimizationSolver: { type: String, default: 'ortools_haversine' },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CollaborationRequest', collaborationRequestSchema);
