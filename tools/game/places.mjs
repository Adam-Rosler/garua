// Picks and checks every fixed place of the story and the activities from the real city data → src/game/story/places.json
// Entry: { p:[x,y,z], yaw, b?: building id, lm?+nav?: landmark anchor that wins at run time when it exists, … }. Yaw = direction somebody standing there looks (cars: driving direction).
import fs from 'node:fs'; import path from 'node:path'; import * as G from './geo.mjs';
const { r1 } = G; const out = {}, warn = []; const FILE = path.join(G.ROOT, 'src/game/story/places.json'), old = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};
/** street furniture the game needs. When the city data has it, we use it where it stands; otherwise the game puts its own there (src/game/fixtures.ts), at the last known place or the nearest free one */
const free = (x, z, r = 1.5) => { for (let d = 0; d < 9; d += .6) for (let a = 0; a < 6.28; a += d ? .6 / d : 9) { const X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (!G.props(X, Z, r, /./).some(p => !/manhole|storm_drain|tree_grate/.test(p.m))) return [X, Z]; } return [x, z]; };
const thing = (id, model, x, z, yaw, r = 12) => { const p = G.props(x, z, r, new RegExp('^' + model + '$'))[0]; if (p) return put(id, p.pos, p.yaw, { m: model }); const o = old[id]?.own ? [old[id].p[0], old[id].p[2]] : free(x, z); warn.push(`${id}: no ${model} in the city data, the game places its own`); return put(id, [o[0], NaN, o[1]], yaw, { m: model, own: 1 }); };
const put = (id, p, yaw = 0, x = {}) => { if (out[id]) warn.push('duplicate ' + id); let q = [p[0], Number.isFinite(p[1]) ? p[1] : G.y(p[0], p[2]), p[2]]; const A = x.lm && x.nav ? anc(x.lm, x.nav) : null; if (A) { q = A.pos; yaw = A.yaw; } out[id] = { p: r1(q), yaw: Math.round(Math.atan2(Math.sin(yaw), Math.cos(yaw)) * 1000) / 1000, ...x }; return out[id]; };
/** first anchor of a list a|b|c that exists */ const anc = (lm, nav) => { for (const n of nav.split('|')) { const a = G.anchor(lm, n); if (a) return a; } return null; };
const at = (x, z, yaw = 0, o) => [[x, G.y(x, z), z], yaw, o]; const deg = d => d * Math.PI / 180;
/** where a car stands at the right-hand kerb next to x,z */
const kerb = (id, x, z, o = {}) => { const l = G.lane(x, z, o); if (!l) { warn.push('no lane ' + id); return; } const R = [-Math.cos(l.yaw), Math.sin(l.yaw)], right = (l.n - 1 - l.idx) * l.w, k = right + l.w / 2 - 1.05 + (o.out ?? 0), f = o.f ?? 0; const p = [l.pos[0] + R[0] * k + Math.sin(l.yaw) * f, l.pos[1], l.pos[2] + R[1] * k + Math.cos(l.yaw) * f]; if (l.d > 30) warn.push(`${id}: kerb ${l.d.toFixed(0)} m away (${l.name})`); return put(id, p, l.yaw, { street: l.name }); };
/** the open city has no house numbers */ const address = B => [B.street, B.num].filter(Boolean).join(' ');
/** a building by its id, or, after the ids have changed, the one that stands where the place was */ const bld = (id, b) => { const o = old[id], q = o && (o.roof ? [o.p[0], o.p[2]] : [o.p[0] + Math.sin(o.yaw) * 3.2, o.p[2] + Math.cos(o.yaw) * 3.2]); return G.byId(b) ?? (q ? G.inside(...q) : null); };
const door = (id, b, sh, out_ = 1.6) => { const B = typeof b === 'string' ? bld(id, b) : b; if (!B) { warn.push('no building ' + b); return; } const s = sh ? (B.shops ?? []).find(q => sh.test(q.cat) || sh.test(q.name)) : null; const d = s ? G.shopDoor(B, s, out_) : G.door(B, out_); return put(id, d.pos, d.yaw, { b: B.id, name: s?.name ?? B.name ?? address(B), ...(s ? { cat: s.cat, open: s.open } : {}) }); };
// Match CityPass.y0 exactly. A sloped pavement at the entrance can be
// several steps below the foundation that actually supports the roof.
const foundations = new Map();
if (fs.existsSync(path.join(G.ROOT, 'public/data/city/city.gbin'))) {
  const { meta, a } = G.gbin('city/city.gbin'), ids = meta.ids.split(' ');
  const data = new Float32Array(a.bld.buffer, a.bld.byteOffset, a.bld.length), stride = data.length / ids.length;
  ids.forEach((id, i) => { if (id !== '+') foundations.set(id, data[i * stride + 1]); });
}
/** standing on the roof slab of a building, clear of its huts and tanks.
 * tests/game/roofs.test.ts stands on every one of these in the real city. */
const roof = (id, b, x, z, yaw, slab) => { // slab: height of a lower part of the roof
  const B = G.byId(b);
  if (!B || G.inside(x, z)?.id !== b) throw Error(`${id} is not on ${b}: pick another mark for this city`);
  const y = foundations.get(b) ?? G.door(B, .5)?.pos[1] ?? G.y(x, z);
  return put(id, [x, slab ?? y + B.h, z], yaw, { b, roof: 1 });
};

// ---- Parque Kennedy and centre
// A surveyed cart stays put. The story's movable one needs the whole stall, both
// standing positions and the two shoulder cameras clear, even after a tree rebake.
{
  const model = 'cart_emoliente', found = G.props(-157.29, -55.29, 12, /^cart_emoliente$/)[0];
  const yaw = found?.yaw ?? -2.164, sin = Math.sin(yaw), cos = Math.cos(yaw);
  const mark = (x, z, f, r = 0) => [x + sin * f - cos * r, z + cos * f + sin * r];
  const open = ([x, z], r) => !G.inside(x, z) && !G.props(x, z, r, /./).some(p => !/manhole|storm_drain|tree_grate|fallen_leaves|flower_patch|grass_clump/.test(p.m));
  const stall = () => {
    if (found) return [found.pos[0], found.pos[2]];
    for (const offset of [0, .6, -.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4, 3, -3, 4, -4]) {
      for (const depth of [0, .45, -.45, .9, -.9]) {
        const [x, z] = mark(-161.6, -56.6, depth, offset);
        if (open([x, z], 1.65) && [-1.03, 1.17].every(f => open(mark(x, z, f), 1.35) && open(mark(x, z, f * 1.6), 1.1))) return [x, z];
      }
    }
    throw new Error('No clear spot on the sidewalk for Don Wili and Maca');
  };
  const [x, z] = stall(), walk = G.walk(x, z, { types: ['sidewalk'] });
  const rise = walk && walk.d < 6 ? Math.max(0, Math.min(.3, walk.pos[1] - G.y(walk.pos[0], walk.pos[2]))) : 0;
  const onWalk = ([a, b]) => [a, G.y(a, b) + rise, b];
  put('wili_cart', found?.pos ?? onWalk([x, z]), yaw, found ? { m: model } : { m: model, own: 1 });
  put('wili', onWalk(mark(x, z, -1.03)), yaw);
  put('wili_front', onWalk(mark(x, z, 1.17, .03)), yaw + Math.PI);
}
kerb('wili_taxi', -157, -55, { f: 7.5 }); put('m01_rolando', ...at(-181, -32, 2.4)); put('kennedy', ...at(-60, -10, -1.2));
door('hostel', 'bxrvzgml'); kerb('hostel_kerb', -192, -14); door('radio', 'bvovhnmz'); kerb('radio_kerb', ...(d => [d.pos[0], d.pos[2]])(G.door(bld('radio', 'bvovhnmz'))));
// The terrace of the lower wing, in front of the street.
// Marks on roofs and in front gardens are chosen by hand for each city.
const SURVEY = !!G.byId('bxrvzgml')?.num, mark2 = (survey, open) => SURVEY ? survey : open;
roof('radio_roof', 'bvovhnmz', ...mark2([69, 20.6, 1.6], [68.65, 11.81, 1.6]));
roof('radio_gen', 'bvovhnmz', ...mark2([64.3, 19.4, -1.5], [63.65, 9.81, -1.5]));
roof('radio_access', 'bvovhnmz', ...mark2([73.2, 21.2, -1.75], [72.15, 11.31, -1.75]));
// the way over the roofs: hostel → neighbour → neighbour → Hostal Las Acacias → corner shops → Diagonal
roof('roof0', 'bxrvzgml', -194.5, -22.9, 2.72); roof('roof1', 'bwmt6bh2', -189.32, -34.47, mark2([-3.01], [-2.81])[0]);
roof('roof2', 'bzy3qhy3', ...mark2([-191.5, -51.5, 2.84], [-195.39, -52.09, 2.27])); roof('roof2b', 'bzy3qhy3', ...mark2([-188.8, -60.2, 2.85], [-180, -65, 2.65]));
roof('roof3', 'bp3x6qkx', ...mark2([-184.5, -74.6, 2.36], [-173.16, -77.77, 3.12])); roof('roof4', 'bdmw8vy7', ...mark2([-161.2, -98.2, 2.37, 93.3], [-172.74, -93.33, 2.11])); // The service stair opens onto the footway behind the parking bays.
put('roof_end', ...at(-156.6, -102.9, 1.77)); kerb('roof_kerb', -152, -104);
// Cines Farallón can share the block with apartments after a footprint merge.
const cinema = G.near(-83, -232, 300).find(b => b.shops?.some(s => s.cat === 'cinema' && s.name === 'Cines Farallón'));
door('cinema_pardo', cinema ?? 'b3livau2', /cinema/); door('gym', 'b5k2slxn', /gym/); door('bank', 'bh65cgum', /bank/);
// ---- Santa Cruz
door('bodega', 'b7x5vb1i', /convenience/, 1.5); kerb('bodega_kerb', -1593, -669, { f: 0 }); door('ferreteria', 'b9fko7eo', /hardware/); // She comes to the street gate. Her front garden is planted up to the door.
put('zoila', mark2([-1450.55, NaN, -813.41], [-1459.93, NaN, -801.3]), -2.36, { b: 'bzvvkrf3', name: address(bld('zoila', 'bzvvkrf3')) }); kerb('zoila_kerb', ...(d => [d.pos[0], d.pos[2]])(G.door(bld('zoila', 'bzvvkrf3')))); door('dentist', 'bhuj3bbp', /dentist/); kerb('dentist_kerb', -1876, -634); door('picanteria', 'bedgnoeu', /regional/); kerb('picanteria_kerb', -352.7, -963); door('comisaria', 'bte41b7k'); kerb('comisaria_kerb', 109.9, -762);
// Stage the conversation on the level apron outside the workshop.
door('wash', 'bdzibmky', /El Chato|^carwash$/, 2.2); kerb('wash_kerb', -1324, -558); put('wash_yard', ...at(-1325.5, -556.6, 3.1)); 
// ---- malecón and lighthouse, cliff, beach
put('launch', [-942, 71.3, 481.8], -.913, { lm: 'parapuerto', nav: 'launch' }); put('para_ramp', ...at(-933, 492, -.913, { lm: 'parapuerto', nav: 'ramp' })); put('para_pilot', ...at(-938, 488, -.913, { lm: 'parapuerto', nav: 'pilot1' })); put('para_client', ...at(-934, 491, -.913, { lm: 'parapuerto', nav: 'pilot3' })); put('para_kiosk', ...at(-908, 487, 1.98, { lm: 'parapuerto', nav: 'kiosk' })); put('para_walk', ...at(-915, 508, -.913, { lm: 'parapuerto', nav: 'malecon' })); kerb('para_kerb', -900, 520); put('para_landing', ...at(-928, 480, 1.6));
put('faro_door', [-1232.6, 69.2, 256.5], 2.42, { lm: 'faro_marina', nav: 'door' }); put('faro_top', [-1232, 85.7, 257.2], 2.42, { lm: 'faro_marina', nav: 'gallery' }); kerb('faro_kerb', -1180, 200);
put('villena', [-738, 71.4, 675.6], .56, { lm: 'puente_villena', nav: 's7' }); put('marea', [-834, 71, 606], 0, { lm: 'parque_marea', nav: 'stair_t|m0' }); kerb('marea_kerb', -800, 600);
kerb('beach_kerb', -790, 872, { yaw: .68 }); put('sail', ...at(-803, 903, 2.2)); put('helmet', ...at(-796, 910.5, 1.2)); put('prints', ...at(-789, 899, .5)); put('prints_end', ...at(-778, 893.5, .7));
// On the sand, beyond the changing rooms and lockers.
put('evidence', ...at(-800, 894.5, 2.2)); put('cusi', ...at(-801.5, 893, Math.PI / 4)); put('boards', ...at(-814, 884, 1)); put('caseta', ...at(-812, 868, 2.4)); put('tello0', ...at(-795, 896.5, Math.atan2(6, -.5))); put('police_car', ...at(-783, 884, .75)); put('crowd0', ...at(-789, 896, -2.3));
put('tunnel_mouth', ...at(-699.6, 929.9, -.927, { lm: 'tunel_acantilado', nav: 'mouth' })); 
// ---- pier (deck 4.6 m above the sea, runs south-west)
const deck = (x, z, y = 4.6) => { const c = Math.cos(-.587448), n = Math.sin(-.587448); return [-731 + x * c + z * n, y, 1022 - x * n + z * c]; }, dy = a => Math.round((a - .587448) * 1000) / 1000; put('pier_gate', deck(3.1, -19, 4.26), dy(0), { lm: 'muelle_trastienda', nav: 'orilla' }); put('pier_valet', ...at(-716, 1003, 2.5)); put('pier_mid', deck(-26.5, 80.6), dy(Math.PI), { lm: 'muelle_trastienda', nav: 'terraza_s' }); put('pier_end', deck(2.6, 112), dy(0), { lm: 'muelle_trastienda', nav: 'punta' }); put('pier_ladder', deck(4.6, 110), dy(Math.PI / 2)); [[5.1, 40, 1], [5.1, 76, 1], [5.1, 104, 1], [.4, 56, -1]].forEach(([x, z, s], i) => put('fish' + (i + 1), deck(x, z), dy(s * Math.PI / 2))); kerb('pier_kerb', -712, 990);
// ---- homes, market, tower …
kerb('market_kerb', 361, -371); put('market', ...at(361.5, -371.5, -1.37, { lm: 'mercado_central', nav: 'door_a|calle_front_0' })); put('tower', ...at(-139, 1010, 0, { lm: 'farallon_tower', nav: 'street|calle' })); kerb('tower_kerb', -139, 1008); put('plaza', ...at(-152, 1101, 0, { lm: 'farallon_plaza', nav: 'street' })); kerb('plaza_kerb', -150, 1078);
put('huaca_door', ...at(-497, -1118.5, Math.PI, { lm: 'huaca_pucllana', nav: 'museo' })); put('huaca_adobes', [-534.7, 95.8, -1177.2], 1.4, { lm: 'huaca_pucllana', nav: 'a7' }); put('huaca_exit', [-529.5, 91.9, -1088.8], .8, { lm: 'huaca_pucllana', nav: 'b21' }); kerb('huaca_kerb', -497, -1074); kerb('huaca_back', -552, -988, { yaw: 2.2 });
// the second gate in the cliff, in sight of the lighthouse (loading place of the water trucks)
const DG = -.785; put('drain_gate', ...at(-1070.6, 451.6, DG));
put('drain_truck1', ...at(-1076.5, 446, .835)); put('drain_truck2', ...at(-1084.1, 441, .835)); put('drain_pumps', ...at(-1066.5, 455.5, DG)); put('drain_man', ...at(-1070.5, 457.5, -2.3)); put('drain_g1', ...at(-1064, 460.5, -1.6)); put('drain_g2', ...at(-1078, 455, 2.2)); // The cliff rises steeply north of the loading apron.
put('drain_lamp', ...at(-1062, 462.5, -1.9)); put('church', ...at(-83, -14, -.47, { lm: 'iglesia_milagrosa', nav: 'puerta' }));

// ---- activities: the pitch nearest to the park whose two goals face each other, chess tables, open-air gym, cat shelters
{ const all = G.props(-150, -30, 900, /goal_futsal/); let b = null; for (const p of all) for (const q of all) if (p !== q) { const dx = q.pos[0] - p.pos[0], dz = q.pos[2] - p.pos[2], d = Math.hypot(dx, dz), f = (Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz) / d; if (d > 18 && d < 60 && f > .95 && (!b || p.d + q.d < b.s)) b = { p, q, s: p.d + q.d }; } if (b) { put('goal_a', b.p.pos, b.p.yaw, { m: 'goal_futsal' }); put('goal_b', b.q.pos, b.q.yaw, { m: 'goal_futsal' }); } else for (const k of ['goal_a', 'goal_b']) if (old[k]) { out[k] = { ...old[k], own: 1 }; warn.push(k + ': kept, not in the city data any more'); } }
[[-119.6, -57.86, -2.86], [-130.09, -15.85, 1.26], [-135.71, -20.81, 2.67], [-156.4, 4.21, -2.9]].forEach(([x, z, y], i) => thing('chess' + (i + 1), 'chess_table', x, z, y, 9)); thing('gym_a', 'gym_out_a', -896.41, 469.49, 2.45, 9); thing('gym_b', 'gym_out_b', -891.82, 470.22, .35, 9); thing('gym_c', 'gym_out_c', -897.32, 463.76, .88, 9); thing('shelter', 'cat_shelter', -88.44, -91.58, .73, 40);

// ---- what can be bought: flats (the building whose door is nearest to a point) and businesses (a shop of that kind). What was chosen before stays while it still stands
{ const cen = b => G.centroid(b.poly), far = (b, x, z) => { const c = cen(b); return Math.hypot(c[0] - x, c[1] - z); }; const kept = id => { const o = old[id]; return o ? G.inside(o.p[0] + Math.sin(o.yaw) * 3.2, o.p[2] + Math.cos(o.yaw) * 3.2) : null; };
  const flat = (id, x, z, lo, hi) => { const ok = b => b && /^(apartments|mixed)$/.test(b.use) && (b.fl ?? 0) >= lo && (b.fl ?? 0) <= hi && G.door(b, 1.2); const k = kept(id), B = ok(k) ? k : G.near(x, z, 420).filter(ok).sort((a, b) => far(a, x, z) - far(b, x, z))[0]; if (!B) { warn.push('no flat for ' + id); return; } const d = G.door(B, 1.2); put(id, d.pos, d.yaw, { b: B.id, name: address(B), fl: B.fl }); };
  const biz = (id, cat, x, z, lo = 0) => { const ok = q => cat.test(q.cat) && (q.floor ?? 0) === 0 && q.open && q.open[1] > q.open[0], k = kept(id), pickIn = b => (b?.shops ?? []).filter(ok).sort((p, q) => (q.cap ?? 0) - (p.cap ?? 0))[0]; let B = pickIn(k) ? k : null; if (!B) B = G.near(x, z, 700).filter(b => pickIn(b) && (b.fl ?? 1) >= lo).sort((a, b) => far(a, x, z) - far(b, x, z))[0]; if (!B) { warn.push('no shop for ' + id); return; } // The repair shop's outside display takes up the inner strip of pavement.
    const q = pickIn(B), d = G.shopDoor(B, q, id === 'biz_moto' ? 2.08 : 1.4); put(id, d.pos, d.yaw, { b: B.id, name: q.name, cat: q.cat, open: q.open }); };
  flat('home', -1330, -600, 3, 7); flat('flat_pardo', -640, -262, 7, 30); flat('flat_malecon', -925, 340, 8, 30); flat('flat_armendariz', -60, 930, 6, 30); flat('flat_antonio', 560, 330, 3, 9);
  biz('biz_cafe', /^cafe$/, -40, -70); biz('biz_ceviche', /^ceviche$/, -110, 960); biz('biz_books', /^books$/, -30, 160); biz('biz_bakery', /^bakery$/, 620, 260); biz('biz_laundry', /^laundry$/, -820, -520); biz('biz_moto', /^(garage|moto|tyres)$/, 420, -520); biz('biz_icecream', /^icecream$/, -300, 120); thing('cart2', 'cart_emoliente', 145.8, 12.8, .1, 60);
  { const ok = b => b && b.use === 'parking' && b.door && G.area(b.poly) > 250, k = kept('cochera'), B = ok(k) ? k : G.near(128, -195, 900).filter(ok)[0] ?? G.byId(old.cochera?.b); if (!B) warn.push('no car park for cochera'); else { const d = G.door(B, 1.6); put('cochera', d.pos, d.yaw, { b: B.id, name: address(B), fl: B.fl }); kerb('cochera_kerb', d.pos[0], d.pos[2]); } } }

for (const [k, v] of Object.entries(out)) { if (v.roof) continue; if (v.lm) { if (!anc(v.lm, v.nav)) warn.push(`${k}: anchor ${v.lm}/${v.nav} not there yet`); continue; } const g = G.y(v.p[0], v.p[2]); if (Math.abs(g - v.p[1]) > 1.2 && !/pier|fish/.test(k)) warn.push(`${k}: y ${v.p[1]} but ground ${g.toFixed(1)}`); for (const b of G.near(v.p[0], v.p[2], 40)) { let c = false; const P = b.poly; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > v.p[2]) !== (P[j][1] > v.p[2]) && v.p[0] < (P[j][0] - P[i][0]) * (v.p[2] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; if (c) warn.push(`${k}: inside building ${b.id} ${b.name ?? ''}`); } }
const text = '{\n' + Object.entries(out).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n'; fs.writeFileSync(FILE, text); console.log(Object.keys(out).length, 'places'); if (warn.length) console.log(warn.join('\n')); if (process.argv.includes('-v')) console.log(Object.entries(out).map(([k, v]) => `${k.padEnd(16)} ${v.p.join(', ').padEnd(28)} yaw ${v.yaw} ${v.street ?? v.name ?? ''}`).join('\n'));
