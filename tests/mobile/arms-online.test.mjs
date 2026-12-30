import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
// What others see in your hand: the ninth number of a pose, old and new players and relays together.
// Run: node tests/mobile/arms-online.test.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '../..'), tmp = mkdtempSync(tmpdir()+'/garua-arms-online-test-');
const load = async (entry, name) => { const r = await build({ entryPoints: [resolve(root, entry)], bundle: true, write: false, format: 'esm', platform: 'neutral', mainFields: ['module', 'main'] }); writeFileSync(`${tmp}/${name}.mjs`, r.outputFiles[0].text); return import(pathToFileURL(`${tmp}/${name}.mjs`).href); };
const net = await load('src/online/protocol.ts', 'net'), { Salas } = await load('server/salas/worker.ts', 'worker'); rmSync(tmp, { recursive: true });
let done = 0; const test = async (name, f) => { await f(); done++; console.log('PASS ' + name); };

await test('online: nine numbers only between those who know them', () => {
  const pose = { x: 1, y: 2, z: 3, yaw: 0, kind: 'foot', lead: 'teo', speed: 0, action: 'idle' };
  for (const weapon of ['fists', 'bat', 'stun', 'pistol']) for (const stance of ['free', 'ready', 'reload', 'aim']) for (let shots = 0; shots < 4; shots++) { const p = net.encodePose({ ...pose, gear: { weapon, stance, shots } }, true); assert(net.validPose(p, true)); const g = net.decodePose(p).gear; if (weapon === 'fists') assert.equal(g.weapon, 'fists'); else assert.deepEqual(g, { weapon, stance, shots }); }
  assert.equal(net.encodePose({ ...pose, gear: { weapon: 'bat', stance: 'free', shots: 0 } }).length, 8); assert(!net.validPose([1, 2, 3, 0, 0, 0, 0, 0, 3])); for (const bad of [64, -1, 1.5, '3', null]) assert(!net.validPose([1, 2, 3, 0, 0, 0, 0, 0, bad], true));
  class Socket { readyState = 1; sent = []; send(s) { this.sent.push(JSON.parse(s)); } close(c, r) { this.readyState = 3; this.closed = r; } serializeAttachment(a) { this.a = structuredClone(a); } deserializeAttachment() { return this.a; } accept() {} }
  globalThis.WebSocketPair = class { constructor() { this[0] = new Socket(); this[1] = new Socket(); } }; const R = globalThis.Response; globalThis.Response = class extends R { constructor(b, i) { super(i?.status === 101 ? null : b, i?.status === 101 ? { status: 200 } : i); } };
  const sockets = [], hall = new Salas({ getWebSockets: () => [], acceptWebSocket: s => sockets.push(s), storage: { sql: { exec: () => ({ toArray: () => [] }) } } });
  const enter = (room, extra) => { hall.fetch(new Request('https://x/v1/sala?room=' + room + extra)); return sockets.at(-1); };
  const a = enter('new', '&gear=1'), code = a.sent[0][2]; assert.deepEqual(a.sent[0].slice(3), [false, 1]); const old = enter(code, ''), b = enter(code, '&gear=1');
  const nine = net.encodePose({ ...pose, gear: { weapon: 'pistol', stance: 'ready', shots: 2 } }, true); hall.webSocketMessage(a, JSON.stringify(['p', nine]));
  assert.equal(b.sent.at(-1)[2].length, 9); assert.deepEqual(old.sent.at(-1), ['p', 1, nine.slice(0, 8)]); assert(!a.closed);
  hall.webSocketMessage(old, JSON.stringify(['p', nine.slice(0, 8)])); assert.equal(a.sent.at(-1)[2].length, 8); assert(net.validPose(a.sent.at(-1)[2], true));
  const late = enter(code, ''); assert(late.sent.filter(m => m[0] === 'p').every(m => m[2].length === 8), 'a late old player too'); const late2 = enter(code, '&gear=1'); assert(late2.sent.some(m => m[0] === 'p' && m[2].length === 9));
  hall.webSocketMessage(late, JSON.stringify(['p', nine])); assert.equal(late.closed, 'invalid', 'who did not say so is held to the old rule'); globalThis.Response = R;
});
await test('online: putting away and drawing are not shots', () => {
  const pose = { x: 1, y: 2, z: 3, yaw: 0, kind: 'foot', lead: 'teo', speed: 0, action: 'idle' }, over = gear => net.decodePose(net.encodePose({ ...pose, gear }, true)).gear, g = (weapon, shots) => ({ weapon, stance: 'free', shots });
  const way = [g('fists', 0), g('pistol', 0), g('pistol', 1), g('pistol', 1), g('fists', 1), g('pistol', 1), g('pistol', 3), g('pistol', 4), undefined, g('bat', 4), g('bat', 5), g('fists', 5), g('bat', 5)].map(over); let last; const seen = way.map(n => { const s = net.newShots(last, n); last = n; return s; });
  assert.deepEqual(seen, [0, 0, 1, 0, 0, 0, 2, 1, 0, 0, 1, 0, 0]);
});
console.log(done + ' checks passed');
