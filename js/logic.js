// Pure functions without DOM or storage access, so they can be unit tested.

export const DEFAULT_SPECIES = ['Hecht', 'Barsch', 'Zander', 'Meerforelle', 'Dorsch', 'Hornhecht', 'Aal', 'Karpfen'];
export const DEFAULT_BAITS = ['Blinker', 'Wobbler', 'Gummifisch', 'Spinner', 'Fliege', 'Wurm'];

/** "72,5" -> 72.5, "" -> null, garbage or negative -> NaN */
export function parseNumber(text) {
  const clean = String(text ?? '').trim().replace(',', '.');
  if (clean === '') return null;
  return /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : NaN;
}

export function formatNumber(value, digits = 1) {
  return value.toLocaleString('de-DE', { maximumFractionDigits: digits, useGrouping: false });
}

/** Date -> value for <input type="datetime-local"> in local time */
export function toLocalInput(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Returns an object with one message per invalid field. Empty means valid. */
export function validateForm({ species, caughtAt, length, weight }, now = new Date()) {
  const errors = {};
  if (!species.trim()) errors.species = 'Wähle eine Fischart oder tippe eine ein.';
  const date = new Date(caughtAt);
  if (!caughtAt || Number.isNaN(date.getTime())) errors.caughtAt = 'Gib Datum und Uhrzeit ein.';
  else if (date.getTime() > now.getTime() + 60_000) errors.caughtAt = 'Der Zeitpunkt liegt in der Zukunft.';
  const cm = parseNumber(length);
  if (Number.isNaN(cm) || cm > 400) errors.length = 'Gib die Länge in cm als Zahl ein, z. B. 62,5.';
  const g = parseNumber(weight);
  if (Number.isNaN(g) || g > 500_000) errors.weight = 'Gib das Gewicht in Gramm als Zahl ein, z. B. 1800.';
  return errors;
}

/** Most used values first, then defaults, without duplicates. */
export function suggestions(catches, field, defaults, limit = 8) {
  const counts = new Map();
  for (const c of catches) if (c[field]) counts.set(c[field], (counts.get(c[field]) ?? 0) + 1);
  const used = [...counts].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  return [...new Set([...used, ...defaults])].slice(0, limit);
}

export function distanceMeters(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(s));
}

/** Greedy grouping: a catch joins the first spot whose first catch is within the radius. */
export function groupSpots(catches, radius = 300) {
  const spots = [];
  const located = catches.filter((c) => c.position).sort((a, b) => a.caughtAt.localeCompare(b.caughtAt));
  for (const c of located) {
    const spot = spots.find((s) => distanceMeters(s.center, c.position) <= radius);
    if (spot) spot.catches.push(c);
    else spots.push({ label: `Stelle ${spots.length + 1}`, center: c.position, catches: [c] });
  }
  return spots;
}

export function timeOfDay(date) {
  const h = date.getHours();
  if (h >= 4 && h < 10) return 'Morgen (4–10 Uhr)';
  if (h >= 10 && h < 16) return 'Mittag (10–16 Uhr)';
  if (h >= 16 && h < 22) return 'Abend (16–22 Uhr)';
  return 'Nacht (22–4 Uhr)';
}

const bucket = (limits, labels) => Object.assign((value) => {
  const i = limits.findIndex((limit) => value < limit);
  return labels[i === -1 ? labels.length - 1 : i];
}, { labels });
const pressureBucket = bucket([1005, 1020], ['unter 1005 hPa', '1005–1020 hPa', 'ab 1020 hPa']);
const windBucket = bucket([3, 7], ['unter 3 m/s', '3–7 m/s', 'ab 7 m/s']);
const cloudBucket = bucket([25, 75], ['klar', 'wechselnd bewölkt', 'bedeckt']);
const tempBucket = bucket([5, 12, 18], ['unter 5 °C', '5–12 °C', '12–18 °C', 'ab 18 °C']);

function countBy(catches, keyOf) {
  const groups = new Map();
  for (const c of catches) {
    const key = keyOf(c);
    if (key == null || key === '') continue;
    const g = groups.get(key) ?? { label: key, count: 0, longest: null };
    g.count += 1;
    if (c.lengthCm != null && c.lengthCm > (g.longest ?? 0)) g.longest = c.lengthCm;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'de'));
}

/** Length axis shared by all fish in the list. Leaves room for the number behind the longest one. */
export function lengthScale(catches) {
  const longest = Math.max(0, ...catches.map((c) => c.lengthCm ?? 0));
  return Math.max(50, Math.ceil((longest * 1.3) / 10) * 10);
}

const TIMES = ['Morgen (4–10 Uhr)', 'Mittag (10–16 Uhr)', 'Abend (16–22 Uhr)', 'Nacht (22–4 Uhr)'];
const inOrder = (groups, order) => groups.sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));

/** One sentence about the best time and bait, or null while there is no clear winner. */
export function headline(stats) {
  const winner = (groups) => {
    const [first, second] = [...groups].sort((a, b) => b.count - a.count);
    return first?.count >= 3 && first.count > (second?.count ?? 0) ? first.label : null;
  };
  const time = winner(stats.time)?.split(' ')[0];
  const when = time && (time === 'Nacht' ? 'in der Nacht' : `am ${time}`);
  const bait = winner(stats.bait);
  if (!when && !bait) return null;
  return `Die meisten Fänge hattest du ${[when, bait && `mit ${bait}`].filter(Boolean).join(' und ')}.`;
}

export function buildStats(catches) {
  const weather = (field, toBucket) => inOrder(
    countBy(catches, (c) => (c.weather?.[field] == null ? null : toBucket(c.weather[field]))), toBucket.labels);
  const spotOf = new Map(groupSpots(catches).flatMap((s) => s.catches.map((c) => [c.id, s.label])));
  return {
    species: countBy(catches, (c) => c.species),
    bait: countBy(catches, (c) => c.bait),
    spot: countBy(catches, (c) => spotOf.get(c.id)),
    time: inOrder(countBy(catches, (c) => timeOfDay(new Date(c.caughtAt))), TIMES),
    pressure: weather('pressureHpa', pressureBucket),
    wind: weather('windMs', windBucket),
    cloud: weather('cloudPct', cloudBucket),
    temp: weather('tempC', tempBucket),
  };
}

/** Remind after 10 catches without backup, or 30 days after the oldest one without backup. */
export function backupReminder(catches, lastBackupAt, now = new Date()) {
  const unsaved = catches.filter((c) => !lastBackupAt || c.updatedAt > lastBackupAt);
  if (unsaved.length === 0) return { due: false, unsaved: 0 };
  const since = lastBackupAt ?? unsaved.map((c) => c.createdAt).sort()[0];
  const days = (now - new Date(since)) / 86_400_000;
  return { due: unsaved.length >= 10 || days >= 30, unsaved: unsaved.length };
}
