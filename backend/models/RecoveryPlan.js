const mongoose = require('mongoose');

const recoveryActionSchema = new mongoose.Schema(
  {
    actionType: {
      type: String,
      enum: [
        'redistribute_artisans',
        'transfer_to_cluster',
        'reschedule_tasks',
        'alternative_supplier',
        'reallocate_materials',
        'prioritize_urgent_orders',
        'alternative_workflow',
        'revise_delivery_schedule',
      ],
      required: true,
    },
    targetClusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', default: null },
    targetClusterName: { type: String, default: '' },
    targetArtisanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Artisan', default: null },
    unitsCovered: { type: Number, default: 0 },
    additionalCostInr: { type: Number, default: 0 },
    transportCostInr: { type: Number, default: 0 },
    distanceKm: { type: Number, default: 0 },
    roadDistanceKm: { type: Number, default: 0 },
    description: { type: String, default: '' },
  },
  { _id: false }
);

const recoveryPlanSchema = new mongoose.Schema(
  {
    planCode: { type: String, required: true, unique: true, trim: true },
    disruptionEventId: { type: mongoose.Schema.Types.ObjectId, ref: 'DisruptionEvent', required: true, index: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    strategyType: {
      type: String,
      enum: ['fastest', 'lowest_cost', 'livelihood_friendly'],
      required: true,
    },
    rank: { type: Number, default: 1 },
    feasible: { type: Boolean, default: true },
    recoveredUnits: { type: Number, default: 0 },
    unrecoveredShortageUnits: { type: Number, default: 0 },
    expectedDelayDays: { type: Number, default: 0 },
    additionalCostInr: { type: Number, default: 0 },
    livelihoodImpactInr: { type: Number, default: 0 },
    fairnessScore: { type: Number, default: 0 },
    solverUsed: { type: String, default: 'ortools_cpsat' },
    explanation: { type: String, required: true },
    tradeOffSummary: { type: String, default: '' },
    infeasibilityReason: { type: String, default: '' },
    actions: [recoveryActionSchema],
    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'executed', 'outdated'],
      default: 'pending',
      index: true,
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    constraintSnapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('RecoveryPlan', recoveryPlanSchema);
