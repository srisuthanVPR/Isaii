const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const USER_ROLES = ['super_admin', 'cluster_admin', 'artisan', 'customer', 'supplier'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    password: { type: String, required: true, minlength: 6, select: false },
    phone: { type: String, trim: true, default: '' },
    role: { type: String, enum: USER_ROLES, required: true, index: true },
    clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cluster', default: null, index: true },
    preferredLanguage: { type: String, enum: ['en', 'ta'], default: 'en' },
    isActive: { type: Boolean, default: true },
    consentPublicName: { type: Boolean, default: false },
    avatarUrl: { type: String, default: '' },
    lastLoginAt: { type: Date, default: null },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  const rounds = parseInt(process.env.BCRYPT_ROUNDS || '10', 10);
  this.password = await bcrypt.hash(this.password, rounds);
  next();
});

userSchema.methods.comparePassword = async function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.statics.ROLES = USER_ROLES;

module.exports = mongoose.model('User', userSchema);
