import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBackup, parseBackup, selectImports } from '../js/backup.js';

const time = '2026-06-01T08:00:00.000Z';
const entry = {
  id: 'a', species: 'Döbel "XL"', caughtAt: time, lengthCm: 51.5, weightG: null, bait: '', note: 'Zeile 1\nZeile 2', released: true,
  position: { lat: 56, lon: 10, accuracy: 8 }, weather: { tempC: 12, windMs: 3, pressureHpa: 1011, cloudPct: 40 },
  hasPhoto: true, thumb: new Blob([new Uint8Array([1, 2])]), createdAt: time, updatedAt: time,
};
const bytes = async (blob) => [...new Uint8Array(await blob.arrayBuffer())];

test('a backup restores exactly what was saved', async () => {
  const photo = Uint8Array.from({ length: 100_000 }, (_, i) => i % 256);
  const file = await buildBackup([entry, { ...entry, id: 'b', hasPhoto: false, thumb: null }], async () => new Blob([photo]));
  const [first, second] = parseBackup(await file.text());
  const { thumb, ...rest } = first.entry;
  const { thumb: oldThumb, ...expected } = entry;
  assert.deepEqual(rest, expected);
  assert.deepEqual(await bytes(thumb), await bytes(oldThumb));
  assert.deepEqual(await bytes(first.photo), [...photo]);
  assert.equal(second.photo, null);
});

test('foreign or damaged files are rejected', () => {
  assert.throws(() => parseBackup('hello'), /keine Backup-Datei/);
  assert.throws(() => parseBackup('{"catches":[]}'), /keine Backup-Datei/);
  assert.throws(() => parseBackup('{"format":"angel-logbuch","version":1,"catches":[{"id":"x"}]}'), /beschädigt/);
});

test('import never replaces a newer version on the phone', () => {
  const item = (id, updatedAt) => ({ entry: { id, updatedAt } });
  const chosen = selectImports([item('a', '2026-01-01'), item('b', '2026-03-01'), item('c', '2026-01-01')],
    [{ id: 'a', updatedAt: '2026-02-01' }, { id: 'b', updatedAt: '2026-02-01' }]);
  assert.deepEqual(chosen.map((i) => i.entry.id), ['b', 'c']);
});
