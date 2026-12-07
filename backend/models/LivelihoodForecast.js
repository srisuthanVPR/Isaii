const mongoose = require('mongoose');

const livelihoodForecastSchema = new mongoose.Schema(
  {
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    artisanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Artisan', required: true, index: true },
    periodType: { type: String, enum: ['weekly', 'monthly'], default: 'weekly' },
    projectedEarningsInr: { type: Number, required: true, min: 0 },
    historicalAvgEarningsInr: { type: Number, default: 0 },
    voluntaryIncomeGoalInr: { type: Number, default: 2500 },
    incomeGapInr: { type: Number, default: 0 },
    shortageAlert: { type: Boolean, default: false },
    currentWorkloadPercent: { type: Number, min: 0, max: 200, default: 0 },
    underutilizedSkills: [{ type: String }],
    recommendedTaskIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ProductionTask' }],
    recommendedTraining: [{ type: String }],
    explanation: { type: String, default: '' },
    disclaimer: {
      type: String,
      default: 'Projected earnings are estimates based on current assigned tasks and historical rates, not guaranteed income.',
    },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('LivelihoodForecast', livelihoodForecastSchema);
