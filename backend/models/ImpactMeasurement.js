const mongoose = require('mongoose');

const impactMeasurementSchema = new mongoose.Schema(
  {
    measurementCode: { type: String, required: true, unique: true, trim: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', default: null, index: true },
    periodLabel: { type: String, required: true },
    artisansReceivingWork: { type: Number, default: 0 },
    totalActualArtisanEarningsInr: { type: Number, default: 0 },
    estimatedAdditionalIncomeInr: { type: Number, default: 0 },
    ordersFulfilled: { type: Number, default: 0 },
    onTimeDeliveryRatePercent: { type: Number, default: 0 },
    capacityUtilizationPercent: { type: Number, default: 0 },
    interVillageCollaborations: { type: Number, default: 0 },
    materialWasteReusedKg: { type: Number, default: 0 },
    disruptionsResolved: { type: Number, default: 0 },
    estimatedLossesAvoidedInr: { type: Number, default: 0 },
    verifiedFinancialSavingsInr: { type: Number, default: 0 },
    dataOrigin: { type: String, enum: ['mongodb_live', 'hybrid_simulation'], default: 'mongodb_live' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ImpactMeasurement', impactMeasurementSchema);
