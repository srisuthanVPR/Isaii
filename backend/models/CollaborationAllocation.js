const mongoose = require('mongoose');

const collaborationAllocationSchema = new mongoose.Schema(
  {
    collaborationRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CollaborationRequest',
      required: true,
      index: true,
    },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
    leadClusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true },
    partnerClusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    allocatedQuantity: { type: Number, required: true, min: 1 },
    completedQuantity: { type: Number, default: 0, min: 0 },
    distanceKm: { type: Number, default: 0, min: 0 },
    estimatedCostPerUnit: { type: Number, required: true, min: 0 },
    totalPayoutAmount: { type: Number, required: true, min: 0 },
    matchScore: { type: Number, min: 0, max: 100, default: 85 },
    explanation: { type: String, default: '' },
    status: {
      type: String,
      enum: ['proposed', 'accepted', 'in_production', 'completed', 'settled', 'declined'],
      default: 'proposed',
    },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CollaborationAllocation', collaborationAllocationSchema);
