/** The heads-up display: assembles all parts, decides what may be visible, measures its own cost. */
import type { Ctx, Interaction, V3Like } from '../../core/types';
import type { Binds } from '../core/binds';
import { glyph } from '../core/binds';
import type { Layers } from '../core/layers';
import { cls, css, h, text } from '../core/dom';
import { l, type Txt } from '../core/lang';
import { emptyState, poll } from '../state';
import type { Carto } from '../map/data';
import type { Gps } from '../map/gps';
import type { Blips } from '../map/blips';
import { Notes } from './notes';
import { Talk } from './talk';
import { Top } from './top';
import { Reticle } from './reticle';
import { CombatHints } from './combat';
import { Prompt } from './prompt';
import { Console } from './console';
import { Cluster } from './cluster';
import { Coach } from './coach';
import { Ahora } from './ahora';
import { Cards } from './cards';
import '../css/hud.css';
import '../css/cards.css';
export class Hud {
  el = h('div.hud'); s = emptyState(); notes: Notes; talk: Talk; top: Top; ret: Reticle; prompt: Prompt; con: Console; br: Cluster; cards: Cards; private vig = h('div.vig'); private fog = h('div.fogw'); private low = 0; private hurtT = 0; private miniEl: HTMLElement | null = null; /** set by ui.hud(false) */ want = true; mode: 'full' | 'min' | 'off' = 'full'; /** other screens above */ covered = false; /** sample beside the settings */ demo = false; private showing = true; private crimes = 0; private crimeT = 0; photo = false; /** seconds of undisturbed play: no scene, no black picture, no screen above */ calm = 0; /** the phone is up: the right side of the screen belongs to it */ phone = false;
  private fps = h('div.gameFps');
  private combat: CombatHints;
  coach: Coach;
  ahora: Ahora;
  constructor(private c: Ctx, private binds: Binds, private layers: Layers, map: Carto, blips: Blips, gps: Gps, host: HTMLElement) {
    this.notes = new Notes(c); this.talk = new Talk(c, layers); this.top = new Top(c); this.ret = new Reticle(c); this.combat = new CombatHints(c); this.prompt = new Prompt(c, binds); this.con = new Console(c, map, blips, gps); this.br = new Cluster(c, binds);
    this.ahora = new Ahora(c, binds); this.notes.hang(this.ahora.el, this.ahora.way);
    this.coach = new Coach(c, binds); this.top.mid.append(this.coach.el); this.coach.quiet = () => this.talk.talking || !!this.cards.active && this.cards.active !== 'place' || this.notes.large;
    this.el.append(this.fog, this.vig, this.con.el, this.notes.el, this.top.mid, this.top.right, this.br.el, this.prompt.el, this.combat.el, this.ret.cv.el, this.fps); host.append(this.el); this.cards = new Cards(c, host); host.insertBefore(this.cards.low, this.el); host.append(this.talk.el); this.notes.onGoal = () => this.cards.yield(); this.cards.hush = () => this.covered || layers.has('fan'); this.notes.busy = () => layers.paused || !!this.cards.active && this.cards.active !== 'place'; this.gps = gps;
  }
  private gps: Gps; private cov = false;
  mini(o: { id: string; el: HTMLElement } | null) { this.miniEl?.remove(); this.miniEl = null; if (o) { this.miniEl = h('div.mini', o.el); this.el.append(this.miniEl); } }
  damageFrom(p: V3Like, n: number) { this.ret.damageFrom(p, n); this.hurtT = Math.min(1, this.hurtT + .3 + n / 60); }
  setPrompt(i: Interaction | null) { this.prompt.set(i); }
  update(dt: number) {
    const c = this.c, s = this.s; poll(c, s, dt);
    // Surfing, gym and other challenges borrow the scripted player rig.
    // Keep their clock and controls on screen while the user plays.
    const interactive = !!this.miniEl && !this.cards.letter;
    const cut = this.cards.letter || (s.cutscene && !interactive), dead = !s.alive || this.cards.active === 'wasted' || this.cards.active === 'busted'; const big = !!this.cards.active && this.cards.active !== 'place'; const vis = this.want && !this.covered && !cut && !dead && !big && !this.photo; cls(this.el, 'activity', interactive && s.cutscene); if (vis !== this.showing) { this.showing = vis; cls(this.el, 'off', !vis); } this.calm = vis && !this.cards.dark && !this.layers.paused && !this.notes.large ? this.calm + dt : 0; const cov = this.covered || this.photo || this.demo; if (this.cov !== cov) { if (cov) this.cards.yield(); this.cov = cov; cls(this.cards.low, 'cov', cov); } cls(this.talk.el, 'cov', this.covered && this.layers.paused); cls(this.el, 'demo', this.demo); cls(this.el, 'ph', this.phone);
    const rate = this.c.engine?.frameBudget?.fps;
    const showFps = vis && this.c.settings.user.showFps && this.mode !== 'off' && !this.phone && !!rate;
    cls(this.fps, 'on', showFps);
    if (showFps) text(this.fps, Math.round(rate) + ' FPS');
    this.con.mode = this.mode; this.con.showAll = this.layers.has('fan'); if (vis) { this.con.update(s, dt); this.br.update(s, dt, this.mode === 'off'); this.top.update(dt); this.combat.update(s, this.mode === 'off' || this.con.showAll || this.phone); this.ret.update(s, dt); }
    this.ahora.update(s, dt, vis && this.mode !== 'off' && !this.layers.paused && !this.notes.large && !this.layers.has('ask'));
    this.coach.update(s, dt, vis && s.started && this.mode !== 'off' && !this.layers.paused && !this.con.showAll && !this.phone && !this.layers.has('ask'), this.calm);
    this.prompt.update(dt, vis && !this.layers.paused && !this.layers.has('ask')); this.talk.update(dt); this.notes.pump(); const inter = this.gps.left; this.notes.distance(this.notes.goal && inter > 0 && this.gps.guides.some(g => g.key === 'goal') ? (this.c.game as any)?.ahora?.left ?? inter : -1);
    if (this.hurtT > 0) this.hurtT = Math.max(0, this.hurtT - dt * .9); const lw = s.hp < .3 && s.alive ? (.3 - s.hp) / .3 : 0; this.low += (lw - this.low) * Math.min(1, dt * 3); const pulse = this.low * (.55 + .25 * Math.sin(s.time * 5)); css(this.vig, 'opacity', Math.min(1, pulse + this.hurtT * .7).toFixed(2)); const fg = s.wanted.level >= 3 && vis ? (s.wanted.level - 2) / 3 : 0; css(this.fog, 'opacity', fg.toFixed(2)); if (fg) css(this.fog, '--fc', s.wanted.seen ? '150 96 88' : '169 193 194');
    const n = s.wanted.crimes.length; if (n > this.crimes && n) { const k: any = s.wanted.crimes[n - 1]; this.con.subLine = k?.es ? { es: k.es, en: k.en } : ''; this.crimeT = 4.5; } this.crimes = n; if (this.crimeT > 0 && (this.crimeT -= dt) <= 0) this.con.subLine = ''; const I = c.input; this.cards.update(dt, I.held('use') || I.held('jump'), I.down.size > 0 && !I.down.has('Mouse0'));
  }
  skipHint = () => glyph(this.binds, this.c.input, 'use');
  placeCard(t: Txt, sub?: Txt) { void this.cards.show({ kind: 'place', title: t, sub }); }
}
export const TXT = { wasted: l('Se te vino la noche', 'Night fell on you'), busted: l('Te chaparon', 'Nabbed') };
