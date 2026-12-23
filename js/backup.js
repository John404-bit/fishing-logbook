// Backup file: JSON with all catches and photos (base64).
// It is saved as .txt because Android does not allow sharing .json files from the browser.

const FORMAT = 'angel-logbuch';

async function toBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function fromBase64(text) {
  return new Blob([Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0))], { type: 'image/jpeg' });
}

/** Builds the file piece by piece, so many photos never end up in one huge string. */
export async function buildBackup(catches, getPhoto, now = new Date()) {
  const parts = [`{"format":"${FORMAT}","version":1,"exportedAt":"${now.toISOString()}","catches":[`];
  for (const [i, c] of catches.entries()) {
    const photo = c.hasPhoto ? await getPhoto(c.id) : null;
    const plain = {
      ...c,
      thumb: c.thumb ? await toBase64(c.thumb) : null,
      photo: photo ? await toBase64(photo) : null,
    };
    parts.push(new Blob([(i ? ',\n' : '\n') + JSON.stringify(plain)]));
  }
  parts.push('\n]}');
  return new File(parts, `angel-logbuch-${now.toISOString().slice(0, 10)}.txt`, { type: 'text/plain' });
}

const isDate = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const text = (v) => (typeof v === 'string' ? v : '');

/** Returns [{ entry, photo }]. Throws if the file is not one of our backups. */
export function parseBackup(content) {
  let data;
  try { data = JSON.parse(content); } catch { data = null; }
  if (data?.format !== FORMAT || data.version !== 1 || !Array.isArray(data.catches)) {
    throw new Error('Das ist keine Backup-Datei vom Angel-Logbuch.');
  }
  return data.catches.map((c) => {
    if (typeof c?.id !== 'string' || !text(c.species) || !isDate(c.caughtAt) || !isDate(c.createdAt) || !isDate(c.updatedAt)) {
      throw new Error('Die Backup-Datei ist beschädigt. Es wurde nichts importiert.');
    }
    const photo = c.photo ? fromBase64(c.photo) : null;
    const pos = c.position;
    const w = c.weather;
    const entry = {
      id: c.id,
      species: c.species,
      caughtAt: c.caughtAt,
      lengthCm: isNumber(c.lengthCm) ? c.lengthCm : null,
      weightG: isNumber(c.weightG) ? c.weightG : null,
      bait: text(c.bait),
      note: text(c.note),
      released: c.released === true,
      position: isNumber(pos?.lat) && isNumber(pos?.lon) ? { lat: pos.lat, lon: pos.lon, accuracy: isNumber(pos.accuracy) ? pos.accuracy : null } : null,
      weather: isNumber(w?.tempC)
        ? { tempC: w.tempC, windMs: isNumber(w.windMs) ? w.windMs : null, pressureHpa: isNumber(w.pressureHpa) ? w.pressureHpa : null, cloudPct: isNumber(w.cloudPct) ? w.cloudPct : null }
        : null,
      hasPhoto: Boolean(photo),
      thumb: c.thumb ? fromBase64(c.thumb) : null,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
    return { entry, photo };
  });
}

/** Keeps the newer version when a catch exists both on the phone and in the file. */
export function selectImports(items, existing) {
  const known = new Map(existing.map((c) => [c.id, c.updatedAt]));
  return items.filter(({ entry }) => !known.has(entry.id) || entry.updatedAt > known.get(entry.id));
}
