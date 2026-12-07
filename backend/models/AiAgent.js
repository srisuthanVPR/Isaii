const mongoose = require('mongoose');

const aiAgentSchema = new mongoose.Schema(
  {
    agentKey: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    roleDescription: { type: String, required: true },
    status: { type: String, enum: ['idle', 'running', 'waiting_approval', 'error'], default: 'idle' },
    currentTask: { type: String, default: 'Standby' },
    lastExecutionTime: { type: Date, default: null },
    lastConfidence: { type: Number, min: 0, max: 1, default: null },
    operatingMode: { type: String, default: 'langgraph_hybrid' },
    lastError: { type: String, default: '' },
    executionCount: { type: Number, default: 0 },
    isEnabled: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AiAgent', aiAgentSchema);
