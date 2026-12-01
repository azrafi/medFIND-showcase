/**
 * Feature registry: which routers belong to which member.
 * Entries are added as each feature is introduced, e.g.
 *   catalog: { member: 1, title: 'Medicine Catalog Management', router: () => require('./catalog.routes') },
 */
const FEATURES = {};

/** Members: { [no]: { name, studentId, portKey, features: [...], jobs: [...] } } */
const MEMBERS = {};

module.exports = { FEATURES, MEMBERS };
