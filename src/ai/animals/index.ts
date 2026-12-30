// animals: cats of the park, dogs, birds, Milka and the animals of the houses. Service ctx.animals, contract: docs/runtime/peds.md §5
import { LAYER, type Ctx, type System } from '../../core/types'; import { Yard } from './yard'; import { Birds } from './birds'; import { Colony, COAT, roadSurfaces, type Cat } from './cats'; import { Dogs } from './dogs'; import { Milka } from './milka'; import { Quarter } from './quarter'; import { Critter, clamp, type P3 } from './critter'; import { hash32 } from '../../core/rng'; import type { Agent } from '../peds/agent';
/** bodies of cats and dogs, birds, people-less dogs on leashes: by quality */
const TIER: Record<string, { quads: number; birds: number; dogs: number; quarter: number }> = { low: { quads: 9, birds: 16, dogs: 4, quarter: 2 }, medium: { quads: 14, birds: 28, dogs: 6, quarter: 3 }, high: { quads: 21, birds: 46, dogs: 9, quarter: 5 }, ultra: { quads: 30, birds: 70, dogs: 13, quarter: 7 } };
const FOOD: Record<string, [string, string, number]> = { atun: ['Darle atún', 'Give tuna', 1.2], anchovetas: ['Darle anchovetas', 'Give anchovies', 1.4], croquetas: ['Darle croquetas', 'Give cat biscuits', 1] };
const DOG: Record<string, [string, string]> = { dog_beagle: ['beagle', 'beagle'], dog_shepherd: ['pastor', 'shepherd'], dog_mestizo: ['perro', 'dog'], dog_viringo: ['perro sin pelo', 'hairless dog'], dog_terrier: ['terrier', 'terrier'] };
const MUZZLE: Record<string, [string, string][]> = { yes: [['Claro, no hace nada. Se llama {d}.', 'Of course, he does nothing. His name is {d}.'], ['Sí, sí, {d} vive para esto.', 'Yes, yes, {d} lives for this.'], ['Dale nomás. {d}, saluda.', 'Go ahead. {d}, say hello.']], thanks: [['Ya hiciste un amigo.', 'You made a friend.'], ['Con nadie se porta así.', 'He is not like that with everybody.'], ['Mira, {d}, te quieren más que a mí.', 'Look, {d}, they like you better than me.']] };
const NAMES = new Set(['cat', 'kitten', 'dog', 'dog_beagle', 'dog_shepherd', 'dog_mestizo', 'dog_viringo', 'dog_terrier']);
export class Animals {
  readonly Y: Yard; readonly birds: Birds; readonly colony: Colony; readonly dogs: Dogs; readonly milka: Milka; readonly quarter: Quarter; private T = TIER.high; private extras: Critter[] = []; private order: Critter[] = []; private lodT = 0; private near: Critter | null = null; private nearT = 0; private it: any = null; private readonly label = { es: '', en: '' }; private readonly at = [0, -1e4, 0]; busy = false; cpu = { all: 0, peak: 0, birds: 0, quads: 0 }; private pending: any = null; private hush = 0; stats = { petted: 0, fed: 0, bodies: 0 };
  constructor(readonly ctx: Ctx) {
    this.Y = new Yard(ctx); this.birds = new Birds(this.Y); this.colony = new Colony(this.Y, this.birds); this.dogs = new Dogs(this.Y, this.colony, this.birds); this.milka = new Milka(this.Y, this.colony); this.quarter = new Quarter(this.Y, this.colony); roadSurfaces([1, 2, 3]);
    const q: any = ctx.settings?.q ?? {}, tier = ctx.params?.get?.('people') ?? q.tier ?? 'high'; this.T = TIER[tier] ?? TIER.high; this.birds.max = this.T.birds; this.dogs.max = this.T.dogs; this.quarter.max = this.T.quarter; this.Y.onFright = (p, r, k) => this.alarm(p, r, k); this.Y.hurt = (c, d) => this.wounded(c, d); this.events(); }
  /** every animal body of this system */ get all(): Set<any> { return this.Y.all; } get cats(): Cat[] { return this.colony.cats; } get flocks() { return this.birds.flocks; }

  // ================================================================ frame
  update(dt: number) {
    const Y = this.Y, t0 = performance.now(); if ((Y.P as any)?.hold) dt = 0; Y.tick(dt); if (this.pending) this.restore(); this.colony.update(dt); this.dogs.update(dt); this.quarter.update(dt); this.milka.update(dt); this.lod(dt); const Q = Y.quads; for (let i = Q.length - 1; i >= 0; i--) { const k = Q[i]; if (k.dead) { Q.splice(i, 1); continue; } if (k.dist < 240 || k.milka) { if (k.froze) { k.froze = false; if (k.cat) this.colony.live(k.cat, true); } k.update(dt); } else k.froze = true; } const t1 = performance.now(); this.cpu.quads += (t1 - t0 - this.cpu.quads) * .05; this.birds.update(dt); this.offer(dt); const t2 = performance.now(); this.cpu.birds += (t2 - t1 - this.cpu.birds) * .05; this.cpu.all += (t2 - t0 - this.cpu.all) * .05; this.cpu.peak = Math.max(this.cpu.peak * .995, t2 - t0); this.stats.bodies = Y.all.size; }
  late(dt: number) { if ((this.Y.P as any)?.hold) dt = 0; this.dogs.late(dt); }
  /** the nearest ones get a body */
  private lod(dt: number) { const Y = this.Y, c = Y.cam, Q = Y.quads; for (const k of Q) { const dx = k.x - c[0], dy = k.y - c[1], dz = k.z - c[2]; k.dist = Math.sqrt(dx * dx + dy * dy + dz * dz); } if ((this.lodT -= dt) > 0) return; this.lodT = .3; const L = this.order; L.length = 0; for (const k of Q) if (!k.dead && !(k.cat?.away > 0)) L.push(k); L.sort((a, b) => rank(a) - rank(b)); let n = 0, born = Y.now < 3 ? 40 : 3; for (const k of L) { const reach = k.kind === 'cat' ? 66 : 92, keep = k.a ? 1.15 : 1; if (k.milka || k.lent || k.extra) { n++; if (!k.a && k.extra) k.embody(); continue; } if (k.dist < reach * keep && n < this.T.quads) { n++; if (!k.a && born > 0) { born--; k.embody(); } } else if (k.a && (k.dist > reach || !k.a.inView)) k.disembody(); } }

  // ================================================================ frights
  private alarm(p: P3, r: number, k: number) { this.birds.flush(p, r, k, .3); this.birds.quiet = Math.max(this.birds.quiet, this.Y.now + 12 + 30 * k); for (const q of this.Y.quads) { if (q.dead || q.lent) continue; const d = Math.hypot(q.x - p[0], q.z - p[2]); if (d > r) continue; const i = k * (1.1 - d / r); if (i < .12) continue; if (q.milka) this.milka.scare(p[0], p[2], i); else if (q.cat) this.colony.scare(q.cat, p[0], p[2], i); else if (q.quarter) this.quarter.scare(q, p[0], p[2], i); else if (q.kind === 'dog') this.dogs.scare(q, p[0], p[2], i); } }
  private events() {
    const E = this.ctx.events, Y = this.Y, on = (n: string, f: (e: any) => void) => E.on(n as any, (e: any) => { try { f(e ?? {}); } catch (x) { console.error('[animals]', n, x); } }); const far = (p: any) => !p || Math.hypot(p[0] - Y.cam[0], p[2] - Y.cam[2]) > 420;
    on('gunshot', e => { if (far(e.pos)) return; const L = e.loud ?? 1; Y.fright(e.pos, L < .3 ? 14 : 95, L < .3 ? .4 : 1, 'shot'); }); on('explosion', e => { if (!far(e.pos)) Y.fright(e.pos, 190, 1.5, 'blast'); }); on('buildingCollapse', e => { if (!far(e.pos)) Y.fright(e.pos, 260, 1.5, 'collapse'); }); on('wallBroken', e => { if (!far(e.pos)) Y.fright(e.pos, 45, .8, 'wall'); }); on('vehicleCrash', e => { if (!far(e.pos) && (e.speed ?? 5) > 3) Y.fright(e.pos, 20 + (e.speed ?? 5) * 1.5, clamp((e.speed ?? 5) / 14, .3, 1), 'crash'); }); on('glass', e => { if (!far(e.pos) && e.broken !== false && !e.crack) Y.fright(e.pos, 20, .5, 'glass'); }); on('propBroken', e => { if (!far(e.pos)) Y.fright(e.pos, 18, .5, 'prop'); }); on('noise', e => { if (!far(e.pos)) Y.fright(e.pos, e.r ?? 14, .45, 'noise'); }); on('carAlarm', e => { const p = e.v?.pos; if (e.on && !far(p)) Y.fright(p, 12, .4, 'alarm'); }); on('seaSplash', e => { if (!far(e.pos) && (e.size ?? 0) > 1.5) this.birds.flush(e.pos, 12, .4); });
    on('tremor', e => { /* they know before we do */ const p = e.pos ?? Y.cam, k = clamp(.5 + (e.k ?? .5), .5, 1.3); this.birds.flush(p, 160, k, .5); for (const q of Y.quads) if (q.kind === 'dog' && q.dist < 120) { q.look(null); q.sound(q.rng.bool(.5) ? 'dog_howl' : 'dog_whine'); } this.alarm(p, 160, k); }); on('whistle', e => { if (e.pos) { this.dogs.call(e.pos); this.call(e.pos, true); } }); on('horn', e => { const p = e.pos ?? e.v?.pos; if (p && !far(p)) for (const f of this.birds.flocks) if (f.state === 'ground' && f.dist < 80 && Math.hypot(f.x - p[0], f.z - p[2]) < 7) f.flush(p, .5, .3); }); on('knocked', e => { const p = e.pos ?? e.who?.pos; if (p && !far(p)) this.birds.flush(p, 5, .5, .2); }); }
  /** somebody hurt an animal */
  private wounded(c: Critter, d: any) { const Y = this.Y, by = d?.by ?? d?.source ?? d?.from ?? null, P = Y.P, now = Y.now; if (now - (c.ouch ?? -9) < .8) return; c.ouch = now; this.birds.flush(c.pos, 9, .7); if (c.cat) this.colony.wounded(c.cat, by); else if (c.kind === 'dog') { c.sound('dog_whine', { gain: 1 }); if (c.a?.alive !== false) this.dogs.scare(c, by?.pos?.[0] ?? c.x + 1, by?.pos?.[2] ?? c.z, 1.4); c.trust = 0; c.friend = 0; } if (!P || !by) return; const o: Agent | null = c.boss && c.boss.card ? c.boss : null, mine = by === this.ctx.player?.ent; for (const a of Y.people(c.x, c.z, 16)) { if (a.dead || a.react) continue; if (a === o || a.card.temper.kind > .45 && a.rng.bool(.6)) { (P.react as any).provoke?.(a, by, a === o ? 1 : .55); if (mine) (P.react as any).saw?.(a, .5); } } if (o && !o.dead && mine) this.ctx.peds && (this.ctx.peds as any).remember?.(o.person, 'hurt', .7); }

  // ================================================================ the player's hand
  private name(k: Critter): [string, string] { if (k.milka) return ['a Milka', 'Milka']; if (k.cat) { const c = k.cat as Cat; if (c.known) return ['a ' + c.name, c.name]; const q = COAT[c.coat] ?? ['', '', '']; return c.kitten ? [c.female ? `a la gatita ${q[1]}` : `al gatito ${q[0]}`, `the ${q[2]} kitten`] : [c.female ? `a la gata ${q[1]}` : `al gato ${q[0]}`, `the ${q[2]} cat`]; } if (k.kind === 'cat') return k.name ? ['a ' + k.name, k.name] : ['al gato', 'the cat']; if (k.known && k.name) return ['a ' + k.name, k.name]; const d = DOG[k.model] ?? ['perro', 'dog']; return ['al ' + d[0], 'the ' + d[1]]; }
  private can(k: Critter): boolean { if (!k.a || k.a.removed || k.a.alive === false || k.a.ragdoll || k.a.brain !== 'animals' || k.dead || k.lent || k.fear > 0 || k.leaping || k.ghost || k.fenced || k.quarter || k.extra === 'game' || k.v > 1.2) return false; if (k.cat) return !(k.cat as Cat).away && !(k.fan && k.fan !== this.Y.player); if (k.boss?.card) return !(k.boss as Agent).react && !k.pl; return !k.pl; }
  private offer(dt: number) {
    if ((this.nearT -= dt) > 0) return; this.nearT = .15; const p = this.Y.player, E = this.ctx.ents; if (!this.it && E?.addInteraction) { const me = this; this.it = E.addInteraction({ pos: () => { const k = me.near; if (k && !me.busy) { me.at[0] = k.x; me.at[1] = Math.min(k.y, me.Y.player?.pos[1] + 1.1 || k.y); me.at[2] = k.z; } else me.at[1] = -1e4; return me.at; }, radius: 1.9, label: this.label, priority: -.2, enabled: () => !!me.near && !me.busy && me.Y.now > me.hush, action: () => { const k = me.near; if (k) void me.touch(k); } } as any); } this.near = null; if (!p || this.busy) return; let bd = 2.3; for (const k of this.Y.quads) { const d = Math.hypot(k.x - p.pos[0], k.z - p.pos[2]); if (d < bd && this.reachable(k, p, bd)) { bd = d; this.near = k; } } if (this.near) { const [a, b] = this.name(this.near); this.label.es = 'Acariciar ' + a; this.label.en = 'Pet ' + b; } }
  private wait(s: number) { return new Promise<void>(r => this.Y.later(s, r)); }
  /** prompt "Acariciar": with food in the pocket there is a choice */
  private async touch(k: Critter) {
    const pl: any = this.ctx.player, p = this.Y.player;
    if (this.busy || !this.reachable(k, p, 2)) return;
    const animal = k.a;
    this.busy = true;
    if (!k.boss?.card) k.greeting = p;
    try {
      let food: string | null = null;
      if (k.kind === 'cat' || k.stray || !k.boss) {
        const has = Object.keys(FOOD).filter(id => pl.inventory?.has?.(id));
        if (has.length) {
          const o = [...has.map(id => ({ es: FOOD[id][0], en: FOOD[id][1], id })), { es: 'Acariciar', en: 'Stroke', id: '' }];
          const i = await (this.ctx.ui as any)?.ask?.({
            es: k.cat && !(k.cat as Cat).known ? 'Te mira. Te huele el bolsillo.' : `${k.name || 'El perro'} te huele el bolsillo.`,
            en: 'Your pocket is being sniffed.', options: o.map(q => ({ es: q.es, en: q.en })), timeout: 9, fallback: o.length - 1,
          } as any);
          food = o[i ?? o.length - 1]?.id || null;
        }
      }
      if (k.a !== animal || !this.reachable(k, p, 2)) return;
      await this.stroke(k, p, food);
    } catch (e) {
      this.Y.warn(e);
    } finally {
      k.greeting = null;
      this.busy = false;
      this.hush = this.Y.now + 1;
    }
  }
  /** The prompt and the hand must be on the same side of a wall or car. */
  private reachable(k: Critter, p: any, range: number) {
    if (!p || p !== this.Y.player || !this.can(k)) return false;
    const [x, y, z] = p.pos, dx = k.x - x, dz = k.z - z;
    if (Math.abs(k.y - y) > 1.25 || dx * dx + dz * dz > range * range) return false;
    const dy = k.y + (k.kind === 'cat' ? .19 : .31) - (y + .84);
    const d = Math.hypot(dx, dy, dz);
    return d < .15 || !this.ctx.physics?.raycast?.([x, y + .84, z], [dx / d, dy / d, dz / d], d - .1, LAYER.sight | LAYER.glass);
  }

  private async stroke(k: Critter, p: any, food: string | null) {
    const pl: any = this.ctx.player, o: Agent | null = k.boss?.card ? k.boss : null, P = this.Y.P;
    const boss = k.boss, fan = k.fan, animal = k.a;
    const valid = (range: number) => k.a === animal && this.reachable(k, p, range);
    let started = false, touched = false;
    pl.lock?.('pet');
    try {
      if (o && P) { o.watch(p, P.now + 6); P.say(o, ...fill(o.rng.pick(MUZZLE.yes), k), { far: 12 }); k.known = !!k.name; }
      else k.boss = p;
      const dx = k.x - p.pos[0], dz = k.z - p.pos[2], d = Math.hypot(dx, dz);
      const yaw = d < .01 ? p.yaw ?? 0 : Math.atan2(dx, dz), stand = k.r + (food ? .85 : .5);
      k.woke = true;
      if (k.cat) k.fan = p;
      if (d > stand + .22 || d < stand - .15) {
        const walk = pl.goTo?.([k.x - Math.sin(yaw) * stand, p.pos[1], k.z - Math.cos(yaw) * stand], { yaw, speed: 1.1, stop: .12, timeout: 2.2 });
        const order = pl.intent?.auto, deadline = this.Y.now + 2.4;
        // Never let a pet interaction steer a player who has left, or stop a newer order.
        let walking = true;
        const guard = async () => {
          while (walking && this.Y.now < deadline && valid(2.15)) await this.wait(.12);
          if (walking && order && pl.intent?.auto === order) pl.intent.cancel();
          return false;
        };
        try {
          if (await Promise.race([walk, guard()]) === false) return;
        } finally { walking = false; }
      }
      const reach = stand + .38;
      if (!valid(reach)) return;
      const low = k.y - p.pos[1] < .42;
      started = true;
      pl.play?.(food || !low ? ['give_item', 'pet_animal'] : ['pet_animal', 'crouch_gestic', 'crouch_idle'], { dur: food ? 2.2 : 4, loop: !food, fade: .35 });
      await this.wait(food ? .9 : .45);
      if (!valid(reach)) return;
      k.greeting = null;
      let mood: string;
      if (food) {
        if (!pl.inventory?.has?.(food) || pl.inventory.take(food, 1) === false) return;
        if (!this.feed(animal, food, p)) { pl.inventory.add(food, 1); return; }
        this.stats.fed++;
        mood = 'purr';
      } else {
        this.stats.petted++;
        mood = this.pet(animal, p);
      }
      touched = true;
      await this.wait(food ? 1.6 : mood === 'no' ? 1.1 : 3.5);
      if (k.a !== animal || k.dead || animal.alive === false || k.fear > 0 || p !== this.Y.player || Math.hypot(k.x - p.pos[0], k.y - p.pos[1], k.z - p.pos[2]) > 3) return;
      this.greeted(k, mood);
      if (o && P && mood === 'wag' && !o.dead && o.rng.bool(.5)) P.say(o, ...fill(o.rng.pick(MUZZLE.thanks), k), { far: 12 });
    } finally {
      if (started) pl.unplay?.(.3);
      pl.unlock?.('pet');
      if (!o && k.boss === p) k.boss = boss === p ? null : boss;
      if (!touched && k.fan === p) k.fan = fan;
    }
  }
  /** first acquaintance: name and character; a little peace for the soul */
  private greeted(k: Critter, mood: string) { const ui: any = this.ctx.ui, pl: any = this.ctx.player; if (mood !== 'no') pl.heal?.(2); this.ctx.events.emit('petted' as any, { animal: k.a, name: k.name || null, kind: k.kind, mood }); if (k.cat) { const c = k.cat as Cat; if (!c.known) { c.known = true; const n = this.cats.filter(q => q.known).length; ui?.toast?.(`${c.name}. ${c.trait.es}`, `${c.name}. ${c.trait.en}`, { icon: 'cat', dur: 5.5, title: { es: `Gatos del parque: ${n} de ${this.cats.length}`, en: `Cats of the park: ${n} of ${this.cats.length}` } }); } } else if (k.stray && !k.known && mood === 'wag') { k.known = true; ui?.toast?.(`${k.name}. Así le dicen en la cuadra.`, `${k.name}. That is what the block calls him.`, { icon: 'dog', dur: 4 }); } }

  // ================================================================ service for the others
  /** strokes an animal without the scene around it */ pet(a: any, by: any = this.ctx.player?.ent): string { const k: Critter | null = a?.critter ?? a?.k ?? null; if (!k) return 'no'; if (k.extra) { k.mood('friendly'); k.sound(k.kind === 'cat' ? 'cat_purr' : 'dog_bark_small'); return k.kind === 'cat' ? 'purr' : 'wag'; } return k.cat ? this.colony.petted(k.cat, by) : k.milka ? (this.milka.petted(by), 'purr') : this.dogs.petted(k, by); }
  feed(a: any, item: string | null = null, by: any = this.ctx.player?.ent): boolean { const k: Critter | null = a?.critter ?? a?.k ?? null; if (!k) return false; if (k.extra) { if (k.fear > 0) return false; k.mood('friendly'); k.play('eat', { loop: false }); return true; } const rich = item ? FOOD[item]?.[2] ?? 1 : .6; if (k.cat) return this.colony.feed(k.cat, by, rich); if (k.milka) { this.milka.petted(by); return true; } return this.dogs.fed(k, by, rich); }
  /** "michi michi": whoever trusts you comes */ call(p: P3, whistle = false) { let n = 0; for (const c of this.cats) { const k = c.k; if (c.away || k.fear > 0 || k.ghost || k.perch !== null || !k.a || k.fan) continue; const d = Math.hypot(k.x - p[0], k.z - p[2]); if (d > (whistle ? 12 : 22) || n > 4) continue; if (c.trust > (whistle ? .5 : .22) + (d / 60)) { n++; this.colony.come(c, p); } else k.look([p[0], p[1] + 1.2, p[2]]); } return n; }
  flush(p: P3, r: number) { this.birds.flush(p, r); } dogOf(person: any): any { const P = this.Y.P, a: Agent | null = typeof person === 'number' ? P?.life.live.get(person) ?? null : person?.agent ?? person; return a ? this.dogs.of(a)?.a ?? null : null; }
  /** for scripts. o.do: 'sit' | 'sleep' | 'eat' | 'wander' | 'none' (brain 'game') */
  spawnAt(species: string, p: P3, o: { yaw?: number; seed?: number; coat?: string; model?: string; name?: string; scale?: number; brain?: string; do?: string } = {}): any { const S: any = this.ctx.actors; if (!S?.spawnAnimal) return null; const cat = species === 'cat' || species === 'kitten'; if (!NAMES.has(species) || !o.do || o.do === 'none') { const a = S.spawnAnimal(species, { pos: p, ...o }); if (a) a.brain = o.brain ?? 'game'; return a; } const model = o.model ?? (cat ? species : species === 'dog' ? 'dog_mestizo' : species), k = new Critter(this.Y, cat ? 'cat' : 'dog', o.seed ?? hash32(p[0] * 10 | 0, p[2] * 10 | 0), model, o.coat, o.scale); k.name = o.name ?? ''; k.extra = 'own'; k.put(p[0], isFinite(p[1]) ? p[1] : this.Y.ground(p[0], p[2], NaN), p[2], o.yaw ?? 0); this.Y.quads.push(k); this.extras.push(k); k.embody(); if (o.do === 'wander') { k.home = [p[0], p[2]]; k.run(this.wander(k), 'wander'); } else { k.perch = Number.isFinite(p[1]) ? p[1] : null; k.play(o.do === 'sleep' ? 'sleep_curl' : o.do === 'eat' ? 'eat' : 'sit'); } return k.a; }
  private *wander(k: Critter): any { const r = k.rng, Y = this.Y; for (; ;) { const a = r.range(-3.1, 3.1), d = r.range(1, 6); yield* k.to(k.home[0] + Math.sin(a) * d, k.home[1] + Math.cos(a) * d, k.G.walk, .2, 14); k.play(r.pick(k.kind === 'cat' ? ['sit', 'groom', 'loaf'] : ['sit', 'sniff', 'lie'])); const e = Y.now + r.range(4, 20); yield () => Y.now > e; k.rest(); yield .6; } }
  remove(a: any) { const k: Critter | null = a?.critter ?? null; if (k) { k.run(null); k.disembody(); k.dead = true; } else this.ctx.actors?.remove(a); }
  /** animals on the road in front of a car: metres from A, like peds.hazard */
  hazard(ax: number, az: number, bx: number, bz: number, half: number): number { const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || .01, ux = dx / L, uz = dz / L; let b = Infinity; for (const k of this.Y.quads) { if (!k.a || k.fenced || k.perch !== null) continue; const px = k.x - ax, pz = k.z - az, f = px * ux + pz * uz; if (f < -.3 || f > L || f > b) continue; if (Math.abs(-px * uz + pz * ux) < half + k.r + .1) b = Math.max(0, f); } return b; }
  save() { return { v: 1, cats: this.colony.save(), dogs: this.dogs.save(), milka: this.milka.save() }; }
  load(d: any) { this.pending = d ?? { v: 1 }; if (this.colony.ready) this.restore(); }
  private restore() { const d = this.pending; if (!d || !this.colony.ready) return; this.pending = null; this.colony.load(d.cats); this.dogs.load(d.dogs); this.milka.load(d.milka); }
  /** the camera jumped far or a new game begins */
  reset() { this.birds.reset(); this.dogs.reset(); this.quarter.reset(); this.milka.reset(); for (const k of this.extras) if (!k.dead) { k.run(null); k.disembody(); k.dead = true; } this.extras.length = 0; for (const c of this.cats) this.colony.live(c, true); }
}
const rank = (k: Critter) => k.dist * (k.a ? k.a.inView === false ? 1.25 : .85 : 1) * (k.boss ? .8 : 1); const fill = (l: [string, string], k: Critter): [string, string] => { const n = k.name || 'este'; return [l[0].replaceAll('{d}', n), l[1].replaceAll('{d}', k.name || 'this one')]; };
export default (ctx: Ctx): System => { const Z = new Animals(ctx); (ctx as any).animals = Z; return { name: 'animals', update(dt: number) { Z.update(dt); }, lateUpdate(dt: number) { Z.late(dt); } }; };
