const mongoose = require('mongoose');

/**
 * A period during which an admin features a pharmacy (Member 3 - Module 3: Featured Pharmacies).
 * A feature is active while startsAt <= now < endsAt and it has not been ended early (endedAt is null).
 */
const featuredPharmacySchema = new mongoose.Schema(
  {
    pharmacy: { type: mongoose.Schema.Types.ObjectId, ref: 'Pharmacy', required: true, index: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    note: { type: String, trim: true, maxlength: 200 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    endedAt: { type: Date, default: null },
    endedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

featuredPharmacySchema.index({ startsAt: 1, endsAt: 1 });

/** Mongo filter for features active at `at`. */
featuredPharmacySchema.statics.activeFilter = function activeFilter(at = new Date()) {
  return { startsAt: { $lte: at }, endsAt: { $gt: at }, endedAt: null };
};

module.exports = mongoose.model('FeaturedPharmacy', featuredPharmacySchema);
