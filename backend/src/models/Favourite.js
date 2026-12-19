const mongoose = require('mongoose');

const FAVOURITE_KINDS = ['pharmacy', 'medicine'];

/** A patient's saved pharmacy or medicine (Member 3 - Module 3: Favourites). */
const favouriteSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: FAVOURITE_KINDS, required: true },
    pharmacy: { type: mongoose.Schema.Types.ObjectId, ref: 'Pharmacy' },
    medicine: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterMedicine' },
  },
  { timestamps: true }
);

// a pharmacy or medicine can be saved only once per user
favouriteSchema.index({ user: 1, pharmacy: 1 }, { unique: true, partialFilterExpression: { kind: 'pharmacy' } });
favouriteSchema.index({ user: 1, medicine: 1 }, { unique: true, partialFilterExpression: { kind: 'medicine' } });

module.exports = mongoose.model('Favourite', favouriteSchema);
module.exports.FAVOURITE_KINDS = FAVOURITE_KINDS;
