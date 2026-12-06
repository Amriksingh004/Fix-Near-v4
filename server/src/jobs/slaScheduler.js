import { env } from '../config/env.js';
import { runSLACheck } from '../services/slaService.js';

let slaTimer = null;

export function startSLAScheduler() {
  if (slaTimer || process.env.NODE_ENV === 'test') {
    return null;
  }

  const intervalMs = Math.max(1, env.slaCheckIntervalMinutes) * 60 * 1000;
  slaTimer = setInterval(async () => {
    try {
      await runSLACheck();
    } catch (err) {
      console.error('SLA scheduler check error:', err.message);
    }
  }, intervalMs);

  if (typeof slaTimer.unref === 'function') {
    slaTimer.unref();
  }

  return slaTimer;
}

export function stopSLAScheduler() {
  if (slaTimer) {
    clearInterval(slaTimer);
    slaTimer = null;
  }
}
