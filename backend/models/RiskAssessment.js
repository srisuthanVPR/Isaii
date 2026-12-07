const mongoose = require('mongoose');

const RISK_CATEGORIES = [
  'weather_disruption',
  'raw_material_shortage',
  'supplier_delay',
  'artisan_unavailability',
  'machine_maintenance',
  'electricity_interruption',
  'transportation_delay',
  'quality_deterioration',
  'customer_deadline_risk',
];

const riskAssessmentSchema = new mongoose.Schema(
  {
    riskCode: { type: String, required: true, unique: true, trim: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    riskCategory: { type: String, enum: RISK_CATEGORIES, required: true, index: true },
    severity: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
    riskScore: { type: Number, min: 0, max: 100, required: true },
    scoringMethod: {
      type: String,
      enum: ['rule_based_score', 'statistical_estimate'],
      default: 'rule_based_score',
    },
    affectedOrderIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Order' }],
    supportingEvidence: { type: String, required: true },
    estimatedImpact: { type: String, default: '' },
    recommendedPreventiveAction: { type: String, required: true },
    dataSource: { type: String, default: 'ERP Records & Reported Events' },
    status: { type: String, enum: ['active', 'mitigated', 'escalated_to_disruption'], default: 'active' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

riskAssessmentSchema.statics.CATEGORIES = RISK_CATEGORIES;
module.exports = mongoose.model('RiskAssessment', riskAssessmentSchema);
