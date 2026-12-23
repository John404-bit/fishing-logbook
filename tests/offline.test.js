import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const listed = [...readFileSync(new URL('sw.js', root), 'utf8').split('];')[0].matchAll(/'([^']+\.\w+)'/g)].map((m) => m[1]);

test('every file in the offline list exists', () => {
  for (const file of listed) assert.ok(existsSync(new URL(file, root)), file);
});

test('every module is in the offline list', () => {
  for (const file of readdirSync(new URL('js/', root))) assert.ok(listed.includes(`js/${file}`), file);
});
