import { Dotenv } from './dotenv';

export default () => ({
  job: {
    pollingIntervalMs:
      parseInt(String(Dotenv.instance.env.JOB_POLLING_INTERVAL_MS ?? ''), 10) ||
      5000,
    staleThresholdMs:
      parseInt(String(Dotenv.instance.env.JOB_STALE_THRESHOLD_MS ?? ''), 10) ||
      300000,
    maxRetry:
      parseInt(String(Dotenv.instance.env.JOB_MAX_RETRY ?? ''), 10) || 3,
    baseDelayMs:
      parseInt(String(Dotenv.instance.env.JOB_BASE_DELAY_MS ?? ''), 10) || 1000,
  },
});
