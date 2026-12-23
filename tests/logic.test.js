import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backupReminder, buildStats, groupSpots, headline, lengthScale, parseNumber, suggestions, timeOfDay, toLocalInput, validateForm } from '../js/logic.js';

const make = (over = {}) => ({
  id: Math.random().toString(36), species: 'Hecht', bait: 'Blinker', caughtAt: '2026-06-01T08:00:00.000Z',
  createdAt: '2026-06-01T08:00:00.000Z', updatedAt: '2026-06-01T08:00:00.000Z', lengthCm: null, position: null, weather: null, ...over,
});

test('parseNumber accepts comma and point, rejects garbage', () => {
  assert.equal(parseNumber('62,5'), 62.5);
  assert.equal(parseNumber(' 62.5 '), 62.5);
  assert.equal(parseNumber(''), null);
  for (const bad of ['abc', '-3', '1,2,3', '12cm']) assert.ok(Number.isNaN(parseNumber(bad)), bad);
});

test('validateForm only requires species and time', () => {
  const now = new Date(2026, 5, 1, 12, 0);
  const ok = { species: 'Hecht', caughtAt: '2026-06-01T11:00', length: '', weight: '' };
  assert.deepEqual(validateForm(ok, now), {});
  assert.ok(validateForm({ ...ok, species: '  ' }, now).species);
  assert.ok(validateForm({ ...ok, caughtAt: '' }, now).caughtAt);
  assert.ok(validateForm({ ...ok, caughtAt: '2026-06-01T13:00' }, now).caughtAt);
  assert.ok(validateForm({ ...ok, length: 'lang' }, now).length);
});

test('toLocalInput round-trips through Date', () => {
  assert.equal(toLocalInput(new Date('2026-01-05T07:03')), '2026-01-05T07:03');
});

test('suggestions put the most used values first', () => {
  const list = suggestions([make({ species: 'Aal' }), make({ species: 'Barsch' }), make({ species: 'Barsch' })], 'species', ['Hecht', 'Aal'], 3);
  assert.deepEqual(list, ['Barsch', 'Aal', 'Hecht']);
});

test('groupSpots joins nearby catches and ignores those without position', () => {
  const spots = groupSpots([
    make({ position: { lat: 56, lon: 10 } }), make({ position: { lat: 56.001, lon: 10 } }), // about 111 m
    make({ position: { lat: 56.01, lon: 10 } }), make(), // about 1.1 km
  ]);
  assert.deepEqual(spots.map((s) => s.catches.length), [2, 1]);
});

test('timeOfDay covers midnight', () => {
  assert.match(timeOfDay(new Date(2026, 1, 1, 23)), /Nacht/);
  assert.match(timeOfDay(new Date(2026, 1, 1, 3, 59)), /Nacht/);
  assert.match(timeOfDay(new Date(2026, 1, 1, 4)), /Morgen/);
});

test('buildStats counts, keeps the longest fish and skips missing data', () => {
  const s = buildStats([
    make({ lengthCm: 60 }), make({ lengthCm: 82 }), make({ bait: '' }),
    make({ bait: 'Wurm', weather: { tempC: 0, windMs: 3, pressureHpa: 1020, cloudPct: 0 } }),
  ]);
  assert.deepEqual(s.bait, [{ label: 'Blinker', count: 2, longest: 82 }, { label: 'Wurm', count: 1, longest: null }]);
  assert.equal(s.temp[0].label, 'unter 5 °C');
  assert.equal(s.wind[0].label, '3–7 m/s');
  assert.equal(s.pressure[0].label, 'ab 1020 hPa');
  assert.equal(s.cloud[0].label, 'klar');
});

test('backupReminder is due after 10 catches or 30 days', () => {
  const now = new Date('2026-06-10T08:00:00.000Z');
  assert.equal(backupReminder([], undefined, now).due, false);
  assert.equal(backupReminder([make()], undefined, now).due, false);
  assert.equal(backupReminder(Array.from({ length: 10 }, () => make()), undefined, now).due, true);
  assert.equal(backupReminder([make()], undefined, new Date('2026-07-02T08:00:00.000Z')).due, true);
  assert.equal(backupReminder([make()], '2026-06-02T00:00:00.000Z', new Date('2027-01-01')).due, false);
});

test('time and weather groups keep their natural order', () => {
  const at = (h) => make({ caughtAt: new Date(2026, 5, 1, h).toISOString(), weather: { tempC: h, windMs: null, pressureHpa: null, cloudPct: null } });
  const s = buildStats([at(20), at(20), at(6), at(12)]);
  assert.deepEqual(s.time.map((g) => g.label.split(' ')[0]), ['Morgen', 'Mittag', 'Abend']);
  assert.deepEqual(s.temp.map((g) => g.count), [1, 1, 2]);
});

test('headline only names a clear winner', () => {
  const night = (bait) => make({ bait, caughtAt: new Date(2026, 5, 1, 23).toISOString() });
  assert.equal(headline(buildStats([night('Wurm'), night('Wurm')])), null);
  assert.equal(headline(buildStats([night('Wurm'), night('Wurm'), night('Wurm')])), 'Die meisten Fänge hattest du in der Nacht und mit Wurm.');
  assert.equal(headline(buildStats([night('Wurm'), night('Fliege'), night('')])), 'Die meisten Fänge hattest du in der Nacht.');
});

test('lengthScale leaves room behind the longest fish', () => {
  assert.equal(lengthScale([]), 50);
  assert.equal(lengthScale([make({ lengthCm: 72.5 }), make()]), 100);
  assert.equal(lengthScale([make({ lengthCm: 120 })]), 160);
});
