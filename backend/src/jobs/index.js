const cron = require('node-cron');
const env = require('../config/env');
const { refreshAllStock } = require('../services/inventory.service');

/**
 * node-cron jobs, keyed by name. Each entry returns a scheduled task with a stop() method.
 * Jobs are added alongside the features that need them.
 */
const JOBS = {
  // Member 1: recount non-expired stock so batches that expired stop counting (every hour at minute 5)
  stockRefresh: () =>
    cron.schedule('5 * * * *', async () => {
      const items = await refreshAllStock();
      console.log(`[cron] refreshed stock for ${items} item(s)`);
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
