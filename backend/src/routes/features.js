/**
 * Feature registry: which routers belong to which member.
 * Entries are added as each feature is introduced, e.g.
 *   catalog: { member: 1, title: 'Medicine Catalog Management', router: () => require('./catalog.routes') },
 */
const FEATURES = {
  reservationRequest: { member: 2, title: 'Medicine Details & Reservation Request', router: () => require('./reservationRequest.routes') },
};

/** Members: { [no]: { name, studentId, portKey, features: [...], jobs: [...] } } */
const MEMBERS = {
  2: { name: 'Abdullah Al Zahur Rafi', portKey: 'member2', features: ['reservationRequest'], jobs: [] },
};

module.exports = { FEATURES, MEMBERS };
