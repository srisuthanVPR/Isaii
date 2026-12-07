const mongoose = require('mongoose');

const materialExchangeListingSchema = new mongoose.Schema(
  {
    listingCode: { type: String, required: true, unique: true, trim: true },
    sourceClusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    wasteMaterialId: { type: mongoose.Schema.Types.ObjectId, ref: 'WasteMaterial', required: true },
    materialType: { type: String, required: true, index: true },
    title: { type: String, required: true },
    dimensions: { type: String, default: 'Assorted cut pieces (15cm–60cm)' },
    qualityGrade: { type: String, enum: ['A', 'B', 'C'], default: 'A' },
    availableKg: { type: Number, required: true, min: 0 },
    reservedKg: { type: Number, default: 0, min: 0 },
    transferredKg: { type: Number, default: 0, min: 0 },
    askingPricePerKgInr: { type: Number, min: 0, default: 35 },
    suitableProducts: [{ type: String }],
    status: { type: String, enum: ['listed', 'partially_matched', 'transferred', 'closed'], default: 'listed', index: true },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('MaterialExchangeListing', materialExchangeListingSchema);
