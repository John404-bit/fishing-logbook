// Weather from Open-Meteo (no API key needed).

const VARIABLES = 'temperature_2m,wind_speed_10m,pressure_msl,cloud_cover';
const DAY = 86_400_000;

export function weatherUrl({ lat, lon }, date, now = new Date()) {
  // The forecast API covers roughly the last three months, older dates are in the archive.
  const recent = now - date < 80 * DAY;
  const base = recent ? 'https://api.open-meteo.com/v1/forecast' : 'https://archive-api.open-meteo.com/v1/archive';
  const isoDay = (d) => d.toISOString().slice(0, 10);
  const params = new URLSearchParams({
    // Two decimals (about 1 km) are enough for weather and do not reveal the exact spot.
    latitude: lat.toFixed(2),
    longitude: lon.toFixed(2),
    hourly: VARIABLES,
    wind_speed_unit: 'ms',
    timeformat: 'unixtime',
    start_date: isoDay(date),
    end_date: isoDay(new Date(date.getTime() + 3_600_000)), // next hour may be on the next UTC day
  });
  return `${base}?${params}`;
}

/** Picks the hour closest to the catch. Returns null if there is no usable data. */
export function pickHour(data, date) {
  const { time, temperature_2m, wind_speed_10m, pressure_msl, cloud_cover } = data?.hourly ?? {};
  if (!time?.length) return null;
  const target = date.getTime() / 1000;
  let i = 0;
  time.forEach((t, k) => { if (Math.abs(t - target) < Math.abs(time[i] - target)) i = k; });
  if (Math.abs(time[i] - target) > 3600 || temperature_2m?.[i] == null) return null;
  return {
    tempC: temperature_2m[i],
    windMs: wind_speed_10m?.[i] ?? null,
    pressureHpa: pressure_msl?.[i] ?? null,
    cloudPct: cloud_cover?.[i] ?? null,
  };
}

export async function fetchWeather(position, date) {
  const res = await fetch(weatherUrl(position, date), { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Weather request failed: ${res.status}`);
  return pickHour(await res.json(), date);
}
