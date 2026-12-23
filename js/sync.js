import { listCatches, patchCatch } from './db.js';
import { fetchWeather } from './weather.js';

let running = false;

/** Loads weather for all catches that have a position but no weather yet. Returns how many were filled. */
export async function fillMissingWeather() {
  if (running || !navigator.onLine) return 0;
  running = true;
  let filled = 0;
  try {
    for (const c of await listCatches()) {
      if (!c.position || c.weather) continue;
      const weather = await fetchWeather(c.position, new Date(c.caughtAt));
      if (!weather) continue;
      // Skip if the catch was moved to another time or place while the request was running.
      await patchCatch(c.id, (now) => (
        now.caughtAt === c.caughtAt && now.position?.lat === c.position.lat && now.position?.lon === c.position.lon ? { weather } : null));
      filled += 1;
    }
  } catch (err) {
    console.warn('Weather will be loaded later.', err);
  } finally {
    running = false;
  }
  return filled;
}
