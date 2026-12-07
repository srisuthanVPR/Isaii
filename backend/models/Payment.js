const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    paymentNumber: { type: String, required: true, unique: true, trim: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    recipientType: { type: String, enum: ['artisan', 'supplier', 'cluster'], required: true, index: true },
    artisanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Artisan', default: null, index: true },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },
    targetClusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', default: null },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    periodKey: { type: String, default: undefined },
    wageType: { type: String, enum: ['daily', 'hourly', 'piece_rate', 'hybrid'], default: 'piece_rate' },
    hoursWorked: { type: Number, default: 0, min: 0 },
    hourlyRate: { type: Number, default: 0, min: 0 },
    approvedUnits: { type: Number, default: 0, min: 0 },
    ratePerUnit: { type: Number, default: 0, min: 0 },
    baseWageAmount: { type: Number, default: 0, min: 0 },
    overtimeHours: { type: Number, default: 0, min: 0 },
    overtimeAmount: { type: Number, default: 0, min: 0 },
    deductions: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    calculationBreakdown: { type: String, default: '' },
    status: {
      type: String,
      enum: ['pending_approval', 'approved', 'paid', 'disputed', 'rejected'],
      default: 'pending_approval',
      index: true,
    },
    disputeReason: { type: String, default: '' },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    simulatedTransactionRef: { type: String, default: '' },
    auditHistory: [
      {
        action: String,
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        at: { type: Date, default: Date.now },
        note: String,
      },
    ],
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

paymentSchema.index(
  { periodKey: 1 },
  { unique: true, partialFilterExpression: { periodKey: { $type: 'string' } } }
);

module.exports = mongoose.model('Payment', paymentSchema);
