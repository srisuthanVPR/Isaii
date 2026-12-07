const mongoose = require('mongoose');

const DISRUPTION_TYPES = [
  'artisan_absence',
  'machine_breakdown',
  'raw_material_shortage',
  'supplier_delay',
  'quality_rejection',
  'electricity_outage',
  'transportation_disruption',
  'demand_surge',
  'deadline_risk',
  'capacity_reduction',
];

const disruptionEventSchema = new mongoose.Schema(
  {
    eventCode: { type: String, required: true, unique: true, trim: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    disruptionType: { type: String, enum: DISRUPTION_TYPES, required: true, index: true },
    severity: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'high' },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    lostCapacityUnits: { type: Number, min: 0, default: 0 },
    durationDays: { type: Number, min: 1, default: 3 },
    affectedOrderIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Order' }],
    affectedTaskIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ProductionTask' }],
    estimatedFinancialImpactInr: { type: Number, default: 0 },
    estimatedDelayDays: { type: Number, default: 0 },
    source: { type: String, enum: ['erp_event', 'manual_report', 'risk_engine', 'demo'], default: 'manual_report' },
    status: {
      type: String,
      enum: ['detected', 'plan_generated', 'approved', 'recovering', 'resolved', 'partially_resolved'],
      default: 'detected',
      index: true,
    },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

disruptionEventSchema.statics.TYPES = DISRUPTION_TYPES;
module.exports = mongoose.model('DisruptionEvent', disruptionEventSchema);
