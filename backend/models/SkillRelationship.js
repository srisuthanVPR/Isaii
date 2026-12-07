const mongoose = require('mongoose');

const skillRelationshipSchema = new mongoose.Schema(
  {
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', default: null, index: true },
    sourceType: { type: String, enum: ['artisan', 'skill', 'machine', 'product', 'process'], required: true },
    sourceId: { type: String, required: true },
    sourceLabel: { type: String, required: true },
    relationship: {
      type: String,
      enum: ['KNOWS', 'REQUIRES', 'SUPPORTS', 'OPERATES', 'PRODUCED_BY'],
      required: true,
    },
    targetType: { type: String, enum: ['artisan', 'skill', 'machine', 'product', 'process'], required: true },
    targetId: { type: String, required: true },
    targetLabel: { type: String, required: true },
    weight: { type: Number, default: 1 },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SkillRelationship', skillRelationshipSchema);
