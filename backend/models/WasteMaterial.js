const mongoose = require('mongoose');

const wasteMaterialSchema = new mongoose.Schema(
  {
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    wasteCode: { type: String, required: true, unique: true, trim: true },
    materialType: {
      type: String,
      enum: ['cotton_scraps', 'silk_scraps', 'small_fabric_pieces', 'coconut_coir', 'wood_scraps', 'yarn_ends'],
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    dimensions: { type: String, default: 'Assorted offcuts (15cm–60cm)' },
    colour: { type: String, default: 'Natural / Dyed' },
    storageLocation: { type: String, default: 'Cluster Scrap Bin A' },
    lifecycleStage: {
      type: String,
      enum: ['purchased', 'reserved', 'issued', 'consumed', 'reusable_leftover', 'reused_or_transferred', 'disposed'],
      default: 'reusable_leftover',
    },
    quantityKg: { type: Number, required: true, min: 0 },
    reusableKg: { type: Number, required: true, min: 0 },
    utilizedKg: { type: Number, default: 0, min: 0 },
    sourceOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
    qualityGrade: { type: String, enum: ['A', 'B', 'C'], default: 'A' },
    status: { type: String, enum: ['available', 'allocated', 'utilized', 'disposed'], default: 'available' },
    verifiedSavingsInr: { type: Number, default: 0, min: 0 },
    estimatedPotentialSavingsInr: { type: Number, default: 0, min: 0 },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('WasteMaterial', wasteMaterialSchema);
