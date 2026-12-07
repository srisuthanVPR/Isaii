const mongoose = require('mongoose');

const rawMaterialSchema = new mongoose.Schema(
  {
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    materialCode: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['Yarn & Fiber', 'Fabric', 'Dyes & Chemicals', 'Trims & Accessories', 'Packaging', 'Natural Fiber'],
      default: 'Fabric',
      index: true,
    },
    unit: { type: String, required: true, default: 'meters' },
    stockQuantity: { type: Number, required: true, min: 0, default: 0 },
    reservedQuantity: { type: Number, required: true, min: 0, default: 0 },
    minimumThreshold: { type: Number, required: true, min: 0, default: 50 },
    unitPrice: { type: Number, required: true, min: 0 },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },
    leadTimeDays: { type: Number, min: 1, default: 3 },
    batchNumber: { type: String, default: '' },
    expiryDate: { type: Date, default: null },
    storageLocation: { type: String, default: 'Cluster Raw Material Store' },
    damagedQuantity: { type: Number, min: 0, default: 0 },
    lastRestockedAt: { type: Date, default: null },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

rawMaterialSchema.virtual('availableQuantity').get(function getAvailable() {
  return Math.max(0, this.stockQuantity - this.reservedQuantity);
});

rawMaterialSchema.set('toJSON', { virtuals: true });
rawMaterialSchema.set('toObject', { virtuals: true });
rawMaterialSchema.index({ clusterId: 1, category: 1 });

module.exports = mongoose.model('RawMaterial', rawMaterialSchema);
