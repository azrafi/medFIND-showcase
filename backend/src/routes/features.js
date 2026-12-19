/**
 * Feature registry: which routers belong to which member.
 * Entries are added as each feature is introduced, e.g.
 *   catalog: { member: 1, title: 'Medicine Catalog Management', router: () => require('./catalog.routes') },
 */
const FEATURES = {
  catalog: { member: 1, title: 'Medicine Catalog Management', router: () => require('./catalog.routes') },
  stock: { member: 1, title: 'Stock & Expiry Tracking', router: () => require('./stock.routes') },
  payment: { member: 1, title: 'Online Payment (Stripe Test Mode)', router: () => require('./payment.routes') },
  reservationRequest: { member: 2, title: 'Medicine Details & Reservation Request', router: () => require('./reservationRequest.routes') },
  reservationStatus: { member: 2, title: 'Reservation Status Tracking', router: () => require('./reservationStatus.routes') },
  reservationHistory: { member: 2, title: 'Reservation History & Reorder', router: () => require('./reservationHistory.routes') },
  emailNotifications: { member: 2, title: 'Email Notifications', router: () => require('./emailNotifications.routes') },
  search: { member: 3, title: 'Medicine Search & Filter', router: () => require('./search.routes') },
  nearby: { member: 3, title: 'Nearby Pharmacies & Sorting', router: () => require('./nearby.routes') },
  featured: { member: 3, title: 'Featured Pharmacies & Favourites', router: () => require('./featured.routes') },
  verification: { member: 4, title: 'Pharmacy Verification & Reviews', router: () => require('./verification.routes') },
  complaints: { member: 4, title: 'Complaints & Disputes', router: () => require('./complaint.routes') },
  alerts: { member: 4, title: 'Low-Stock & Expiry Alerts', router: () => require('./alert.routes') },
  medicineInfo: { member: 4, title: 'AI Medicine Information', router: () => require('./medicineInfo.routes') },
};

/** Members: { [no]: { name, portKey, features: [...], jobs: [...] } } */
const MEMBERS = {
  1: { name: 'Audrija Chowdhury', portKey: 'member1', features: ['catalog', 'stock', 'payment'], jobs: ['stockRefresh'] },
  2: { name: 'Abdullah Al Zahur Rafi', portKey: 'member2', features: ['reservationRequest', 'reservationStatus', 'reservationHistory', 'emailNotifications'], jobs: ['reservationExpiry'] },
  3: { name: 'Abdullah Al Muqit', portKey: 'member3', features: ['search', 'nearby', 'featured'], jobs: [] },
  4: { name: 'Md Didarul Islam Nayan', portKey: 'member4', features: ['verification', 'complaints', 'alerts', 'medicineInfo'], jobs: ['stockAlerts'] },
};

module.exports = { FEATURES, MEMBERS };
