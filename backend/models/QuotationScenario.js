const mongoose = require('mongoose');

const quotationOptionSchema = new mongoose.Schema(
  {
    optionLabel: { type: String, required: true }, // Option A, Option B, Option C
    deliveryDays: { type: Number, required: true },
    tier: { type: String, enum: ['express_premium', 'standard', 'economy_relaxed'], required: true },
    totalManufacturingCostInr: { type: Number, required: true },
    artisanWagesPreservedInr: { type: Number, required: true },
    transportationCostInr: { type: Number, required: true },
    collaborationRequired: { type: Boolean, default: false },
    recommendedSellingPricePerUnit: { type: Number, required: true },
    minimumViablePricePerUnit: { type: Number, required: true },
    totalQuoteAmountInr: { type: Number, required: true },
    expectedProfitInr: { type: Number, required: true },
    profitMarginPercent: { type: Number, required: true },
    notes: { type: String, default: '' },
  },
  { _id: false }
);

const quotationScenarioSchema = new mongoose.Schema(
  {
    quotationCode: { type: String, required: true, unique: true, trim: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    productName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    targetDeadlineDays: { type: Number, required: true, min: 1 },
    targetProfitMarginPercent: { type: Number, default: 20 },
    agreedArtisanWagePerUnit: { type: Number, required: true },
    feasibleInSingleCluster: { type: Boolean, default: true },
    options: [quotationOptionSchema],
    selectedOptionLabel: { type: String, default: 'Option B' },
    approvalStatus: {
      type: String,
      enum: ['draft', 'pending_approval', 'approved', 'sent_to_customer', 'customer_confirmed', 'rejected'],
      default: 'pending_approval',
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    customerConfirmed: { type: Boolean, default: false },
    customerConfirmedAt: { type: Date, default: null },
    customerConfirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    linkedOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('QuotationScenario', quotationScenarioSchema);
