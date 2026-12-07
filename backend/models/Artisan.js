const mongoose = require('mongoose');

const artisanSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    artisanCode: { type: String, required: true, unique: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    village: { type: String, default: '' },
    skills: [{ type: String, trim: true }],
    skillLevel: { type: String, enum: ['beginner', 'intermediate', 'master'], default: 'intermediate' },
    wageType: { type: String, enum: ['daily', 'hourly', 'piece_rate', 'hybrid'], default: 'piece_rate' },
    dailyWageRate: { type: Number, min: 0, default: 550 },
    hourlyWageRate: { type: Number, min: 0, default: 85 },
    pieceRatePerUnit: { type: Number, min: 0, default: 150 },
    overtimeHourlyRate: { type: Number, min: 0, default: 100 },
    dailyCapacityUnits: { type: Number, min: 1, default: 12 },
    maxWorkingHoursPerDay: { type: Number, min: 1, max: 12, default: 8 },
    preferredWorkingHours: { type: Number, min: 1, max: 12, default: 8 },
    voluntaryWeeklyIncomeGoal: { type: Number, min: 0, default: 2500 },
    trainingRecommendations: [{ type: String, trim: true }],
    availabilityStatus: {
      type: String,
      enum: ['available', 'busy', 'on_leave', 'inactive'],
      default: 'available',
      index: true,
    },
    qualityScore: { type: Number, min: 0, max: 100, default: 95 },
    totalCompletedUnits: { type: Number, min: 0, default: 0 },
    consentDisplayNameOnPassport: { type: Boolean, default: false },
    preferredLanguage: { type: String, enum: ['en', 'ta'], default: 'ta' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

artisanSchema.index({ clusterId: 1, availabilityStatus: 1 });

module.exports = mongoose.model('Artisan', artisanSchema);
