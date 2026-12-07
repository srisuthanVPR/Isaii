const mongoose = require('mongoose');

const materialExchangeRequestSchema = new mongoose.Schema(
  {
    requestCode: { type: String, required: true, unique: true, trim: true },
    listingId: { type: mongoose.Schema.Types.ObjectId, ref: 'MaterialExchangeListing', required: true, index: true },
    sourceClusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true },
    receivingClusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    requestedKg: { type: Number, required: true, min: 0.5 },
    targetProduct: { type: String, required: true },
    distanceKm: { type: Number, default: 0 },
    estimatedTransportCostInr: { type: Number, default: 0 },
    estimatedMaterialCostInr: { type: Number, default: 0 },
    estimatedAdditionalRevenueInr: { type: Number, default: 0 },
    revenueClassification: { type: String, enum: ['estimated', 'verified'], default: 'estimated' },
    matchScore: { type: Number, default: 85 },
    explanation: { type: String, default: '' },
    status: { type: String, enum: ['pending_approval', 'approved', 'in_transit', 'completed', 'rejected'], default: 'pending_approval', index: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('MaterialExchangeRequest', materialExchangeRequestSchema);
