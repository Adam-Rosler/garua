import type { PedService } from '../../../ai/peds/service';
import type { V3Like } from '../../../core/types';
import { originOf } from '../../../player/identity';
import type { Player } from '../../../player/player';
import type { Spot } from '../../acts';
import type { Body } from '../../cast';
import { Cancelled } from '../../flow';
import type { Game } from '../../game';
import { Fail, type NpcOpt, type Scr } from '../../script';
import type { L } from '../../types';
import { T, ahead, d2, d3, yawTo } from '../../util';
import { line, names, type Cue } from './lines';

export type Arc = 'teo_termica' | 'teo_norte' | 'teo_deuda';
export type Ending = 'testify' | 'protect' | 'warn' | 'speak' | 'confess' | 'surrender';
export interface Result { ending: Ending; score: number }
interface Memory { current: Ending; seen: Ending[]; best: number }
type Book = Partial<Record<Arc, Memory>>;
export const memory = (g: Game): Book => g.acts?.data?.teoOrigins ?? {};
export const flag = { teo_termica: 'joseTermica', teo_norte: 'joseNorte', teo_deuda: 'joseDeuda' };
export const conclusions: Record<Ending, L> = {
  testify: T('Declaración firmada', 'Signed statement'),
  protect: T('Pilotos protegidos', 'Pilots protected'),
  warn: T('Aviso al norte', 'Warning sent north'),
  speak: T('Milo declaró', 'Milo gave evidence'),
  confess: T('Confesión grabada', 'Recorded confession'),
  surrender: T('Dos velas, dos dueños', 'Two wings, two owners'),
};
const origins: Record<Arc, Cue> = { teo_termica: 'first', teo_norte: 'north', teo_deuda: 'tab' };
const looks: Record<keyof typeof names, NpcOpt> = {
  teo_ada: { model: 'f_adult_14', sex: 'f', seed: 4421, palette: { upper: 'teal', lower: 'slate' } },
  teo_fina: { model: 'f_adult_13', sex: 'f', seed: 5321, palette: { upper: 'terracotta', lower: 'charcoal' } },
  teo_milo: { model: 'm_adult_02', sex: 'm', seed: 5122, palette: { upper: 'burgundy', lower: 'mid_denim' } },
  teo_lia: { model: 'f_adult_04', sex: 'f', seed: 7307, palette: { upper: 'navy', lower: 'mid_denim' } },
  teo_bolo: { model: 'm_adult_11', sex: 'm', seed: 7309, palette: { upper: 'olive', lower: 'black_denim' } },
};

export function actor(s: Scr, id: keyof typeof names, pos: V3Like, target: V3Like): Body {
  const yaw = yawTo(pos, target);
  const b = s.npc(id, id, pos, yaw, { ...looks[id], name: names[id], age: 'adult', tough: true });
  // Replays can reclaim a departing extra before the soft despawn finishes.
  b.stop();
  b.put(pos, yaw);
  b.a.name = names[id];
  b.gaze(s.me);
  return b;
}

export const say = (s: Scr, cue: Cue) => s.say(line(cue));
export async function dialogue(s: Scr, cast: Body[], cue: Cue, side = 1) {
  s.cine.cover([s.me, ...cast.map(b => b.a)], { wideFirst: false, side });
  await say(s, cue);
}
export async function callback(s: Scr, cast: Body[], id: Arc) {
  if (originOf(s.ctx, 'teo') === id) await dialogue(s, cast, origins[id]);
}

export async function decide(s: Scr, id: Arc, partner: Body, prompt: L, left: L, right: L) {
  let choice = 0;
  await s.scene(id + '_choice', async q => {
    q.shot(q.cine.single(q.me, partner.a, { close: true, dur: 5 }));
    q.me.lookAt = ahead(partner.pos, 0, 0, 0, 1.52);
    choice = await q.choice(prompt, [left, right], { who: partner.a.name, label: id, fallback: 0 });
  }, { skip: false });
  return choice;
}

export function onFoot(s: Scr) {
  const P = s.ctx.player as Player;
  return s.who === 'teo' && !s.car && P.mode === 'foot' && !P.carrying &&
    !s.me.ragdoll && !s.me.seat && !s.g.downReason;
}

export async function setup(s: Scr, at: Spot) {
  if (!onFoot(s)) throw new Fail(T('Acércate a pie y con las manos libres.', 'Come on foot with your hands free.'));
  const P = s.ctx.player as Player, me = s.me;
  const crouching = P.crouching;
  s.vars.names = names;
  s.f.defer(s.g.hush(at.pos, 68));
  // Never alter the lead's inventory, health, heat or weather.
  s.f.defer(() => {
    if (P.ent !== me || s.ctx.player !== P) return;
    me.lookAt = null;
    if (P.mode === 'foot' && !me.ragdoll) {
      me.stop?.(undefined, .22);
      if (P.state === P.foot && P.crouching !== crouching) P.foot.crouch(crouching);
    }
  });
  if (d3(s.pos, at.pos) > .5) await s.place(at.pos, at.yaw);
  if (!s.f.alive) throw new Cancelled(s.f.why);
  const clearSet = () => {
    // Public builds ship adult actors. This also covers local city builds.
    const peds = s.ctx.peds as PedService | undefined;
    for (const p of peds?.all ?? []) {
      if (p.age === 'child' && !p.removed && d2(p.pos, s.pos) < 65) peds?.remove?.(p);
    }
  };
  clearSet();
  let check = 0;
  s.every(dt => {
    if ((check -= dt) > 0) return;
    check = .35;
    if (P.ent !== me || P.who !== 'teo') {
      s.fail(T('Teo se fue.', 'Teo left.'));
      return false;
    }
    clearSet();
  });
  s.sfx('ui_checkpoint', undefined, { bus: 'ui', gain: .3, pitch: .78 });
}

// Commit once after the last skippable shot. Cancelling an unfinished chapter
// never spends money, replaces a prior ending or marks a José clue as found.
export async function conclude(s: Scr, id: Arc, result: Result) {
  const g = s.g, old = memory(g)[id];
  const other = (Object.keys(flag) as Arc[]).filter(k => k !== id && memory(g)[k]).length;
  if (other && !old) {
    await s.scene(id + '_signature', async q => {
      q.shot(q.cine.single(q.me, null, { close: true, dur: 6 }));
      await say(q, other === 2 ? 'third' : 'match');
      await q.wait(.35);
    });
  }
  if (!s.f.alive || s.st.failed || g.downReason) throw new Cancelled('interrupted');
  const book: Book = g.acts.data.teoOrigins ??= {};
  const seen = new Set(old?.seen ?? []), fresh = !seen.has(result.ending);
  seen.add(result.ending);
  book[id] = { current: result.ending, seen: [...seen], best: Math.max(old?.best ?? 0, result.score) };
  g.flags[id] = result.ending;
  g.flags[flag[id]] = result.ending;
  if (!old) g.addRespect(1);
  if (fresh) {
    const witness = ['testify', 'speak', 'confess'].includes(result.ending);
    g.addRep(witness ? 'centro' : id === 'teo_deuda' ? 'costaverde' : 'malecon', 2, id);
  }
  if (other === 2) g.flags.joseTeo = true;
  const n = other + 1;
  g.hud.toast(conclusions[result.ending], {
    title: T('Pistas de José · ' + n + '/3', 'José clues · ' + n + '/3'),
    kind: 'good', icon: 'paraglider', dur: 5,
  });
  s.sfx('ui_checkpoint', undefined, { bus: 'ui', gain: .65 });
}
