const mongoose = require('mongoose');

const materialReservationSchema = new mongoose.Schema(
  {
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    rawMaterialId: { type: mongoose.Schema.Types.ObjectId, ref: 'RawMaterial', required: true, index: true },
    reservedQuantity: { type: Number, required: true, min: 0 },
    consumedQuantity: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['reserved', 'partially_consumed', 'consumed', 'released'], default: 'reserved' },
    reservedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

materialReservationSchema.index({ orderId: 1, rawMaterialId: 1 }, { unique: true });

module.exports = mongoose.model('MaterialReservation', materialReservationSchema);
