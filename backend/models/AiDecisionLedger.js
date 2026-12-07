const mongoose = require('mongoose');

const aiDecisionLedgerSchema = new mongoose.Schema(
  {
    decisionId: { type: String, required: true, unique: true, trim: true, index: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', default: null, index: true },
    triggerEvent: { type: String, required: true },
    agentName: { type: String, required: true },
    whatHappened: { type: String, required: true },
    whyIdentified: { type: String, required: true },
    inputRecordRefs: [{ type: String }],
    candidatePlans: [{ type: mongoose.Schema.Types.Mixed }],
    optimizationObjective: { type: String, default: '' },
    constraints: [{ type: String }],
    selectedRecommendation: { type: String, required: true },
    explanation: { type: String, required: true },
    expectedCostInr: { type: Number, default: 0 },
    expectedProductionImpact: { type: String, default: '' },
    expectedArtisanIncomeImpact: { type: String, default: '' },
    assumptions: [{ type: String }],
    remainingRisks: [{ type: String }],
    requiresHumanApproval: { type: Boolean, default: true },
    approvalStatus: {
      type: String,
      enum: ['not_required', 'pending', 'approved', 'rejected', 'executed'],
      default: 'pending',
      index: true,
    },
    approverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    executionResult: { type: String, default: '' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AiDecisionLedger', aiDecisionLedgerSchema);
