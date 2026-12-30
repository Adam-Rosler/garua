// Story missions: ordered stages, each stage start is a checkpoint. Fail → retry from the stage, after three tries it may be skipped.
import type { V3Like } from '../core/types'; import type { Game } from './game'; import type { Barrio, L, MissionInfo, MissionState, P3, Who } from './types'; import { Flow, isCancel } from './flow'; import { Fail, Scr } from './script'; import type { Mark } from './marks'; import { T, d3, soles } from './util';
export interface Stage { id: string; /** no autosave at the start of this one (falls, middle of a chase) */ nosave?: boolean; /** runs the stage; may return the id of the next one */ run(m: Scr): Promise<string | void> }
export interface MissionDef {
  id: string; n: number; act: number; title: L; brief: L; who: Who; giver: string; at: P3 | ((g: Game) => P3); yaw?: number; need: string[]; /** hours in which it can start [from, to) */ when?: [number, number]; whenText?: L; /** pay */ reward?: number; respect?: number; rep?: Partial<Record<Barrio, number>>;
  /** what the button at the marker says */ start?: L; /** phone message that announces it: thread, text */ invite?: { from: string; text: L; after?: number }; /** street furniture and people around the start marker while it is available */ dress?(s: Scr): void | Promise<void>; radius?: number; stages: Stage[]; /** after the result card */ after?(g: Game, vars: Record<string, any>): void | Promise<void>; /** starts without a marker (chained) */ auto?: boolean }
export interface Active { def: MissionDef; scr: Scr; flow: Flow; stage: number; tries: number; t0: number; end: 'quit' | 'retry' | 'skip' | null }
export class Missions {
  state: Record<string, MissionState> = {}; active: Active | null = null; private marks = new Map<string, { mark: Mark; off(): void; dress: Flow | null }>(); private invited = new Set<string>(); private next = 0; private asking = false; /** chained mission that is about to begin */ private soon = ''; done: Record<string, any> = {}; passedAt: Record<string, number> = {};
  constructor(private g: Game, readonly defs: MissionDef[]) { this.reset(); }
  reset() { this.clearMarks(); this.active = null; this.soon = ''; this.asking = false; this.state = {}; this.done = {}; this.passedAt = {}; this.invited.clear(); for (const d of this.defs) this.state[d.id] = d.need.length ? 'locked' : 'available'; }
  def(id: string) { return this.defs.find(d => d.id === id) ?? null; }
  pos(d: MissionDef): P3 { const p = typeof d.at === 'function' ? d.at(this.g) : d.at; return p; }
  passed(id: string) { return this.state[id] === 'passed'; }
  /** a chained chapter is about to begin, or the player is being asked */ get waiting() { return !!this.soon || this.asking; }
  get count() { return this.defs.filter(d => this.passed(d.id)).length; }
  info(): MissionInfo[] { return this.defs.map(d => ({ id: d.id, n: d.n, act: d.act, title: d.title, brief: d.brief, who: d.who, giver: d.giver, state: this.state[d.id], pos: this.state[d.id] === 'locked' ? null : this.pos(d), reward: d.reward ?? 0, when: d.whenText, stage: this.active?.def === d ? d.stages[this.active.stage].id : undefined })); }
  /** missions that could start right now */ open() { return this.defs.filter(d => this.state[d.id] === 'available'); }
  private unlock() { for (const d of this.defs) if (this.state[d.id] === 'locked' && d.need.every(n => this.passed(n))) { this.state[d.id] = 'available'; if (d.invite && !this.invited.has(d.id)) { this.invited.add(d.id); this.g.phone.later(d.invite.from, d.invite.text, d.invite.after ?? 14); } } }
  /** recompute what is open (tests, loaded games) */ refresh() { for (const d of this.defs) if (this.state[d.id] === 'locked' && d.need.every(n => this.passed(n))) this.state[d.id] = 'available'; }
  private clearMarks() { for (const m of this.marks.values()) { m.off(); m.mark.remove(); m.dress?.end('gone'); } this.marks.clear(); }
  /** markers of the available missions, checked a few times per second */
  update() {
    if (this.g.time < this.next) return; this.next = this.g.time + .4; const free = this.g.free && !this.active;
    if (!free) { if (this.marks.size) this.clearMarks(); return; }
    for (const [id, m] of this.marks) if (this.state[id] !== 'available') { m.off(); m.mark.remove(); m.dress?.end('gone'); this.marks.delete(id); }
    for (const d of this.open()) { if (d.auto && this.soon === d.id) continue; let m = this.marks.get(d.id); const p = this.pos(d); if (!m) { const c = this.g.ctx; const i = c.ents.addInteraction({ pos: p, radius: d.radius ?? 2.4, label: d.start ?? d.title, priority: 4, enabled: () => this.g.free && !this.active && !this.asking, action: () => { void this.offer(d); } }); const mark = this.g.marks.add({ pos: p, r: 1.5, kind: 'start', icon: 'mission', label: d.title, color: d.who === 'teo' ? 'mar' : 'aji' }); m = { mark, off: () => c.ents.removeInteraction(i), dress: null }; this.marks.set(d.id, m); } const near = d3(p, this.g.pos) < 90; if (near && !m.dress && d.dress) { m.dress = new Flow('dress ' + d.id, null); this.g.flows.add(m.dress); const s = new Scr(this.g, 'dress:' + d.id, m.dress); const f = m.dress; f.defer(() => { this.g.flows.delete(f); s.cleanup(true); }); void Promise.resolve(d.dress(s)).catch(e => { if (!isCancel(e)) console.error('[dress]', d.id, e); }); } else if (m.dress && d3(p, this.g.pos) > 130) { m.dress.end('far'); m.dress = null; } }
  }
  /** the player pressed the button at a marker */
  async offer(d: MissionDef) {
    if (this.active || this.asking) return; this.asking = true; try {
      if ((this.g.ctx.police?.level ?? 0) > 0) { this.g.hud.toast(T('Con la policía encima, no.', 'Not with the police on your back.'), { kind: 'bad' }); return; }
      if (d.when && !this.g.clock.within(d.when[0], d.when[1])) { const h = d.when[0]; const ok = await this.g.hud.confirm(T(`Esto es para ${d.whenText?.es ?? 'más tarde'}. ¿Esperar hasta las ${this.g.clock.hhmm(h)}?`, `This one is for ${d.whenText?.en ?? 'later'}. Wait until ${this.g.clock.hhmm(h)}?`), T('Esperar', 'Wait'), T('Todavía no', 'Not yet')); if (!ok || !await this.g.passTime(h)) return; }
      if (!await this.g.guise.ask(d.who)) return;
    } finally { this.asking = false; } await this.start(d.id, undefined, undefined, false, true);
  }
  /** begin at a stage (default: the first). `resumed`: everybody has to be put in place */
  async start(id: string, stage?: string, vars?: Record<string, any>, resumed = !!stage, told = resumed): Promise<boolean> {
    const d = this.def(id); if (!d || this.active) return false; this.g.beforeMission(); const i = Math.max(0, stage ? d.stages.findIndex(s => s.id === stage) : 0); const flow = new Flow('mission ' + id, null); this.g.flows.add(flow); const scr = new Scr(this.g, id, flow); Object.assign(scr.vars, vars ?? {}); const A: Active = this.active = { def: d, scr, flow, stage: i, tries: 0, t0: this.g.time, end: null }; const back = this.state[id]; this.state[id] = 'active'; this.clearMarks(); this.g.ctx.events.emit('missionStart', { id, title: d.title, n: d.n }); if (!stage || i === 0) void this.g.hud.card({ title: d.title, sub: d.brief, kind: 'mission', dur: 4.5 });
    let ok = false; try { await this.g.guise.lend(d.who, told); if (this.g.who !== d.who && !resumed) await this.g.asLead(d.who, this.pos(d), d.yaw, true); ok = await this.loop(A, resumed); } catch (e) { if (!isCancel(e)) { console.error('[mission]', id, e); this.g.errors.push(`${id}: ${(e as any)?.message}`); } }
    flow.end(ok ? 'passed' : 'ended'); this.g.flows.delete(flow); if (this.active !== A) { scr.cleanup(false); return false; } this.g.setGoal(null); this.g.hud.timer(null); this.g.hud.bar(null); scr.cleanup(ok); this.active = null; if (ok) await this.pass(d, scr, A); else { this.state[id] = back === 'passed' ? 'passed' : 'available'; this.g.afterMission(false); } return ok;
  }
  private async loop(A: Active, resumed: boolean): Promise<boolean> {
    const { def: d, scr, flow } = A; let snap = plain(scr.vars), at = A.stage;
    for (; ;) {
      if (at !== A.stage) { at = A.stage; snap = plain(scr.vars); } else if (resumed) { for (const k of Object.keys(scr.vars)) delete scr.vars[k]; Object.assign(scr.vars, plain(snap)); }
      if (!flow.alive || A.end === 'quit') return false;
      const st = d.stages[A.stage]; scr.st.resumed = resumed; scr.st.failed = null; A.end = null; if (!st.nosave && !this.g.testing) void this.g.checkpoint(); let next: string | void | undefined, why: L | null = null, err: any = null;
      const k = new Flow(st.id, flow); const watch = k.run('watch', w => w.until(() => scr.st.failed || this.g.downReason || A.end, 'watch')).then(() => 'fail' as const, () => 'over' as const);
      const body = (async () => { try { const r = await k.run('body', b => st.run(scr.on(b))); return ['ok', r] as const; } catch (e) { if (e instanceof Fail) { scr.st.failed = e.reason; return ['fail', null] as const; } if (isCancel(e)) return ['cancel', null] as const; err = e; return ['error', null] as const; } })();
      const first = await Promise.race([body, watch.then(w => [w, null] as const)]); if (first[0] === 'ok') next = first[1] as any; k.end('stage over'); await body;
      if (!flow.alive) return false; const end = A.end as Active['end'];
      if (first[0] === 'ok' && !scr.st.failed) { A.tries = 0; resumed = false; const j = next ? d.stages.findIndex(s => s.id === next) : A.stage + 1; if (j < 0) throw new Error(`stage ${next} missing`); if (j >= d.stages.length) return true; A.stage = j; continue; }
      if (err) { console.error(`[mission ${d.id}/${st.id}]`, err); this.g.errors.push(`${d.id}/${st.id}: ${err?.message ?? err}`); why = T('Algo se enredó. Probemos otra vez.', 'Something got tangled up. Let us try again.'); }
      if (end === 'quit') return false; A.tries++; let act: 'retry' | 'quit' | 'skip' | 'ok' = end === 'retry' ? 'retry' : end === 'skip' ? 'skip' : 'retry';
      if (!end) { why ??= scr.st.failed ?? this.g.downReason ?? T('No salió.', 'It did not work out.'); this.g.ctx.events.emit('missionFailed', { id: d.id, title: d.title, reason: why }); this.g.stat('fails', 1); this.g.setGoal(null); this.g.hud.timer(null); this.g.hud.bar(null); await this.g.waitUp(flow); if (!flow.alive || (A.end as Active['end']) === 'quit') return false; act = await this.g.hud.missionEnd({ passed: false, title: d.title, reason: why, canSkip: A.tries >= 3 && A.stage < d.stages.length - 1 }); }
      if (!flow.alive || act === 'quit' || (A.end as Active['end']) === 'quit') return false; const retryFade = this.g.hud.fade(flow, 1, .35), serial = this.g.hud.fadeSerial; await retryFade; scr.cleanup(false); await this.g.freshen(); if (act === 'skip') { A.stage = Math.min(A.stage + 1, d.stages.length - 1); A.tries = 0; } resumed = true; void flow.sleep(.5).then(() => flow.until(() => !this.g.holds.has('switch') && !(this.g.ctx.player as any)?.moving, 'retry ground')).then(() => this.g.hud.releaseFade(serial, .6)).catch(() => { });
    }
  }
  private async pass(d: MissionDef, scr: Scr, A: Active) {
    const first = !this.passed(d.id) || !this.passedAt[d.id]; this.state[d.id] = 'passed'; this.passedAt[d.id] ??= this.g.clock.minutes; this.done[d.id] = { ...scr.vars }; const pay = first ? (d.reward ?? 0) + (scr.vars.bonus ?? 0) : 0; if (pay) this.g.economy.add(pay, d.title); if (first) { this.g.addRespect(d.respect ?? 3); for (const b in d.rep ?? {}) this.g.rep.add(b as Barrio, d.rep![b as Barrio]!, d.id); this.g.stat('missions', 1); } this.g.ctx.events.emit('missionPassed', { id: d.id, title: d.title, n: d.n });
    const min = Math.max(1, Math.round((this.g.time - A.t0) / 60)); const st = [{ label: T('Tiempo', 'Time'), value: `${min} min` }, ...(pay ? [{ label: T('Ganaste', 'You earned'), value: soles(pay) }] : []), ...((scr.vars.stats ?? []) as { label: L; value: string | L }[]).map(q => ({ label: q.label, value: typeof q.value === 'string' ? q.value : this.g.hud.t(q.value) }))]; void this.g.hud.missionEnd({ passed: true, title: d.title, reward: pay, stats: st, respect: d.respect ?? 3 }); this.g.afterMission(true); this.unlock(); try { await d.after?.(this.g, this.done[d.id]); } catch (e) { console.error('[mission after]', d.id, e); } const auto = this.defs.find(x => x.auto && this.state[x.id] === 'available' && x.need.includes(d.id)); if (auto) { this.soon = auto.id; this.g.after(3, () => { this.soon = ''; void this.start(auto.id); }); } else void this.g.save(0);
  }
  abandon() { if (this.active) this.active.end = 'quit'; } retry() { if (this.active) this.active.end = 'retry'; } skip() { if (this.active) this.active.end = 'skip'; }
  save() { return { state: Object.fromEntries(Object.entries(this.state).filter(([, v]) => v === 'passed')), done: this.done, at: this.passedAt, active: this.active ? { id: this.active.def.id, stage: this.active.def.stages[this.active.stage].id, vars: plain(this.active.scr.vars) } : null }; }
  /** returns the mission to resume */
  load(d: any): { id: string; stage: string; vars: any } | null { this.reset(); if (!d) return null; for (const k in d.state ?? {}) if (this.def(k)) this.state[k] = 'passed'; this.done = d.done ?? {}; this.passedAt = d.at ?? {}; for (const x of this.defs) { if (this.state[x.id] === 'locked' && x.need.every(n => this.passed(n))) this.state[x.id] = 'available'; if (this.state[x.id] !== 'locked') this.invited.add(x.id); } return d.active && this.def(d.active.id) ? d.active : null; }
}
/** keep only what JSON can hold */ export const plain = (o: any): any => { try { return JSON.parse(JSON.stringify(o, (_k, v) => typeof v === 'function' || (v && typeof v === 'object' && ('kind' in v && 'pos' in v)) ? undefined : v)); } catch { return {}; } };
export const near = (g: Game, p: V3Like, r: number) => d3(g.pos, p) < r;
