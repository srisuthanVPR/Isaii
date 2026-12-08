const mongoose = require('mongoose');

const defectBoxSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      enum: [
        'Holes',
        'Stains',
        'Improper stitching',
        'Fabric damage',
        'Pattern irregularities',
        'Visible colour mismatch',
      ],
      required: true,
    },
    confidence: { type: Number, min: 0, max: 1, required: true },
    bbox: {
      x: Number,
      y: Number,
      w: Number,
      h: Number,
    },
  },
  { _id: false }
);

const qualityReportSchema = new mongoose.Schema(
  {
    reportNumber: { type: String, required: true, unique: true, trim: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductionTask', required: true, index: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
    artisanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Artisan', required: true },
    productionBatch: { type: String, default: '' },
    materialBatch: { type: String, default: '' },
    manufacturingStage: { type: String, default: 'Finishing' },
    machineName: { type: String, default: '' },
    imageUrl: { type: String, required: true },
    inspectionImage: { bytes: { type: Buffer, select: false }, contentType: String },
    repairImage: { bytes: { type: Buffer, select: false }, contentType: String },
    postRepairImageUrl: { type: String, default: '' },
    ssimScore: { type: Number, default: null },
    ssimComparisonNote: { type: String, default: '' },
    reworkCostInr: { type: Number, default: 0, min: 0 },
    batchSize: { type: Number, default: 1, min: 1 },
    approvedUnits: { type: Number, default: 0, min: 0 },
    rejectedUnits: { type: Number, default: 0, min: 0 },
    qualityScore: { type: Number, min: 0, max: 100, required: true },
    aiStatus: { type: String, enum: ['Pass', 'Review Required', 'Fail'], required: true },
    operatingMode: { type: String, default: 'demonstration_opencv_heuristic' },
    defects: [defectBoxSchema],
    recommendedAction: { type: String, default: '' },
    humanDecision: {
      type: String,
      enum: ['pending', 'approved', 'rework_required', 'rejected'],
      default: 'pending',
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewNotes: { type: String, default: '' },
    reworkTaskId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductionTask', default: null },
    idempotencyKey: { type: String, default: undefined },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

qualityReportSchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

module.exports = mongoose.model('QualityReport', qualityReportSchema);
