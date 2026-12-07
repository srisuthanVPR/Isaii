const mongoose = require('mongoose');

const digitalTwinSimulationSchema = new mongoose.Schema(
  {
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    simulationName: { type: String, required: true, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    parameters: {
      artisanCount: { type: Number, required: true, min: 1 },
      demandUnits: { type: Number, required: true, min: 1 },
      availableMaterialUnits: { type: Number, required: true, min: 0 },
      dailyCapacityPerArtisan: { type: Number, required: true, min: 1 },
      machineAvailabilityPercent: { type: Number, default: 95 },
      artisanAbsenceRatePercent: { type: Number, default: 5 },
      delayProbabilityPercent: { type: Number, default: 5 },
      materialShortageUnits: { type: Number, default: 0 },
      defectRatePercent: { type: Number, default: 3 },
      deliveryDeadlineDays: { type: Number, required: true, min: 1 },
    },
    baselinePlan: {
      estimatedDays: Number,
      expectedOutput: Number,
      deadlineRisk: String,
      estimatedProfit: Number,
    },
    simulatedResult: {
      estimatedCompletionDate: Date,
      estimatedDays: Number,
      expectedOutput: Number,
      bottlenecks: [String],
      materialRequirements: Number,
      estimatedExpenses: Number,
      deadlineRisk: { type: String, enum: ['Low', 'Medium', 'High', 'Critical'], default: 'Low' },
      expectedProfit: Number,
      recommendedActions: [String],
      dailyProgressSeries: [
        {
          day: Number,
          baselineCumulative: Number,
          simulatedCumulative: Number,
        },
      ],
    },
    engineMode: { type: String, default: 'simpy_des' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('DigitalTwinSimulation', digitalTwinSimulationSchema);
