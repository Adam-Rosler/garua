/** "¿Qué hago ahora?": one suggestion at a time for somebody who just wants to walk around, and the way there.
 *  Plain data and plain arithmetic, shared by the desktop game and the phone version. No engine, no page. */
export type Two = readonly [es: string, en: string];
export interface Idea {
  id: string; x: number; z: number;
  /** close enough to have arrived, metres */ r: number;
  /** what to do, as one would say it to a visitor */ go: Two;
  /** on arrival: what there is to see or do here */ here: Two;
  /** hours in which it is worth the walk [from, to) */ open?: readonly [number, number];
}
/** Where a stroll begins: on the square in front of the church, Don Nico’s cart straight ahead.
 *  Open paving on purpose: the lawns have railings, and nobody new to this knows how to get over one. Not further west than
 *  x = -85: from there on the opening has to load the street furniture of one more column of tiles. */
export const START = { p: [-80, 85.7, -1.1], yaw: -1.55 };
export const IDEAS: readonly Idea[] = [
  { id: 'ceviche', x: -114.5, z: -.5, r: 7, open: [10, 17.25], go: ['Prueba un ceviche donde Don Nico', 'Try a ceviche at Don Nico’s cart'], here: ['El carrito de Don Nico. Acércate y pide un ceviche.', 'Don Nico’s cart. Step up and order a ceviche.'] },
  { id: 'iglesia', x: -81.8, z: 10.6, r: 8, go: ['Mira la iglesia de la Virgen Milagrosa', 'See the church of the Virgen Milagrosa'], here: ['La iglesia de la Virgen Milagrosa, frente al parque.', 'The church of the Virgen Milagrosa, beside the park.'] },
  { id: 'gatos', x: -113, z: -47, r: 9, go: ['Saluda a los gatos del Parque Kennedy', 'Say hello to the cats of Parque Kennedy'], here: ['Aquí viven los gatos del parque. Acércate despacio.', 'The cats of the park live here. Go up to them slowly.'] },
  { id: 'wili', x: -163.3, z: -57.8, r: 5, go: ['Tómate un emoliente con Don Wili', 'Have a warm emoliente with Don Wili'], here: ['Don Wili y su carretilla. Aquí también empieza la historia, si quieres.', 'Don Wili and his cart. The story starts here too, if you like.'] },
  { id: 'amor', x: -827.4, z: 611.8, r: 16, go: ['Camina hasta el Parque del Amor, frente al mar', 'Walk to Parque del Amor, by the sea'], here: ['El Parque del Amor. Quédate un rato: el sol se pone sobre el mar.', 'Parque del Amor. Stay a while: the sun sets over the sea.'] },
  { id: 'parapente', x: -912.3, z: 490.2, r: 14, go: ['Mira los parapentes en el malecón', 'Watch the paragliders on the malecón'], here: ['De aquí salen los parapentes. En la rampa puedes volar tú.', 'This is where the paragliders take off. At the ramp you can fly one yourself.'] },
  { id: 'faro', x: -1228.3, z: 253.4, r: 16, go: ['Camina por el malecón hasta el Faro La Marina', 'Follow the malecón to La Marina lighthouse'], here: ['El Faro La Marina, blanco y azul.', 'La Marina lighthouse, white and blue.'] },
  { id: 'mercado', x: 325.8, z: -377.9, r: 12, open: [6, 18], go: ['Date una vuelta por el mercado de Surquillo', 'Wander round Surquillo market'], here: ['El mercado de Surquillo. Entra y mira las frutas.', 'Surquillo market. Go in and look at the fruit.'] },
  { id: 'huaca', x: -497, z: -1118.5, r: 14, go: ['Visita la Huaca Pucllana, una pirámide de adobe', 'Visit Huaca Pucllana, a pyramid of adobe'], here: ['La Huaca Pucllana. Tiene unos mil quinientos años.', 'Huaca Pucllana. It is about fifteen hundred years old.'] },
];
/** The phone draws a smaller Lima: no cart at Don Wili's while nobody plays the story, cats elsewhere in the park, no wings in the air */
export const PHONE: readonly Idea[] = IDEAS.filter(i => i.id !== 'wili').map(i => i.id === 'gatos' ? { ...i, x: -62, z: -11 } : i.id === 'parapente' ? { ...i, go: ['Mira el mar desde el malecón', 'Look at the sea from the malecón'], here: ['De esta rampa salen los parapentes de Miraflores. Abajo, el Pacífico.', 'The paragliders of Miraflores take off from this ramp. Below, the Pacific.'] } : i);
/** people stroll at about this speed in the game, metres per second */ const PACE = 1.45;
/** the way on foot is longer than the straight line */ const BEND = 1.3;
export const minutes = (m: number) => Math.max(1, Math.round(m / PACE / 60));
export const away = (i: Idea, x: number, z: number) => Math.hypot(i.x - x, i.z - z);
const openAt = (i: Idea, h: number) => !i.open || h >= i.open[0] && h < i.open[1];
/** The next suggestion: near and new first. `skip` = the one on the table when somebody asks for another idea.
 *  Whoever has seen everything gets the round again, so there is always an answer. */
export function nextIdea(x: number, z: number, hour: number, seen: ReadonlySet<string>, skip?: string, all = IDEAS): Idea {
  const can = all.filter(i => i.id !== skip && away(i, x, z) > i.r + 6), fresh = can.filter(i => openAt(i, hour) && !seen.has(i.id));
  const from = fresh.length ? fresh : can.filter(i => openAt(i, hour)), list = from.length ? from : can;
  const cost = (i: Idea) => away(i, x, z) + all.indexOf(i) * 12;
  return list.reduce((a, b) => cost(b) < cost(a) ? b : a);
}
/** "80 m", or for a long way the time it takes: nobody new to this knows how far 900 m are */
export function far(m: number): Two { const way = m * BEND; return way < 350 ? [`${Math.max(5, Math.round(way / 5) * 5)} m`, `${Math.max(5, Math.round(way / 5) * 5)} m`] : [`unos ${minutes(way)} min a pie`, `about ${minutes(way)} min on foot`]; }
/** Where it lies as seen from the eyes: 0 = straight on, + = right, in radians (yaw as in the game: atan2(x, z)) */
export function turn(x: number, z: number, eyes: number, tx: number, tz: number): number { const a = eyes - Math.atan2(tx - x, tz - z); return Math.atan2(Math.sin(a), Math.cos(a)); }
/** the same in words, for people who do not read arrows on a screen */
export function side(a: number): Two { const d = Math.abs(a); return d < .45 ? ['de frente', 'straight ahead'] : d > 2.4 ? ['detrás de ti', 'behind you'] : a > 0 ? ['a tu derecha', 'to your right'] : ['a tu izquierda', 'to your left']; }
/** Points for the chalk marks on the ground: every `gap` metres along the way, from a little ahead of the walker */
export function marks(way: ArrayLike<number>, x: number, z: number, n: number, gap: number, first: number): { x: number; z: number; yaw: number }[] {
  const out: { x: number; z: number; yaw: number }[] = [], m = way.length / 2; if (m < 2) return out;
  let bi = 0, bt = 0, bd = 1e18; for (let i = 0; i < m - 1; i++) { const ax = way[2 * i], az = way[2 * i + 1], dx = way[2 * i + 2] - ax, dz = way[2 * i + 3] - az, q = dx * dx + dz * dz || 1e-9, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / q)), d = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2; if (d < bd - .01) { bd = d; bi = i; bt = t; } }
  let i = bi, L = Math.hypot(way[2 * i + 2] - way[2 * i], way[2 * i + 3] - way[2 * i + 1]), s = L * bt, want = first;
  while (out.length < n) {
    if (s + want <= L) { s += want; const k = L ? s / L : 0, ax = way[2 * i], az = way[2 * i + 1], dx = way[2 * i + 2] - ax, dz = way[2 * i + 3] - az; out.push({ x: ax + dx * k, z: az + dz * k, yaw: Math.atan2(dx, dz) }); want = gap; }
    else { want -= L - s; if (++i >= m - 1) break; s = 0; L = Math.hypot(way[2 * i + 2] - way[2 * i], way[2 * i + 3] - way[2 * i + 1]); }
  }
  return out;
}
/** The way as somebody on foot sees it: from the feet, onto the route a few steps ahead, and all the way to the goal.
 *  Close by, and without a real detour, simply straight there: the street route may begin on the other side of the pavement. */
export function lead(way: ArrayLike<number> | null | undefined, x: number, z: number, tx: number, tz: number): number[] {
  const straight = Math.hypot(tx - x, tz - z), direct = [x, z, tx, tz]; if (straight < 14) return direct; if (!way || way.length < 4) return straight < 30 ? direct : [];
  const all = marks(way, x, z, 400, 2, 0); if (all.length < 2) return direct;
  const long = Math.hypot(all[0].x - x, all[0].z - z) + (all.length - 1) * 2; if (straight < 30 && long < straight * 1.35 + 6) return direct;
  const out = [x, z]; for (let i = Math.min(3, all.length - 1); i < all.length; i++) out.push(all[i].x, all[i].z);
  const e = out.length; if (all.length < 400 && Math.hypot(out[e - 2] - tx, out[e - 1] - tz) < 25) out.push(tx, tz); return out;
}
/** The way without its needless bends: straight to the farthest point of it that can be walked to from here, the goal first. A footpath
 *  runs round a square, somebody on foot walks across it. free = nothing stands between two points and no road runs there. */
export function cut(way: number[], free: (x0: number, z0: number, x1: number, z1: number) => boolean, reach = 60): number[] | null {
  const n = way.length / 2; if (n < 2) return null; const x = way[0], z = way[1]; let left = 14;
  for (let i = n - 1; i > 0 && left; i = i === n - 1 ? n - 2 : i - Math.max(1, Math.round(i / 8))) {
    const X = way[2 * i], Z = way[2 * i + 1], d = Math.hypot(X - x, Z - z); if (d > reach || d < 1.2 && i < n - 1) continue; left--;
    if (free(x, z, X, Z)) return [x, z, ...way.slice(2 * i)];
  }
  return null;
}
/** Round what stands in the way (a flower bed, a kiosk), where the route itself runs into it: the shortest walk over free ground, on a grid of
 *  `step` metres, to a part of the way at least `skip` metres further on. stand = the height of the ground at a point for somebody who comes from
 *  height y, null = nobody can step there. Returns the turns to take, then the rest of the way; turns = how many of them. At most `max` points are looked at. */
export function around(way: number[], y: number, stand: (x: number, z: number, y: number) => number | null, free: (x0: number, z0: number, x1: number, z1: number) => boolean, skip = 12, step = .75, max = 1400): { w: number[]; turns: number } | null {
  const n = way.length / 2; if (n < 2) return null; const x0 = way[0], z0 = way[1], K = (a: number, b: number) => (a + 512) * 1024 + b + 512, ends = new Map<number, number>();
  let k = n - 1; for (let i = 1, m = 0; i < n - 1; i++) { m += Math.hypot(way[2 * i] - way[2 * i - 2], way[2 * i + 1] - way[2 * i - 1]); if (m >= skip) { k = i; break; } }
  for (let i = k; i < n; i++) { const a = Math.round((way[2 * i] - x0) / step), b = Math.round((way[2 * i + 1] - z0) / step), R = i === n - 1 ? 2 : 0; if (Math.max(Math.abs(a), Math.abs(b)) > 50) continue; for (let u = -R; u <= R; u++) for (let v = -R; v <= R; v++) ends.set(K(a + u, b + v), i); }
  if (!ends.size) return null; const gx = way[2 * k] - x0, gz = way[2 * k + 1] - z0, far = (a: number, b: number) => Math.hypot(a * step - gx, b * step - gz);
  interface N { a: number; b: number; y: number; g: number; f: number; up: N | null; shut: boolean } const all = new Map<number, N>(), open: N[] = [{ a: 0, b: 0, y, g: 0, f: far(0, 0), up: null, shut: false }]; all.set(K(0, 0), open[0]);
  const no = new Set<number>(); let seen = 0, end: N | null = null;
  while (open.length) {
    let m = 0; for (let i = 1; i < open.length; i++) if (open[i].f < open[m].f) m = i; const q = open[m]; open[m] = open[open.length - 1]; open.pop(); if (q.shut) continue; q.shut = true; if (ends.has(K(q.a, q.b)) && q.up) { end = q; break; }
    const at = (a: number, b: number): N | null => { const key = K(a, b); let o = all.get(key); if (o || no.has(key) || Math.max(Math.abs(a), Math.abs(b)) > 50 || seen >= max) return o ?? null; seen++; const h = stand(x0 + a * step, z0 + b * step, q.y); if (h === null) { no.add(key); return null; } all.set(key, o = { a, b, y: h, g: Infinity, f: Infinity, up: null, shut: false }); return o; };
    const s = [at(q.a + 1, q.b), at(q.a, q.b + 1), at(q.a - 1, q.b), at(q.a, q.b - 1)];
    for (let i = 0; i < 8; i++) { const c = i >> 1, e = (c + 1) % 4, A = [1, 0, -1, 0], B = [0, 1, 0, -1], o = i & 1 ? s[c] && s[e] && at(q.a + A[c] + A[e], q.b + B[c] + B[e]) : s[c]; if (!o || o.shut) continue; const g = q.g + step * (i & 1 ? Math.SQRT2 : 1); if (g < o.g - 1e-6) { o.g = g; o.f = g + far(o.a, o.b); o.up = q; open.push(o); } }
  }
  if (!end) return null; const i = ends.get(K(end.a, end.b))!, p: number[][] = []; for (let q: N | null = end; q; q = q.up) p.unshift([x0 + q.a * step, z0 + q.b * step]);
  // from the feet each time to the farthest point that can be walked to
  const w = [x0, z0]; let c = 0; while (c < p.length - 1) { let j = p.length - 1; while (j > c + 1 && !free(p[c][0], p[c][1], p[j][0], p[j][1])) j = Math.max(c + 1, j - Math.max(1, Math.round((j - c) / 8))); w.push(p[j][0], p[j][1]); c = j; }
  const turns = w.length / 2 - 1; for (let u = i + (i < n - 1 ? 1 : 0); u < n; u++) w.push(way[2 * u], way[2 * u + 1]); return { w, turns };
}
