/**
 * Feature registry: which routers belong to which member.
 * Entries are added as each feature is introduced, e.g.
 *   catalog: { member: 1, title: 'Medicine Catalog Management', router: () => require('./catalog.routes') },
 */
const FEATURES = {
  search: { member: 3, title: 'Medicine Search & Filter', router: () => require('./search.routes') },
};

/** Members: { [no]: { name, studentId, portKey, features: [...], jobs: [...] } } */
const MEMBERS = {
  3: { name: 'Abdullah Al Muqit', portKey: 'member3', features: ['search'], jobs: [] },
};

module.exports = { FEATURES, MEMBERS };
