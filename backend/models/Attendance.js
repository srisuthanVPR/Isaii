const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema(
  {
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', required: true, index: true },
    artisanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Artisan', required: true, index: true },
    date: { type: String, required: true, index: true }, // YYYY-MM-DD
    status: { type: String, enum: ['present', 'half_day', 'absent', 'leave'], default: 'present' },
    checkInTime: { type: Date, default: null },
    checkOutTime: { type: Date, default: null },
    hoursWorked: { type: Number, default: 0, min: 0, max: 16 },
    overtimeHours: { type: Number, default: 0, min: 0, max: 8 },
    leaveReason: { type: String, default: '' },
    leaveApproved: { type: Boolean, default: false },
    idempotencyKey: { type: String, default: undefined },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

attendanceSchema.index({ artisanId: 1, date: 1 }, { unique: true });
attendanceSchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

module.exports = mongoose.model('Attendance', attendanceSchema);
