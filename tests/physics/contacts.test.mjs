// contact events, damage routing, things that give way, sensors
import { shared, test, ok, near, pos, speed } from './lib.mjs';
const { P, run, LAYER, PS, ctx, dt } = await shared(); let hurt = []; const box = (h, p, o = {}) => P.add({ shape: { type: 'box', half: h }, pos: p, motion: 'static', surface: PS.concrete, ...o });
const ent = (kind, name) => ctx.ents.add({ kind, name, pos: [0, 0, 0], damage(d) { hurt.push({ who: name, ...d }); } }), gone = (...e) => { for (const x of e) ctx.ents.remove(x); }, car = (z, v, o = {}) => P.add({ shape: { type: 'box', half: [.9, .5, 2.1] }, pos: [.2, .7, z], mass: 1300, layer: LAYER.vehicle, vel: [0, 0, v], gravity: 0, surface: PS.metal, linDamp: 0, aero: 0, friction: 0, ...o });
const listen = min => { const l = []; const off = P.onContact(c => l.push({ ...c, point: [...c.point], normal: [...c.normal] }), min); return [l, off]; };

test('impulse of an impact equals the change of momentum', async note => {
  const [l, off] = listen(1), b = P.add({ shape: { type: 'sphere', r: .11 }, pos: [0, 5.11, 0], mass: 7.2, surface: PS.stone, restitution: 0 }); let v = 0, vb = 0; await run(1.3, () => { if (!l.length) v = -P.vel(b, [0, 0, 0])[1]; }); const c = l[0]; note('ball 7.2 kg, 5 m: impulse', c.impulse, 'N·s at', c.speed, 'm/s; m·v =', 7.2 * v); near(c.impulse, 7.2 * 9.9, 9, 'impulse'); near(c.speed, 9.9, .3, 'speed'); ok(Math.abs(c.normal[1]) > .99, 'normal'); P.remove(b);
  l.length = 0; const A = car(-10, 10, { pos: [0, .7, -10] }), B = car(10, -10, { pos: [0, .7, 10] }); await run(1.5); const sum = l.filter(c => c.ma > 1000 && c.mb > 1000).reduce((s, c) => s + c.impulse, 0), va = P.vel(A, [0, 0, 0])[2]; note('two cars head on at 2 × 36 km/h:', sum, 'N·s, speed after', va); near(sum, 1300 * (10 - va), 900, 'impulse of the crash'); off(); P.remove(A); P.remove(B);
});
test('a car hits a person: damage grows with speed², the car pays for it', async note => {
  let last = 0; for (const v of [3, 8, 14]) { hurt = []; const d = ent('player', 'driver'), c0 = ent('vehicle', 'car'), p = ent('ped', 'ped'), c = P.character({ radius: .3, height: 1.75, pos: [0, 0, 0], entity: p }), b = car(-4, v, { entity: c0 }); c0.driver = d; await run(3 / v + .1, () => c.move([0, 0, 0], dt)); const h = hurt.filter(x => x.who === 'ped'); note(`${v} m/s: damage`, h[0]?.amount, 'by', h[0]?.source?.name, h[0]?.weapon, '| car', speed(P, b)); ok(h.length === 1, `${h.length} damage events`); ok(h[0].amount > last && h[0].weapon === 'vehicle' && h[0].type === 'impact', 'damage'); near(h[0].dir[2], 1, .2, 'direction'); ok(speed(P, b) < v - .2, 'car keeps its speed'); last = h[0].amount; c.remove(); P.remove(b); gone(d, c0, p); }
});
test('stationary vehicle overlaps leave walkers and runners unhurt', async note => {
  const previous = ctx.player;
  try {
    // Drive a real Jolt character proxy through the last 33 cm of an
    // overlap in a single tick. The visible actor is walking or running.
    for (const [name, speed, mode, incoming, damage, spin = 0] of [
      ['standing', 0, 'foot', 0, false], ['sprint', 6.3, 'foot', 0, false],
      ['walking pedestrian', 1.5, null, 0, false],
      ['thrown', 12, 'foot', 0, true], ['gliding', 0, 'glide', 0, true],
      ['moving car', 0, 'foot', 10, true], ['spinning car', 0, 'foot', 0, true, 6]
    ]) {
      hurt = [];
      const p = ent(mode ? 'player' : 'ped', name), vehicle = ent('vehicle', 'car');
      ctx.player = mode ? { ent: p, mode } : previous;
      p.vel = [0, 0, -speed];
      // A moving body can precede the corresponding entity update by a tick.
      vehicle.vel = [0, 0, 0];
      const b = car(0, incoming, { entity: vehicle, pos: [0, .7, 0], angVel: [0, spin, 0] });
      const c = P.character({ radius: .3, height: 1.75, pos: spin ? [1.27, 0, 1.65] : [0, 0, 2.48], entity: p });
      const [contacts, off] = listen(30);
      if (!incoming && !spin) P.moveKinematic(c.body, [0, .02, 2.48 - dt * 20], [0, 0, 0, 1], dt);
      await run(.12);
      off(); c.remove(); P.remove(b); gone(p, vehicle);
      ok(contacts.some(h => h.speed > 8 && (h.a === b || h.b === b)), name + ' had a real contact');
      ok(damage ? hurt.some(h => h.who === name && h.amount > 15) : hurt.length === 0, name + ' damage');
      note(name, hurt[0]?.amount ?? 0);
    }
  } finally { ctx.player = previous; }
});
test('a ragdoll thrown into a parked vehicle still takes impact damage', async () => {
  hurt = [];
  const person = ent('ped', 'ragdoll'), vehicle = ent('vehicle', 'car');
  person.vel = vehicle.vel = [0, 0, 0];
  const carBody = car(0, 0, { entity: vehicle, pos: [0, .7, 0] });
  const body = P.add({ shape: { type: 'sphere', r: .22 }, pos: [0, .7, 2.6],
    layer: LAYER.ragdoll, mass: 20, gravity: 0, vel: [0, 0, -10], entity: person, surface: PS.flesh });
  await run(.18);
  P.remove(body); P.remove(carBody); gone(person, vehicle);
  ok(hurt.some(h => h.who === 'ragdoll' && h.amount > 10), 'ragdoll hit');
});
test('thrown brick hurts and names the thrower; a bottle hurts less; props get damage; falls hurt', async note => {
  const r = {}; for (const [n, sh, m, v, s] of [['brick', { type: 'box', half: [.1, .035, .05] }, 2.6, 14, PS.brick], ['bottle', { type: 'cylinder', h: .12, r: .035 }, .5, 12, PS.glass], ['paper ball', { type: 'sphere', r: .04 }, .01, 12, PS.paper]]) { hurt = []; const w = ent('player', 'thrower'), p = ent('ped', 'ped'), c = P.character({ radius: .3, height: 1.75, pos: [0, 0, 0], entity: p }), b = P.add({ shape: sh, pos: [0, 1.4, -3], mass: m, layer: LAYER.debris, vel: [0, 1, v], owner: w, surface: s }); await run(.6, () => c.move([0, 0, 0], dt)); const h = hurt.find(x => x.who === 'ped'); r[n] = h?.amount ?? 0; if (h) ok(h.source === w, 'source'); c.remove(); P.remove(b); gone(w, p); } note(r); ok(r.brick > 15 && r.bottle > 1 && r.bottle < r.brick && r['paper ball'] === 0, 'amounts');
  hurt = []; const v = ent('prop', 'vase'), b = P.add({ shape: { type: 'cylinder', h: .2, r: .12 }, pos: [0, 9, 0], mass: 4, entity: v, surface: PS.ceramic }); await run(2); ok(hurt.some(h => h.who === 'vase' && h.amount > 50), 'vase survived 9 m'); note('vase', hurt[0].amount); P.remove(b); gone(v);
});
test('breakImpulse lamp and brick wall with breaker: the car goes on with the rest of its speed', async note => {
  const [l, off] = listen(100), lamp = P.add({ shape: { type: 'cylinder', h: 3, r: .08 }, pos: [.2, 3, 0], motion: 'static', surface: PS.metal, breakImpulse: 2500 }); let b = car(-6, 14); await run(1); note('lamp 2500 N·s: car 14 →', speed(P, b)); near(speed(P, b), 14 - 2500 / 1300, .4, 'after the lamp'); ok(l.some(c => c.broke && c.broken === lamp), 'no broke event'); P.remove(b); P.remove(lamp); l.length = 0;
  const wall = box([3, 1.5, .1], [0, 1.5, 0], { surface: PS.brick }); let asked = 0; P.breaker(c => { asked++; return c.sa === PS.brick || c.sb === PS.brick ? 6000 : Infinity; }, 600); b = car(-5, 3); await run(1.5); ok(pos(P, b).p[2] < -2, '3 m/s must not break the wall'); P.remove(b); b = car(-5, 14); await run(1); note('wall 6000 N·s: car 14 →', speed(P, b), 'asked', asked); near(speed(P, b), 14 - 6000 / 1300, .5, 'after the wall'); for (const first of [true, false]) { const x = first ? 40 : 60, mk = () => box([3, 1.5, .1], [x, 1.5, 0], { surface: PS.brick }), go = () => car(-5, 14, { pos: [x, .7, -5] }); let c, w; if (first) { c = go(); w = mk(); } else { w = mk(); c = go(); } await run(1); note(first ? 'car made first:' : 'wall made first:', speed(P, c), 'order', Math.sign((c & 0x7fffff) - (w & 0x7fffff))); near(speed(P, c), 14 - 6000 / 1300, .5, 'order of the bodies matters'); P.remove(c); P.remove(w); } ok(l.some(c => c.broke && c.broken === wall), 'no broke event'); P.breaker(null); P.remove(b); P.remove(wall); off();
});
test('ghost: a hole for rays, bodies and people that closes again', async () => {
  const wall = box([3, 1.5, .1], [0, 1.5, 0]); await run(.1); P.ghost([0, 1, 0], [.6, 1.1, .4], null, 1); const c = P.character({ radius: .3, height: 1.75, pos: [0, 0, -2] }), b = P.add({ shape: { type: 'sphere', r: .2 }, pos: [0, 1, -3], vel: [0, 0, 8], mass: 5, gravity: 0 }); ok(!P.raycast([0, 1, -5], [0, 0, 1], 10, LAYER.world) && P.raycast([1, 1, -5], [0, 0, 1], 10, LAYER.world), 'rays'); await run(.9, () => c.move([0, 0, 4], dt)); ok(pos(P, b).p[2] > .5 && c.pos[2] > 1, 'bodies'); await run(.5); ok(P.raycast([0, 1, -5], [0, 0, 1], 10, LAYER.world), 'still open'); c.remove(); P.remove(b); P.remove(wall);
});
test('triggers, scrapes, silent bodies', async note => {
  const s = P.add({ shape: { type: 'box', half: [1, 1, 1] }, pos: [30, 1, 0], motion: 'static', sensor: true, layer: LAYER.sensor }), e = ent('player', 'me'); let n = [], sc = []; P.onTrigger(s, (o, w) => n.push(w?.name ?? 'body')); const c = P.character({ radius: .3, height: 1.7, pos: [30, 0, -4], entity: e }); await run(2, () => c.move([0, 0, 3], dt)); const q = P.add({ shape: { type: 'sphere', r: .2 }, pos: [30, 3, 0], mass: 1 }); await run(1); ok(n.length === 2 && n[0] === 'me' && n[1] === 'body', 'triggers ' + n); c.remove(); P.remove(q); P.remove(s); gone(e);
  const off = P.onScrape(x => sc.push({ v: x.speed, f: x.force })); const b = P.add({ shape: { type: 'box', half: [.5, .3, .5] }, pos: [0, .3, 0], mass: 300, vel: [9, 0, 0], surface: PS.metal }); await run(1.5); note('scrapes', sc.length, sc[0]); ok(sc.length > 2 && sc[0].v > 5 && sc[0].f > 300, 'no scrape'); off(); P.remove(b); const [l, of2] = listen(.5), d = P.add({ shape: { type: 'sphere', r: .2 }, pos: [0, 3, 0], mass: 5, silent: true }); await run(1); ok(l.length === 0, 'silent body speaks'); of2(); P.remove(d);
});
