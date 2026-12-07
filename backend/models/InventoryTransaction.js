const mongoose = require('mongoose');

const inventoryTransactionSchema = new mongoose.Schema(
  {
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    rawMaterialId: { type: mongoose.Schema.Types.ObjectId, ref: 'RawMaterial', required: true, index: true },
    type: { type: String, enum: ['stock_in', 'stock_out', 'damaged', 'adjustment', 'release'], required: true },
    quantity: { type: Number, required: true, min: 0.01 },
    previousStock: { type: Number, required: true, min: 0 },
    newStock: { type: Number, required: true, min: 0 },
    batchNumber: { type: String, default: '' },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
    referenceKey: { type: String, default: undefined },
    reason: { type: String, default: '' },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

inventoryTransactionSchema.index(
  { referenceKey: 1 },
  { unique: true, partialFilterExpression: { referenceKey: { $type: 'string' } } }
);

module.exports = mongoose.model('InventoryTransaction', inventoryTransactionSchema);
