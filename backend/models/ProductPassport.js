const mongoose = require('mongoose');

const productPassportSchema = new mongoose.Schema(
  {
    passportId: { type: String, required: true, unique: true, trim: true, index: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    batchNumber: { type: String, required: true },
    quantityInBatch: { type: Number, default: 1, min: 1 },
    manufacturingVillage: { type: String, required: true },
    manufacturingDate: { type: Date, default: Date.now },
    materialsUsed: [{ type: String }],
    productionStages: [
      {
        stage: String,
        completedAt: Date,
        status: String,
      },
    ],
    qualityInspectionStatus: { type: String, enum: ['Passed', 'Conditional Pass', 'Pending'], default: 'Passed' },
    authenticityHash: { type: String, required: true },
    sustainabilityInfo: {
      certificationVerified: { type: Boolean, default: false },
      certificationBody: { type: String, default: '' },
      recycledContentPercent: { type: Number, default: 0 },
      carbonFootprintNote: { type: String, default: 'Crafted in regional rural cooperative cluster' },
    },
    consentedArtisanNames: [{ type: String }],
    qrCodeDataUrl: { type: String, default: '' },
    verificationUrl: { type: String, default: '' },
    scanCount: { type: Number, default: 0 },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ProductPassport', productPassportSchema);
