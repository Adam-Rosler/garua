// On any street: two collectors at a fruit stand. Whoever walks past decides whether they saw it.
import { LAYER, type V3Like } from '../../../core/types';
import type { BarrioEvent } from '../barrio';
import type { Game } from '../../game';
import type { P3 } from '../../types';
import type { Scr } from '../../script';
import { T, ahead, d2, d3, floorAt, soles, yawTo } from '../../util';
import { adultsOnly, book, brawl, childNear, face, pay } from './kit';
import { NAMES, person } from './people';
import { CUPO, CUPO_HOURS, SCHOOL_CLEARANCE, calleOutcome } from './calleRules';
import './lines';

export { CUPO };
const SCHOOL = SCHOOL_CLEARANCE, KIDS = 60;
export const awayFromKids = (g: Game, p: V3Like) =>
  !g.pois.near(p, SCHOOL, ['school', 'kindergarten']).length && !childNear(g, p, KIDS);

/** Pavement, square or shore walk: not a yard, an alley between houses or a crossing. */
const STREET = [0, 5, 6];
const onPavement = (g: Game, p: V3Like) => {
  const ped: any = (g.ctx.nav as any)?.ped;
  return !ped?.nearest || !!ped.nearest(p[0], p[2], 2, (e: number) => STREET.includes(ped.type[e]));
};

/** A clear piece of pavement a short walk away, with nobody's door behind it. `why` counts what was wrong with the rest. */
export function pitch(g: Game, why: Record<string, number> = {}): { pos: P3; yaw: number } | null {
  const c = g.ctx, me = g.pos, start = Math.random() * 6.283, no = (k: string) => { why[k] = (why[k] ?? 0) + 1; };
  const fits = (q: V3Like): P3 | null => {
    const pos: P3 = [q[0], floorAt(c, q[0], q[2], q[1] + .5), q[2]];
    if (Math.abs(pos[1] - me[1]) > 6) return no('height'), null;
    if (c.buildings?.at?.(pos[0], pos[2])) return no('building'), null;
    if (!onPavement(g, pos)) return no('off the pavement'), null;
    const lane: any = c.nav?.lane?.(pos), kerb = lane?.pos ?? lane?.p;
    if (kerb && d2(kerb, pos) < 3.4) return no('traffic'), null;
    if (g.inView(pos, 45)) return no('in view'), null;
    if (c.physics?.overlap?.([pos[0], pos[1] + 1.3, pos[2]], 1.05, LAYER.world | LAYER.vehicle | LAYER.dynamic).length) return no('blocked'), null;
    if (!awayFromKids(g, pos)) return no('children'), null;
    return pos;
  };
  for (let i = 0; i < 10; i++) {
    const a = start + i * .628, goal = [me[0] + Math.sin(a) * 60, me[1], me[2] + Math.cos(a) * 60];
    const way = c.nav?.walkRoute?.(me, goal);
    if (!way || way.length < 2) { no('no route'); continue; }
    // a route only has points where it bends: look along the pavement in between
    let from: V3Like = me;
    for (const to of way) {
      const L = d2(from, to), n = Math.max(1, Math.round(L / 4));
      for (let k = 1; k <= n; k++) {
        const u = k / n, q = [0, 1, 2].map(x => from[x] + (to[x] - from[x]) * u), d = d2(q, me);
        if (d < 26 || d > 58) continue;
        const pos = fits(q);
        if (pos) return { pos, yaw: yawTo(pos, me) };
      }
      from = to;
    }
  }
  return null;
}

async function run(s: Scr) {
  const g = s.g, at = pitch(g);
  if (!at) return;
  s.vars.names = NAMES;
  const { pos, yaw } = at;
  const p = (f: number, r: number): P3 => { const q = ahead(pos, yaw, f, r); q[1] = floorAt(s.ctx, q[0], q[2], pos[1] + .5); return q; };
  adultsOnly(s, 45);
  s.f.defer(g.hush(pos, 12));
  for (const [i, model] of ['ph:crate_avocados', 'ph:crate_limes', 'ph:crate_apples'].entries()) {
    const q = p(0, (i - 1) * .54);
    s.prop('ph:crate_plastic_b', q, yaw, { own: true });
    s.prop(model, [q[0], q[1] + .25, q[2]], yaw, { own: true, solid: false });
  }
  const casera = person(s, 'casera2', p(-.85, 0), yaw);
  const a = person(s, 'cobra', p(1.05, -.25), yaw + Math.PI), b = person(s, 'cobra2', p(1.15, .85), yaw + Math.PI + .3);
  const blip = s.blip({ pos: () => pos, icon: 'question', route: false });
  const away = () => d3(g.pos, pos) > 90;
  let waited = 0;
  await s.until(() => (waited += s.ctx.time.dt) > 60 || away() || !g.free || d2(g.pos, pos) < 13 && Math.abs(g.pos[1] - pos[1]) < 3, 'cobranza', { do: 'reach', pos: () => pos, r: 6, by: 'any' });
  if (d2(g.pos, pos) > 13 || s.car) return;
  const later = book(g).fins.length > 0;
  await s.say(later ? 'deuda_calle_cobro_b' : 'deuda_calle_cobro_a');
  await s.until(() => away() || d2(g.pos, pos) < 7 || (waited += s.ctx.time.dt) > 80, 'cobranza cerca', { do: 'reach', pos: () => pos, r: 4, by: 'any' });
  blip.remove();
  if (d2(g.pos, pos) > 9) { await s.say('deuda_calle_paga'); return; }
  a.gaze(s.me); b.gaze(s.me);
  await s.say('deuda_calle_mira');
  const known = later || (g as any).respect >= 12;
  let n = 3;
  await s.any(async t => {
    n = await t.choice(T('Dos cobradores. Una casera. Tú.', 'Two collectors. A fruit seller. You.'), [
      { ...T('«Déjenla en paz.»', '“Leave her alone.”'), mood: 'tense' },
      { ...T('Sacar el celular y grabar', 'Take out your phone and film'), mood: 'funny' },
      { ...T(`Pagar por ella: ${soles(CUPO)}`, `Pay for her: ${soles(CUPO)}`), mood: 'warm', disabled: g.economy.worth < CUPO },
      { ...T('Seguir caminando', 'Keep walking'), mood: 'calm' },
    ], { who: NAMES.cobra, label: 'deuda calle', timeout: 18, fallback: 3 });
  }, t => t.until(() => d2(g.pos, pos) > 16, 'se fue'));

  const off = async () => { for (const x of [a, b]) { x.gaze(null); void x.goTo(p(24, x === a ? 14 : 16), { speed: 1.9 }); } await s.wait(1.2); };
  const thanks = async (rep: number) => { face(casera, s.pos); await s.say('deuda_calle_gracias'); g.addRep(pos, rep, 'deuda'); };
  const pickChoice = (['step', 'film', 'pay', 'walk'] as const)[n] ?? 'walk';
  const out = calleOutcome(pickChoice, known);
  if (out.mode === 'backdown') {
    await s.say('deuda_calle_seva'); await off(); await thanks(out.rep);
  } else if (out.mode === 'brawl') {
    await s.say('deuda_calle_noseva');
    const police: any = s.ctx.police;
    police?.suspend?.(true); s.f.defer(() => police?.suspend?.(false));
    await brawl(s, [a, b], T('Defiende el puesto', 'Defend the stand'), { hp: 75 });
    g.addRespect(1);
    await thanks(out.rep);
  } else if (out.mode === 'film') {
    s.me.play({ clip: `${s.me.sex}_cell_phone_talk_01`, upper: true, loop: true, fade: .25 });
    await s.say('deuda_calle_graba');
    s.me.stop(`${s.me.sex}_cell_phone_talk_01`, .3);
    await off();
    await thanks(out.rep);
  } else if (out.mode === 'pay') {
    pay(s, out.cost, 'El cupo de la casera', 'The fruit seller’s protection money');
    s.sfx('coins', pos);
    await s.say('deuda_calle_paga');
    await off();
    await thanks(out.rep);
  } else {
    pay_(s);
    await s.say('deuda_calle_nadie');
    g.addRep(pos, out.rep, 'deuda');
    await off();
  }
}
/** The seller pays: her coins, her sound. */
const pay_ = (s: Scr) => s.sfx('coins', s.pos, { gain: .5 });

export const cobranza: BarrioEvent = {
  id: 'deuda_cobranza', weight: 1.1, run,
  eligible: g => !g.ctx.player?.vehicle && g.clock.within(...CUPO_HOURS) && awayFromKids(g, g.pos) && !!pitch(g),
};
