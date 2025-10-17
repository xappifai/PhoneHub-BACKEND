const mongoose = require('mongoose');

const otpCodeSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  phone: { type: String, index: true },
  code: { type: String, required: true },
  purpose: { type: String, enum: ['phone_verification', 'mfa'], required: true },
  expiresAt: { type: Date, required: true, index: true },
  attempts: { type: Number, default: 0 },
  consumedAt: Date
}, { timestamps: true });

otpCodeSchema.index({ phone: 1, purpose: 1, expiresAt: 1 });

module.exports = mongoose.model('OtpCode', otpCodeSchema);
