// Shared desktop 3D helpers for the 4 Lima minigames: adult look registration, difficulty & stake pickers,
// night lighting, actor positioning, match settlement, and consistent GARÚA HUD styling.
import type { Actor } from '../../core/types';
import type { Game } from '../game';
import type { L, P3 } from '../types';
import type { Scr } from '../script';
import { Fail } from '../script';
import { LOOKS } from '../cast';
import { T, d3, floorAt, soles } from '../util';
import { quat } from '../../core/math';
import { award, MEDAL, medalOf, stake } from '../acts/common';
import { hasDom, style } from '../minis';
import type { MeshData } from '../../gfx/scene';
import { VICIO_LIST, type Difficulty, type VicioGameId, type VicioVenue } from './venues';

const modelCache = new Map<string, any>();

/** Register the 4 adult minigame hosts into LOOKS without editing cast.ts. */
export function registerVicioLooks() {
  for (const v of VICIO_LIST) {
    const h = v.host;
    if (!LOOKS[h.id]) {
      LOOKS[h.id] = {
        model: h.model,
        sex: h.sex,
        age: h.age,
        seed: h.seed,
        palette: h.palette,
        idle: h.idle,
      };
    }
  }
}

/** Register a procedural 3D model once per graphics context. Headless-safe. */
export function regModel(
  g: Game,
  id: string,
  build: (M: (name: string, rgb: [number, number, number], rough: number, metal?: number, extra?: any) => number) => MeshData[],
  dist = 120,
): any {
  const gfx: any = g.ctx.gfx;
  if (!gfx?.scene?.registerModel) return null;
  const key = id + '@' + (gfx.scene._vicioTag ??= Math.random().toString(36).slice(2));
  let h = modelCache.get(key);
  if (h) return h;
  const M = (name: string, rgb: [number, number, number], rough: number, metal = 0, extra: any = {}) =>
    gfx.mats.define({ name: 'vicio/' + name, baseColor: [...rgb, 1], roughness: rough, metalness: metal, ...extra });
  h = gfx.scene.registerModel('vicio/' + id, [build(M)], [dist]);
  modelCache.set(key, h);
  return h;
}

/** Right-handed local frame around a venue origin: +z forward along yaw, +x to the right, +y up. */
export function localToWorld(
  g: Game,
  origin: P3,
  yaw: number,
  x: number,
  y: number,
  z: number,
  snapGround = false,
): P3 {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const wx = origin[0] + s * z + c * x;
  const wz = origin[2] + c * z - s * x;
  const wy = (snapGround ? floorAt(g.ctx, wx, wz, origin[1] + 1.4) : origin[1]) + y;
  return [wx, wy, wz];
}

export function putActor(g: Game, a: Actor, p: P3, yaw: number, q?: number[]) {
  const pos = a.pos as number[], A: any = a;
  if (A.vel) A.vel[0] = A.vel[1] = A.vel[2] = 0;
  pos[0] = p[0]; pos[1] = p[1]; pos[2] = p[2];
  a.yaw = yaw;
  if (q) {
    for (let i = 0; i < 4; i++) A.quat[i] = q[i];
  } else if (A.quat) {
    quat.euler(A.quat, yaw, 0, 0);
  }
  g.ctx.ents.moved(a);
}

/** Reuse the ambient activity host if already spawned at the venue, preventing duplicate twins. */
export function takeHost(s: Scr, id: string, pos: P3, yaw: number) {
  const existing = s.g.acts.host(id);
  if (existing) {
    s.people.set(id, existing);
    putActor(s.g, existing.a, pos, yaw);
    return existing;
  }
  return s.npc(id, id, pos, yaw, { tough: true, gaze: true });
}

/** Immediate-paint runtime canvas sign (fixed priority so downtown shop signs never delay or evict it). */
export function vicioSheet(
  g: Game,
  pos: P3,
  yaw: number,
  w: number,
  h: number,
  paint: (c: OffscreenCanvasRenderingContext2D, w: number, h: number) => void,
  o: { kind?: 'matte' | 'gloss' | 'lit' | 'neon' | 'cut' | 'screen' | 'decal'; res?: number; pitch?: number; roll?: number } = {},
): { remove(): void } {
  const S: any = (g.ctx as any).signs;
  if (!S?.add || typeof OffscreenCanvas === 'undefined') return { remove() {} };
  const s = S.add({
    pos: [pos[0], pos[1], pos[2]],
    quat: quat.euler([0, 0, 0, 1], yaw, o.pitch ?? 0, o.roll ?? 0),
    w,
    h,
    kind: o.kind ?? 'matte',
    res: o.res ?? 320,
    dist: 1e9,
    paint,
  });
  // Paint on frame 0 so the screen/tabletop never waits behind thousands of downtown shop signs
  try { S.paint?.(s); } catch {}
  const dull = g.props.lit.add({ pos: [pos[0], pos[1], pos[2]], inst: () => s.inst ?? -1, keep: l => { if (s.d) s.d.light = l; } });
  let on = true;
  return {
    remove() {
      if (!on) return;
      on = false;
      dull();
      S.remove(s);
    },
  };
}

/** Verify player is on foot with free hands before locking into an activity. */
export function requireOnFoot(s: Scr, at: { pos: P3 }) {
  const P: any = s.ctx.player, me = s.me;
  if (P.mode !== 'foot' || P.vehicle || P.carrying || me.ragdoll || me.seat || d3(at.pos, me.pos) > 5.5) {
    throw new Fail(T('Acércate a pie y con las manos libres.', 'Come on foot with your hands free.'));
  }
}

export function speak(s: Scr, who: string, line: L, dur = 2.6) {
  s.g.hud.speech(who, line, dur);
}

export function pickQuip(list: L[], n: number): L {
  return list[Math.abs(n) % list.length];
}

/** Add a warm night lamp when dusk/night is active so the minigame is crisp after dark. */
export function addNightLight(s: Scr, pos: P3, range = 9, color: [number, number, number] = [56, 36, 18]) {
  const env: any = s.ctx.env;
  const isNight = (env?.state?.night ?? 0) > 0.2 || !s.g.clock.within(6.5, 18.2);
  if (!isNight) return;
  const h = (s.ctx.gfx?.lights as any)?.add?.({
    pos: [pos[0], pos[1], pos[2]],
    color,
    range,
    radius: 0.08,
    shadow: false,
    flicker: 0.03,
  }, true);
  if (h !== undefined && h !== null) {
    s.f.defer(() => (s.ctx.gfx?.lights as any)?.remove?.(h));
  }
}

/** Ask difficulty (0/1/2) or return -1 if player declines. */
export async function pickDifficulty(s: Scr, v: VicioVenue): Promise<Difficulty | -1> {
  speak(s, v.host.name, v.host.greet, 3.2);
  const opts = [
    ...v.diffs.map(d => T(`${d.name.es} · ${d.sub.es}`, `${d.name.en} · ${d.sub.en}`)),
    T('Otro día', 'Another day'),
  ];
  const r = await s.choice(v.host.nick, opts, {
    who: v.host.name,
    label: v.id + '_diff',
    timeout: 28,
    fallback: 3,
  });
  if (r < 0 || r >= 3) {
    speak(s, v.host.name, v.host.pass, 2.2);
    return -1;
  }
  return r as Difficulty;
}

/** Ask affordable stake in soles (0 soles always allowed via "Por la gloria"). */
export async function pickStake(s: Scr, v: VicioVenue): Promise<number> {
  const q = T(
    '«¿Le ponemos unos soles a la mesa o vamos por la gloria?»',
    '“Put a few soles on it or play strictly for glory?”',
  );
  return stake(s, v.host.name, v.stakes, q);
}

/** Persistent per-game data bucket inside g.acts.data.vicio. */
export interface VicioStats {
  wins: number;
  played: number;
  bestDiff: number;
  bestScore: number;
}

export function vicioStats(g: Game, id: VicioGameId): VicioStats {
  const root = (g.acts.data.vicio ??= {} as Record<string, VicioStats>);
  return (root[id] ??= { wins: 0, played: 0, bestDiff: -1, bestScore: 0 });
}

export interface SettleOpts {
  diff: Difficulty;
  bet: number;
  won: boolean;
  draw?: boolean;
  medal: number;
  score: number;
  cardTitle: L;
  cardSub: L;
}

export async function settleMatch(s: Scr, v: VicioVenue, o: SettleOpts) {
  const g = s.g;
  const st = vicioStats(g, v.id);
  st.played++;
  if (o.score > st.bestScore) st.bestScore = o.score;
  g.acts.record(v.id, o.score);

  if (o.won) {
    st.wins++;
    if (o.diff > st.bestDiff) st.bestDiff = o.diff;
    if (o.bet > 0) {
      g.addMoney(o.bet * 2, T(`Apuesta ganada (${v.short.es})`, `Bet won (${v.short.en})`));
      s.sfx('ui_cash_in', undefined, { bus: 'ui', gain: 0.7 });
    }
    const had = medalOf(g, v.id);
    const prizes = v.diffs.map(d => d.prize);
    award(g, v.id, o.medal, prizes, v.title);
    if (!had && o.medal > 0) g.addRep('centro', 2, v.id);
    s.sfx('cheer_small', s.pos, { gain: 0.65 });
    s.sting('passed');
    speak(s, v.host.name, v.host.win, 3.2);
  } else if (o.draw) {
    if (o.bet > 0) {
      g.economy.add(o.bet, T('Apuesta devuelta', 'Bet returned'));
    }
    speak(s, v.host.name, v.host.draw ?? v.host.lose, 2.8);
  } else {
    speak(s, v.host.name, v.host.lose, 3.0);
  }

  const mTxt = o.medal > 0 ? T(`${MEDAL[o.medal].es} · ${o.cardSub.es}`, `${MEDAL[o.medal].en} · ${o.cardSub.en}`) : o.cardSub;
  const betLine = o.bet > 0
    ? (o.won ? T(` · +${soles(o.bet)}`, ` · +${soles(o.bet)}`) : o.draw ? T(' · Apuesta devuelta', ' · Bet returned') : T(` · −${soles(o.bet)}`, ` · −${soles(o.bet)}`))
    : T('', '');
  g.hud.card({
    title: o.cardTitle,
    sub: T(mTxt.es + betLine.es, mTxt.en + betLine.en),
    dur: 4.2,
    kind: 'activity',
  } as any);
  await s.wait(1.5);
}

const VICIO_CSS = `
.hud:has(> .mini > .gv-box) .coach.on { display: none }
.hud:has(> .mini > .gv-box) ~ .bc { bottom: auto; top: 1.8rem; max-width: min(56rem, 62vw); }
.gv-box {
  position: absolute; left: 50%; bottom: 3.4rem; transform: translateX(-50%);
  width: min(74rem, 90vw); color: var(--sand, #ece2cc);
  font: 650 1.6rem/1.2 var(--text, system-ui); font-variant-numeric: tabular-nums;
  text-shadow: 0 .12rem .4rem #000b; filter: drop-shadow(0 .18rem .7rem #0007);
  pointer-events: auto;
}
.gv-head {
  display: flex; align-items: center; justify-content: space-between; gap: 1.4rem;
  background: rgb(8 21 23 / .92); padding: .9rem 2.4rem;
  border-bottom: .16rem solid rgb(242 169 0 / .45);
  clip-path: polygon(1.1rem 0, 100% 0, calc(100% - 1.1rem) 100%, 0 100%);
}
.gv-head b { color: var(--aji, #f2a900); font: 900 2.2rem/1 var(--poster, system-ui); letter-spacing: .03em; text-transform: uppercase; }
.gv-head em { font-style: normal; font-weight: 800; color: #fff6df; }
.gv-head em[data-mood=good] { color: #95eac7; }
.gv-head em[data-mood=bad] { color: #ff9f7b; }
.gv-head strong { font-size: 1.85rem; text-align: right; }
.gv-bar-wrap {
  position: relative; height: 1.6rem; margin: .5rem 1.4rem;
  background: rgb(8 21 23 / .86); border: .14rem solid rgb(236 226 204 / .36);
  border-radius: .35rem; overflow: hidden;
}
.gv-zone { position: absolute; top: 0; bottom: 0; background: rgb(242 169 0 / .35); border-inline: .16rem solid #f2a900; }
.gv-fill { position: absolute; top: 0; bottom: 0; left: 0; background: linear-gradient(90deg, #7dd8d1, #f2a900); }
.gv-fill.hot { background: linear-gradient(90deg, #95eac7, #ffca28); }
.gv-fill.red { background: #ea5a43; }
.gv-keys {
  display: flex; flex-wrap: wrap; gap: .7rem 1.8rem; justify-content: center; align-items: center;
  background: rgb(8 21 23 / .88); padding: .7rem 2.2rem; margin-top: .35rem;
  clip-path: polygon(1rem 0, 100% 0, calc(100% - 1rem) 100%, 0 100%);
  font-size: 1.45rem;
}
.gv-keys span { display: inline-flex; align-items: center; gap: .6rem; }
.gv-btn {
  appearance: none; border: .14rem solid rgb(236 226 204 / .36); border-radius: .45rem;
  background: rgb(16 36 40 / .92); color: #fff6df; cursor: pointer;
  padding: .45rem 1.15rem; font: 750 1.45rem/1 var(--text, system-ui);
  transition: transform .08s, border-color .1s, background .1s;
}
.gv-btn:hover, .gv-btn.on { border-color: #f2a900; background: rgb(242 169 0 / .28); }
.gv-btn:active { transform: scale(.96); }
.gv-btn.quit { border-color: rgb(234 90 67 / .5); color: #ffb9ab; }
.gv-lanes {
  position: relative; display: grid; gap: .6rem; padding: .6rem 1.4rem .4rem;
  background: rgb(8 21 23 / .9); border-inline: .14rem solid rgb(236 226 204 / .24);
}
.gv-lyric {
  text-align: center; padding: .65rem 1.8rem; background: rgb(8 21 23 / .94);
  border-top: .12rem solid rgb(242 169 0 / .35);
}
.gv-lyric big { display: block; font: 800 2.05rem/1.25 var(--text, system-ui); color: #fff6df; }
.gv-lyric small { display: block; font: 550 1.35rem/1.3 var(--text, system-ui); color: #c7d4d6; opacity: .88; }
.gv-track {
  position: relative; height: 15.5rem; background: rgb(4 12 14 / .82);
  border: .12rem solid rgb(236 226 204 / .22); border-radius: .45rem; overflow: hidden;
}
.gv-hitline {
  position: absolute; left: 0; right: 0; bottom: 2.8rem; height: .36rem;
  background: #f2a900; box-shadow: 0 0 .8rem #f2a900;
}
.gv-note {
  position: absolute; left: 10%; width: 80%; height: 1.5rem; border-radius: .4rem;
  background: var(--lane, #f2a900); box-shadow: 0 0 .5rem #0009, inset 0 .2rem 0 rgb(255 255 255 / .4);
  transform: translateY(-50%);
}
.gv-note.ok { background: #95eac7; opacity: .35; }
.gv-note.bad { background: #ea5a43; opacity: .35; }
.gv-pad {
  position: absolute; left: 6%; right: 6%; bottom: .4rem; height: 2.2rem;
  border-radius: .35rem; border: .14rem solid rgb(255 246 223 / .55);
  background: rgb(16 36 40 / .85); color: #fff6df; font: 800 1.3rem/1 var(--text, system-ui);
  cursor: pointer; display: flex; align-items: center; justify-content: center;
}
.gv-pad.on { background: var(--lane, #f2a900); color: #081517; transform: scale(.96); }
.gv-pad.hit { box-shadow: 0 0 1.1rem #95eac7; border-color: #95eac7; }
.gv-pad.miss { box-shadow: 0 0 1rem #ea5a43; border-color: #ea5a43; }
.gv-pk-dots {
  position: absolute; right: 3.4rem; top: 2.2rem;
  display: grid; grid-template-columns: auto auto; gap: .45rem 1.4rem; align-items: center;
  background: rgb(8 21 23 / .86); padding: .85rem 1.8rem; border-radius: .5rem;
  border: .12rem solid rgb(242 169 0 / .4); color: #fff6df;
  font: 750 1.7rem/1 var(--text, system-ui); pointer-events: none;
}
.gv-pk-dots b { text-align: right; }
.gv-pk-dots span { display: flex; gap: .55rem; }
.gv-pk-dots i { width: 1.35rem; height: 1.35rem; border-radius: 50%; box-shadow: inset 0 0 0 .18rem rgb(236 226 204 / .48); }
.gv-pk-dots i.y { background: #f2a900; box-shadow: none; }
.gv-pk-dots i.n { background: #ea5a43; box-shadow: none; }
.gv-pk-dots i.c { box-shadow: inset 0 0 0 .28rem #f2a900; }
.gv-reticle {
  position: absolute; left: 0; top: 0; width: 4.2rem; height: 4.2rem; margin: -2.1rem 0 0 -2.1rem;
  border-radius: 50%; border: .26rem solid #fff6df; box-shadow: 0 0 .9rem #0009;
  pointer-events: none; transition: border-color .08s;
}
.gv-reticle.hot { border-color: #f2a900; box-shadow: 0 0 1.2rem #f2a900; }
.gv-reticle u { position: absolute; left: 50%; top: 50%; width: .45rem; height: .45rem; margin: -.225rem; border-radius: 50%; background: #fff6df; }
`;

export function injectVicioCss() {
  if (hasDom()) style(VICIO_CSS, 'gv-vicio-css');
}
