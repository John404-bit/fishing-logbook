import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickHour, weatherUrl } from '../js/weather.js';

const now = new Date('2026-06-10T12:00:00Z');
const spot = { lat: 56.15674, lon: 10.21076 };

test('weatherUrl rounds the position and picks the right API', () => {
  const recent = new URL(weatherUrl(spot, new Date('2026-06-09T23:30:00Z'), now));
  assert.equal(recent.hostname, 'api.open-meteo.com');
  assert.equal(recent.searchParams.get('latitude'), '56.16');
  assert.equal(recent.searchParams.get('start_date'), '2026-06-09');
  assert.equal(recent.searchParams.get('end_date'), '2026-06-10');
  assert.equal(new URL(weatherUrl(spot, new Date('2025-06-09T10:00:00Z'), now)).hostname, 'archive-api.open-meteo.com');
});

test('pickHour takes the closest hour and rejects missing data', () => {
  const t = Date.parse('2026-06-09T10:00:00Z') / 1000;
  const data = { hourly: { time: [t, t + 3600], temperature_2m: [10, 12], wind_speed_10m: [2, 3], pressure_msl: [1010, 1011], cloud_cover: [0, 100] } };
  assert.deepEqual(pickHour(data, new Date('2026-06-09T10:40:00Z')), { tempC: 12, windMs: 3, pressureHpa: 1011, cloudPct: 100 });
  assert.equal(pickHour(data, new Date('2026-06-11T10:40:00Z')), null);
  assert.equal(pickHour({}, now), null);
});
