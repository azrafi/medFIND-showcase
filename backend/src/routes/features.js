/**
 * Feature registry: which routers belong to which member.
 * Entries are added as each feature is introduced, e.g.
 *   catalog: { member: 1, title: 'Medicine Catalog Management', router: () => require('./catalog.routes') },
 */
const FEATURES = {
  catalog: { member: 1, title: 'Medicine Catalog Management', router: () => require('./catalog.routes') },
};

/** Members: { [no]: { name, studentId, portKey, features: [...], jobs: [...] } } */
const MEMBERS = {
  1: { name: 'Audrija Chowdhury', portKey: 'member1', features: ['catalog'], jobs: [] },
};

module.exports = { FEATURES, MEMBERS };
