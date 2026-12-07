const mongoose = require('mongoose');

const clusterSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    village: { type: String, required: true, trim: true },
    district: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true, default: 'Tamil Nadu' },
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    specialties: [{ type: String, trim: true }],
    dailyCapacityUnits: { type: Number, required: true, min: 1, default: 100 },
    monthlyCapacityUnits: { type: Number, required: true, min: 1, default: 2500 },
    currentLoadUnits: { type: Number, min: 0, default: 0 },
    availableMachines: [
      {
        name: { type: String, trim: true },
        totalCount: { type: Number, default: 5 },
        operationalCount: { type: Number, default: 5 },
        supportedSkills: [{ type: String }],
      },
    ],
    reliabilityScore: { type: Number, min: 0, max: 100, default: 94 },
    avgManufacturingCostPerUnit: { type: Number, required: true, min: 0, default: 180 },
    qualityRating: { type: Number, min: 0, max: 5, default: 4.5 },
    activeArtisansCount: { type: Number, default: 0 },
    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'suspended'],
      default: 'pending',
      index: true,
    },
    adminUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    contactPhone: { type: String, default: '' },
    contactEmail: { type: String, default: '' },
    sustainabilityScore: { type: Number, min: 0, max: 100, default: 80 },
    onboardingConfig: {
      wageCalculationMethod: { type: String, enum: ['piece_rate', 'daily', 'hourly'], default: 'piece_rate' },
      workingDaysPerWeek: { type: Number, min: 1, max: 7, default: 6 },
      defaultMaterialUnit: { type: String, default: 'meters' },
      qualityStandard: { type: String, default: 'Cooperative Grade-A Inspection' },
    },
    onboardingChecklist: {
      profileCompleted: { type: Boolean, default: true },
      wageRulesConfigured: { type: Boolean, default: false },
      materialsConfigured: { type: Boolean, default: false },
      qualityStandardSet: { type: Boolean, default: false },
    },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

clusterSchema.index({ district: 1, approvalStatus: 1 });

module.exports = mongoose.model('Cluster', clusterSchema);
