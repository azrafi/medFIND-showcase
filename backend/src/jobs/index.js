const env = require('../config/env');

/**
 * node-cron jobs, keyed by name. Each entry returns a scheduled task with a stop() method.
 * Jobs are added alongside the features that need them.
 */
const JOBS = {};

function startJobs(names = Object.keys(JOBS)) {
  if (!env.cronEnabled) return [];
  return names.filter((name) => JOBS[name]).map((name) => {
    const task = JOBS[name]();
    console.log(`[cron] scheduled job: ${name}`);
    return task;
  });
}

module.exports = { startJobs, JOBS };
