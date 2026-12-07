const mongoose = require('mongoose');

const aiRecommendationSchema = new mongoose.Schema(
  {
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', default: null, index: true },
    agentKey: { type: String, required: true, index: true },
    category: {
      type: String,
      enum: ['order', 'inventory', 'production', 'quality', 'finance', 'waste', 'collaboration', 'artisan'],
      required: true,
    },
    title: { type: String, required: true },
    description: { type: String, required: true },
    priority: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
    confidence: { type: Number, min: 0, max: 1, default: null },
    uncertaintyNote: { type: String, default: '' },
    status: { type: String, enum: ['active', 'accepted', 'dismissed', 'executed'], default: 'active', index: true },
    actionPayload: { type: mongoose.Schema.Types.Mixed, default: {} },
    requiresApproval: { type: Boolean, default: false },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AiRecommendation', aiRecommendationSchema);
