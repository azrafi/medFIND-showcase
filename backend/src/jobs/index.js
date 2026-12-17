const cron = require('node-cron');
const env = require('../config/env');
const { refreshAllStock } = require('../services/inventory.service');
const { expireOverdueReservations } = require('../services/reservationStatus.service');
const { scanAlerts } = require('../services/alert.service');

/**
 * node-cron jobs, keyed by name. Each entry returns a scheduled task with a stop() method.
 * Jobs are added alongside the features that need them. They are idempotent, so running
 * the same job in two processes is harmless.
 */
const JOBS = {
  // Member 1: recount non-expired stock so batches that expired stop counting (every hour at minute 5)
  stockRefresh: () =>
    cron.schedule('5 * * * *', async () => {
      const items = await refreshAllStock();
      console.log(`[cron] refreshed stock for ${items} item(s)`);
    }, { timezone: 'Asia/Dhaka' }),
  // Member 2: expire Pending/Confirmed/Ready reservations whose pickup deadline has passed (every 5 minutes)
  reservationExpiry: () =>
    cron.schedule('*/5 * * * *', async () => {
      const { expiredCount } = await expireOverdueReservations();
      if (expiredCount) console.log(`[cron] expired ${expiredCount} overdue reservation(s)`);
    }),
  // Member 4: raise low-stock / near-expiry / expired alerts (every hour at minute 10, after the stock refresh)
  stockAlerts: () =>
    cron.schedule('10 * * * *', async () => {
      const { created, autoResolved } = await scanAlerts();
      console.log(`[cron] stock alerts: ${created} new, ${autoResolved} closed automatically`);
    }, { timezone: 'Asia/Dhaka' }),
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
