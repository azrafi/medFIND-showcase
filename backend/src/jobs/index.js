const cron = require('node-cron');
const env = require('../config/env');
const { expireOverdueReservations } = require('../services/reservationStatus.service');

/**
 * node-cron jobs, keyed by name. Each entry returns a scheduled task with a stop() method.
 * Jobs are added alongside the features that need them. They are idempotent, so running
 * the same job in two processes is harmless.
 */
const JOBS = {
  // Member 2: expire Pending/Confirmed/Ready reservations whose pickup deadline has passed (every 5 minutes)
  reservationExpiry: () =>
    cron.schedule('*/5 * * * *', async () => {
      const { expiredCount } = await expireOverdueReservations();
      if (expiredCount) console.log(`[cron] expired ${expiredCount} overdue reservation(s)`);
    }),
};

function startJobs(names = Object.keys(JOBS)) {
  if (!env.cronEnabled) return [];
  return names.filter((name) => JOBS[name]).map((name) => {
    const task = JOBS[name]();
    console.log(`[cron] scheduled job: ${name}`);
    return task;
  });
}

module.exports = { startJobs, JOBS };
