const mongoose = require('mongoose');

const supplierQuotationSchema = new mongoose.Schema(
  {
    procurementRequestId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProcurementRequest', required: true, index: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
    unitPrice: { type: Number, required: true, min: 0 },
    totalPrice: { type: Number, required: true, min: 0 },
    deliveryDays: { type: Number, required: true, min: 1 },
    notes: { type: String, default: '' },
    status: { type: String, enum: ['submitted', 'accepted', 'rejected'], default: 'submitted' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SupplierQuotation', supplierQuotationSchema);
