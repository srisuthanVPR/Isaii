const mongoose = require('mongoose');

const bomItemSchema = new mongoose.Schema(
  {
    rawMaterialId: { type: mongoose.Schema.Types.ObjectId, ref: 'RawMaterial' },
    materialName: { type: String, required: true },
    quantityPerUnit: { type: Number, required: true, min: 0 },
    unit: { type: String, required: true, default: 'meters' },
    wastagePercent: { type: Number, default: 4, min: 0, max: 50 },
    conversionFactor: { type: Number, default: 1, min: 0.001 },
  },
  { _id: false }
);

const stageSchema = new mongoose.Schema(
  {
    stageName: { type: String, required: true }, // Cutting, Stitching, Finishing, Packaging
    sequenceOrder: { type: Number, required: true, min: 1 },
    durationMinutes: { type: Number, required: true, min: 1, default: 15 },
    requiredSkill: { type: String, required: true },
    machineType: { type: String, default: 'Manual / Loom' },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    nameTa: { type: String, trim: true, default: '' },
    category: { type: String, required: true, trim: true, index: true },
    description: { type: String, default: '' },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    requiredSkills: [{ type: String, trim: true }],
    unitPrice: { type: Number, required: true, min: 0 },
    estimatedCostPerUnit: { type: Number, required: true, min: 0 },
    laborRatePerUnit: { type: Number, required: true, min: 0, default: 150 },
    standardHoursPerUnit: { type: Number, min: 0.1, default: 1.2 },
    billOfMaterials: [bomItemSchema],
    manufacturingStages: [stageSchema],
    certificationVerified: { type: Boolean, default: false },
    certificationBody: { type: String, default: '' },
    sustainabilityTags: [{ type: String }],
    imageUrl: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Product', productSchema);
