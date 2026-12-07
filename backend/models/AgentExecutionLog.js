const mongoose = require('mongoose');

const agentExecutionLogSchema = new mongoose.Schema(
  {
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', default: null, index: true },
    agentKey: { type: String, required: true, index: true },
    agentName: { type: String, required: true },
    triggerEvent: { type: String, required: true },
    status: { type: String, enum: ['success', 'partial', 'error'], default: 'success' },
    summary: { type: String, required: true },
    confidence: { type: Number, min: 0, max: 1, default: null },
    uncertaintyNote: { type: String, default: '' },
    executionMs: { type: Number, default: 0 },
    operatingMode: { type: String, default: 'rule_based_hybrid' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AgentExecutionLog', agentExecutionLogSchema);
