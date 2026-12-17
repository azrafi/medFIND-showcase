const mongoose = require('mongoose');

/**
 * Member 4 - Feature 3: Low-Stock & Expiry Alerts.
 * LowStock alerts belong to a catalog item (batch = null); NearExpiry / Expired alerts belong to one batch.
 */
const ALERT_TYPES = ['LowStock', 'NearExpiry', 'Expired'];
const ALERT_TYPE_LABELS = { LowStock: 'Low stock', NearExpiry: 'Near expiry', Expired: 'Expired' };

const alertSchema = new mongoose.Schema(
  {
    pharmacy: { type: mongoose.Schema.Types.ObjectId, ref: 'Pharmacy', required: true },
    catalogItem: { type: mongoose.Schema.Types.ObjectId, ref: 'CatalogItem', required: true },
    batch: { type: mongoose.Schema.Types.ObjectId, ref: 'InventoryBatch', default: null },
    type: { type: String, enum: ALERT_TYPES, required: true },
    message: { type: String, required: true },
    // numbers at the moment the alert was raised (stock, minimum, batch number, expiry date, quantity)
    details: {
      stockQuantity: Number,
      minStockLevel: Number,
      batchNumber: String,
      expiryDate: Date,
      quantity: Number,
    },
    resolved: { type: Boolean, default: false },
    resolvedAt: Date,
    resolvedBy: { type: String, enum: ['owner', 'system'] },
    resolutionNote: { type: String, maxlength: 300 },
  },
  { timestamps: true }
);

// owner's alert list: newest first, filtered by open / resolved
alertSchema.index({ pharmacy: 1, resolved: 1, createdAt: -1 });
// at most ONE OPEN alert per item / batch / type (resolved alerts are kept as history)
alertSchema.index(
  { catalogItem: 1, batch: 1, type: 1 },
  { unique: true, partialFilterExpression: { resolved: false } }
);

alertSchema.virtual('typeLabel').get(function typeLabel() {
  return ALERT_TYPE_LABELS[this.type];
});
alertSchema.set('toJSON', { virtuals: true, versionKey: false });

module.exports = mongoose.model('Alert', alertSchema);
Object.assign(module.exports, { ALERT_TYPES, ALERT_TYPE_LABELS });
