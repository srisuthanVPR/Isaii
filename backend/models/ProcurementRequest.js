const mongoose = require('mongoose');

const procurementRequestSchema = new mongoose.Schema(
  {
    requestNumber: { type: String, required: true, unique: true, trim: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    rawMaterialId: { type: mongoose.Schema.Types.ObjectId, ref: 'RawMaterial', required: true },
    materialName: { type: String, required: true },
    requestedQuantity: { type: Number, required: true, min: 1 },
    unit: { type: String, required: true, default: 'meters' },
    urgency: { type: String, enum: ['normal', 'high', 'critical'], default: 'normal' },
    status: {
      type: String,
      enum: ['open', 'quoted', 'approved', 'ordered', 'in_transit', 'delivered', 'cancelled'],
      default: 'open',
      index: true,
    },
    selectedSupplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    deliveryStatusNote: { type: String, default: '' },
    expectedDeliveryDate: { type: Date, default: null },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ProcurementRequest', procurementRequestSchema);
