const mongoose = require('mongoose');

const recoveryExecutionSchema = new mongoose.Schema(
  {
    executionCode: { type: String, required: true, unique: true, trim: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    disruptionEventId: { type: mongoose.Schema.Types.ObjectId, ref: 'DisruptionEvent', required: true },
    recoveryPlanId: { type: mongoose.Schema.Types.ObjectId, ref: 'RecoveryPlan', required: true },
    idempotencyKey: { type: String, required: true, unique: true },
    executedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    revalidatedAtExecution: { type: Boolean, default: true },
    status: { type: String, enum: ['in_progress', 'completed', 'partial', 'failed'], default: 'completed' },
    createdCollaborationRequestId: { type: mongoose.Schema.Types.ObjectId, ref: 'CollaborationRequest', default: null },
    reassignedTaskIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ProductionTask' }],
    progressPercent: { type: Number, min: 0, max: 100, default: 100 },
    notes: { type: String, default: '' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('RecoveryExecution', recoveryExecutionSchema);
