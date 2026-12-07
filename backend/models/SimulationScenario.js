const mongoose = require('mongoose');

const simulationScenarioSchema = new mongoose.Schema(
  {
    scenarioCode: { type: String, required: true, unique: true, trim: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    scenarioName: { type: String, required: true },
    isIsolatedSimulation: { type: Boolean, default: true },
    disruptionControls: {
      machineBreakdownPercent: { type: Number, default: 0 },
      artisanAbsencePercent: { type: Number, default: 0 },
      materialShortageUnits: { type: Number, default: 0 },
      supplierDelayDays: { type: Number, default: 0 },
      demandSurgeUnits: { type: Number, default: 0 },
      qualityRejectionPercent: { type: Number, default: 3 },
      electricityOutageHoursPerDay: { type: Number, default: 0 },
      transportationDelayDays: { type: Number, default: 0 },
    },
    orderDemandUnits: { type: Number, default: 1000 },
    deadlineDays: { type: Number, default: 10 },
    scenariosComparison: {
      originalPlan: { type: mongoose.Schema.Types.Mixed, default: {} },
      disruptedWithoutRecovery: { type: mongoose.Schema.Types.Mixed, default: {} },
      aiRecoveryPlan: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
    dailySeries: [{ type: mongoose.Schema.Types.Mixed }],
    engineMode: { type: String, default: 'simpy_ortools_isolated' },
    approvalToApplyStatus: { type: String, enum: ['simulation_only', 'pending_apply', 'applied_to_erp'], default: 'simulation_only' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SimulationScenario', simulationScenarioSchema);
