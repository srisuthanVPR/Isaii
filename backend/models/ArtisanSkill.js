const mongoose = require('mongoose');

const artisanSkillSchema = new mongoose.Schema(
  {
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    artisanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Artisan', required: true, index: true },
    skillName: { type: String, required: true, trim: true, index: true },
    proficiencyLevel: { type: String, enum: ['verified_basic', 'verified_intermediate', 'verified_master'], default: 'verified_intermediate' },
    completedUnitsWithSkill: { type: Number, default: 0 },
    avgQualityScore: { type: Number, default: 94 },
    verifiedFromWorkHistory: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

artisanSkillSchema.index({ artisanId: 1, skillName: 1 }, { unique: true });
module.exports = mongoose.model('ArtisanSkill', artisanSkillSchema);
