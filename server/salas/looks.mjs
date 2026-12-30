/** Looks in a room: two new clients, an old client, an old server. node server/salas/looks.mjs [old] */
import assert from 'node:assert/strict'; import { setTimeout as delay } from 'node:timers/promises';
const base = 'ws://127.0.0.1:8791', old = process.argv[2] === 'old', origin = 'http://127.0.0.1:5386', open = [];
async function connect(code, look) {
  const ws = new WebSocket(base + '/v1/sala?room=' + code + (look === undefined ? '' : '&look=' + encodeURIComponent(typeof look === 'string' ? look : JSON.stringify(look))), { headers: { origin } }); open.push(ws); const log = []; let wake;
  ws.addEventListener('message', e => { log.push(JSON.parse(e.data)); wake?.(); }); ws.addEventListener('close', e => { log.push(['closed', e.code, e.reason]); wake?.(); });
  const next = (op, ms = 4000) => new Promise((ok, no) => { const t = setTimeout(() => { wake = null; no(new Error('no ' + op + ' in ' + JSON.stringify(log))); }, ms); wake = () => { const i = log.findIndex(x => x[0] === op); if (i < 0) return; clearTimeout(t); wake = null; ok(log.splice(i, 1)[0]); }; wake(); });
  const hello = await next('hello'); await delay(120); return { ws, id: hello[1], code: hello[2], log, next, ops: () => log.map(x => x[0]), say: (...m) => ws.send(JSON.stringify(m)) };
}
const A = ['f_adult_09', 'miel', 'propio', '#7d1f2b', '', '', 1, -1, 'Doña Rosa'], B = ['m_adult_13', 'propio', 't4', '', '', '', 0, 2, 'Beto'];
try {
  const a = await connect('new', A), b = await connect(a.code, B); let n = 0;
  if (old) { assert.deepEqual([...a.log, ...b.log].filter(x => x[0] === 'look'), []); assert(b.id === 2); console.log('PASS old server: both get in, nobody hears of a look'); process.exit(0); }
  const at = (c, op) => c.log.findIndex(x => x[0] === op && (op !== 'roll' || x[2].length === 2));
  assert.deepEqual(a.log.find(x => x[0] === 'look'), ['look', 2, B]); assert(at(a, 'look') < at(a, 'roll'), 'name before the arrival'); assert.deepEqual(b.log.find(x => x[0] === 'look'), ['look', 1, A]); assert(at(b, 'look') < at(b, 'roll')); n++;
  // while playing nothing about looks is sent
  a.log.length = b.log.length = 0; for (let i = 0; i < 12; i++) { a.say('p', [i, 800, 5, 0, 0, 0, 14, 0]); b.say('p', [i, 800, 9, 0, 0, 1, 14, 0]); await delay(100); } assert(a.ops().length > 6 && a.ops().every(x => x === 'p')); assert(b.ops().every(x => x === 'p')); n++;
  // an old client: no look of its own; it is told about the others with a word it does not know, and plays on
  const o = await connect(a.code); assert.equal(o.log.filter(x => x[0] === 'look').length, 2); assert(!a.log.some(x => x[0] === 'look')); assert.deepEqual(a.log.findLast(x => x[0] === 'roll')[2], [1, 2, 3]); n++;
  // every field is checked
  const bad = { 'not json': '{[', object: { body: 'x' }, short: A.slice(0, 8), police: ['m_police_01', ...A.slice(1)], fire: ['m_fire_01', ...A.slice(1)], proto: ['__proto__', ...A.slice(1)], child: ['m_child', ...A.slice(1)], colour: [...A.slice(0, 3), 'red;}', ...A.slice(4)], size: [...A.slice(0, 6), 9, 0, 'X'], build: [...A.slice(0, 7), .5, 'X'], hair: ['f_adult_09', '<b>', ...A.slice(2)], long: [...A.slice(0, 8), 'x'.repeat(600)] };
  for (const [k, v] of Object.entries(bad)) { a.log.length = 0; const c = await connect(a.code, v); assert(!a.log.some(x => x[0] === 'look'), k); assert(a.log.some(x => x[0] === 'roll'), k); c.ws.close(); await delay(60); n++; }
  for (const [v, w] of [['<img src=x>', 'img srcx'], ['Policía', ''], ['P0L1CIA', ''], ['Sereno Luis', ''], ['Serenazgo', ''], ['Admin', ''], ['Cóndor', ''], ['condor', ''], ['a\u202eb\u200bc', 'abc'], ['🚔🚔', ''], ['Maricón', 'Causa'], ['P.u.t.4', 'Causa'], ['@juanito', 'Causa'], ['mi.web.pe', 'Causa'], ['Luis 987654321', 'Causa'], ['Conchasumare', 'Conchasumare'], ['Mari Condori', 'Mari Condori'], ['Ro\nsa\u200b', 'Rosa'], ['Serena', ''], ['Ñusta', 'Ñusta'], ['  José   Luis ', 'José Luis'], ['x'.repeat(40), 'x'.repeat(18)]]) { a.log.length = 0; const c = await connect(a.code, [...A.slice(0, 8), v]); assert.equal(a.log.find(x => x[0] === 'look')[2][8], w, v); c.ws.close(); await delay(60); n++; }
  // the place of somebody who left has no look any more
  b.ws.close(); await delay(150); const d = await connect(a.code); assert.equal(d.id, 2); assert.deepEqual(d.log.filter(x => x[0] === 'look').map(x => x[1]), [1]); n++;
  // eight people: the newcomer hears seven looks, all of it fits in the limits of an old client
  o.ws.close(); d.ws.close(); await delay(120); const all = []; for (let i = 0; i < 7; i++) all.push(await connect(a.code, B)); const last = all.at(-1); assert.equal(last.log.filter(x => x[0] === 'look').length, 7); assert(last.log.every(x => JSON.stringify(x).length < 1024)); n++;
  console.log('PASS', n, 'checks of looks');
} catch (e) { console.log('FAIL', e.stack.slice(0, 700)); process.exitCode = 1; } finally { for (const w of open) w.close(); }
