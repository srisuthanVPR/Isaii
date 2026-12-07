const mongoose = require('mongoose');

const productionTaskSchema = new mongoose.Schema(
  {
    taskCode: { type: String, required: true, unique: true, trim: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    artisanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Artisan', default: null, index: true },
    title: { type: String, required: true, trim: true },
    manufacturingStage: { type: String, default: 'Weaving & Assembly' },
    stageSequence: { type: Number, default: 1, min: 1 },
    dependsOnTaskId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductionTask', default: null },
    machineName: { type: String, default: '' },
    requiredSkill: { type: String, default: 'Handloom Weaving' },
    targetQuantity: { type: Number, required: true, min: 1 },
    completedQuantity: { type: Number, default: 0, min: 0 },
    approvedQuantity: { type: Number, default: 0, min: 0 },
    rejectedQuantity: { type: Number, default: 0, min: 0 },
    dailyTarget: { type: Number, default: 10, min: 1 },
    estimatedHours: { type: Number, default: 8, min: 0.5 },
    priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
    status: {
      type: String,
      enum: ['queued', 'assigned', 'in_progress', 'quality_check', 'rework', 'completed'],
      default: 'queued',
      index: true,
    },
    startDate: { type: Date, default: Date.now },
    deadline: { type: Date, required: true },
    isRework: { type: Boolean, default: false },
    parentTaskId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductionTask', default: null },
    difficultyReported: { type: String, default: '' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

productionTaskSchema.index({ clusterId: 1, status: 1, deadline: 1 });

module.exports = mongoose.model('ProductionTask', productionTaskSchema);
