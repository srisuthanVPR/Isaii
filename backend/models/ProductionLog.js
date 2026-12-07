const mongoose = require('mongoose');

const productionLogSchema = new mongoose.Schema(
  {
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductionTask', required: true, index: true },
    artisanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Artisan', required: true, index: true },
    unitsProduced: { type: Number, required: true, min: 0 },
    hoursWorked: { type: Number, default: 0, min: 0 },
    scrapGeneratedKg: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: '' },
    source: { type: String, enum: ['web', 'voice', 'offline_sync'], default: 'web' },
    idempotencyKey: { type: String, default: undefined },
    loggedAt: { type: Date, default: Date.now },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

productionLogSchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

module.exports = mongoose.model('ProductionLog', productionLogSchema);
