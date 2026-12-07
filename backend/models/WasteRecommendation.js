const mongoose = require('mongoose');

const wasteRecommendationSchema = new mongoose.Schema(
  {
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    wasteMaterialId: { type: mongoose.Schema.Types.ObjectId, ref: 'WasteMaterial', required: true },
    recommendedProduct: { type: String, required: true },
    requiredMaterialType: { type: String, required: true },
    requiredSkills: [{ type: String }],
    producibleQuantity: { type: Number, required: true, min: 1 },
    estimatedManufacturingCost: { type: Number, required: true, min: 0 },
    estimatedSellingPrice: { type: Number, required: true, min: 0 },
    potentialProfit: { type: Number, required: true },
    wasteReductionKg: { type: Number, required: true, min: 0 },
    savingsClassification: { type: String, enum: ['estimated', 'verified'], default: 'estimated' },
    status: { type: String, enum: ['suggested', 'approved', 'in_production', 'realized'], default: 'suggested' },
    rationale: { type: String, default: '' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('WasteRecommendation', wasteRecommendationSchema);
