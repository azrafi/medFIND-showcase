const mongoose = require('mongoose');

const WEEK_SECONDS = 7 * 24 * 60 * 60;

/** One-time links sent by email. Only a hash is stored, so the database alone cannot be used to open a link. */
const emailTokenSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    purpose: { type: String, enum: ['verify-email', 'reset-password'], required: true },
    tokenHash: { type: String, required: true, unique: true },
    // kept for a week after expiry so an old link can still be explained as "expired", then deleted by MongoDB
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: WEEK_SECONDS } },
    usedAt: Date,
  },
  { timestamps: true }
);

emailTokenSchema.index({ user: 1, purpose: 1, createdAt: -1 });

module.exports = mongoose.model('EmailToken', emailTokenSchema);
