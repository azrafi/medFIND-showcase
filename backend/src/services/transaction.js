const mongoose = require('mongoose');
const env = require('../config/env');

let supported; // asked once per process

/** Atlas and replica sets support transactions; a plain local mongod (the default Windows install) does not. */
async function transactionsSupported() {
  if (supported === undefined) {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    supported = Boolean(hello.setName || hello.msg === 'isdbgrid');
    if (!supported) console.warn('[db] this MongoDB has no transactions (not a replica set): saving without them, for local development only');
  }
  return supported;
}

/**
 * Runs fn(session) inside a MongoDB transaction (MongoDB Atlas and replica sets support this).
 * All writes that must succeed or fail together (e.g. "mark Collected" + "reduce stock") go through here.
 * On a plain local MongoDB fn(null) runs without a transaction, so the app can still be tried out there.
 * Production never does that: it fails instead of risking half-saved data.
 */
async function withTransaction(fn) {
  if (env.nodeEnv !== 'production' && !(await transactionsSupported())) return fn(null);
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

module.exports = { withTransaction };
