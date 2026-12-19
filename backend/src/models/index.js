/** STUB (showcase): exports only the models shared infrastructure needs. Feature branches add their own. */
module.exports = {
  User: require('./User'),
  Pharmacy: require('./Pharmacy'),
  MasterMedicine: require('./MasterMedicine'),
  CatalogItem: require('./CatalogItem'),
  Counter: require('./Counter'),
  Notification: require('./Notification'),
  // Member 1: Medicine Catalog Management
  PriceHistory: require('./PriceHistory'),
  InventoryBatch: require('./InventoryBatch'),
  // Member 1: Online Payment
  Payment: require('./Payment'),
  // Member 2: Medicine Details & Reservation Request
  Reservation: require('./Reservation'),
  // Member 2: Email Notifications
  EmailToken: require('./EmailToken'),
  // Member 3: Medicine Search & Filter
  SearchLog: require('./SearchLog'),
  // Member 3: Nearby Pharmacies & Sorting
  Area: require('./Area'),
  // Member 3: Featured Pharmacies & Favourites
  FeaturedPharmacy: require('./FeaturedPharmacy'),
  Favourite: require('./Favourite'),
  // Member 4: Pharmacy Verification & Reviews
  Review: require('./Review'),
  // Member 4: Complaints & Disputes
  Complaint: require('./Complaint'),
  // Member 4: Low-Stock & Expiry Alerts
  Alert: require('./Alert'),
  // Member 4: AI Medicine Information
  MedicineInfo: require('./MedicineInfo'),
};
