import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { brandSource, check, letters, logoPath, readConfig } from './brand.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const base = { name: 'Mi Lima 2', source: 'https://example.org/mi-lima' };
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('the settings file is valid and names no server', () => {
  const c = readConfig(root);
  assert.equal(c.roomServer, '');
});
test('a new name reaches the menus and removes the original logo', () => {
  const c = check(base, root);
  assert.ok(c.own);
  assert.ok(!brandSource(read('src/taller/studio.ts'), 'src/taller/studio.ts', c).includes('GARÚA'));
  const logo = brandSource(read('src/ui/logo.ts'), 'src/ui/logo.ts', c);
  assert.ok(logo.includes('Mi Lima 2') && logo.includes(c.logoPath) && !logo.includes('M207 -17C'));
  // Credits keep the original name.
  assert.ok(brandSource('GARÚA', 'src/game/live/rock/real.ts', c) === 'GARÚA');
});
test('the original name changes nothing', () => {
  const c = check({ name: 'GARÚA' }, root), s = read('src/ui/logo.ts');
  assert.equal(brandSource(s, 'src/ui/logo.ts', c), s);
});
test('bad settings are refused', () => {
  for (const extra of [{ name: "a'b" }, { name: '' }, { name: '${x}' }, { roomServer: 'https://rooms.example.org' }, { roomServer: 'wss:' + '//u:p@rooms.example.org' },
    { roomServer: 'wss:' + '//rooms.example.org/path' }, { site: 'example.org' }, { logo: '../x.svg' }, { logo: 'missing.svg' }, { other: 'x' }])
    assert.throws(() => check({ ...base, ...extra }, root), /game\.config\.json/);
  assert.equal(check({ ...base, roomServer: 'wss:' + '//rooms.example.org' }, root).roomServer, 'wss:' + '//rooms.example.org');
});
test('logos', () => {
  assert.equal(logoPath('<svg viewBox="0 0 370 120"><path fill="red" d="M0 0h9v9z"/></svg>'), 'M0 0h9v9z');
  assert.throws(() => logoPath('<svg viewBox="0 0 10 10"><path d="M0 0z"/></svg>'));
  assert.throws(() => logoPath('<svg viewBox="0 0 370 120"><path d="M0 0z&quot;"/></svg>'));
  assert.match(letters('Ñusta', 370, 120), /^M[\d.]+ [\d.]+h/);
  assert.throws(() => letters('東京', 370, 120), /logo file/);
});
test('the source has no official service address', () => {
  const list = fs.readdirSync(path.join(root, 'src'), { recursive: true }).filter(n => /\.(ts|js|json|css|wgsl)$/.test(n));
  for (const n of list) assert.doesNotMatch(read('src/' + n), new RegExp('[.]workers' + '[.]dev'), n);
});
