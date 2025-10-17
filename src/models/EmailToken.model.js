const mongoose = require('mongoose');

const emailTokenSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true, required: true },
  token: { type: String, required: true, index: true },
  purpose: { type: String, enum: ['verify_email', 'reset_password'], required: true },
  expiresAt: { type: Date, required: true, index: true },
  consumedAt: Date
}, { timestamps: true });

emailTokenSchema.index({ user: 1, purpose: 1, expiresAt: 1 });

module.exports = mongoose.model('EmailToken', emailTokenSchema);
