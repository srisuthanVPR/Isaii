const mongoose = require('mongoose');

const supplierSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', default: null, index: true },
    supplierCode: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    contactPerson: { type: String, default: '' },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, default: '' },
    location: { type: String, default: '' },
    materialCategories: [{ type: String, trim: true }],
    catalogue: [
      {
        materialName: { type: String, required: true },
        category: { type: String, default: 'Yarn & Fiber' },
        unit: { type: String, default: 'kg' },
        unitPrice: { type: Number, min: 0, required: true },
        leadTimeDays: { type: Number, min: 1, default: 3 },
        availableStock: { type: Number, min: 0, default: 500 },
      },
    ],
    rating: { type: Number, min: 0, max: 5, default: 4.6 },
    isVerified: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Supplier', supplierSchema);
