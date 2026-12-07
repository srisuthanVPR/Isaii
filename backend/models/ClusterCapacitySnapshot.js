const mongoose = require('mongoose');

const clusterCapacitySnapshotSchema = new mongoose.Schema(
  {
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    dailyCapacityUnits: { type: Number, required: true },
    committedLoadUnits: { type: Number, default: 0 },
    availableSpareUnits: { type: Number, default: 0 },
    activeArtisans: { type: Number, default: 0 },
    operationalMachines: { type: Number, default: 0 },
    status: { type: String, enum: ['optimal', 'strained', 'disrupted', 'recovering'], default: 'optimal' },
    snapshotAt: { type: Date, default: Date.now, index: true },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ClusterCapacitySnapshot', clusterCapacitySnapshotSchema);
