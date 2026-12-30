// ctx.destruct: everything can break. Contract and semantics: docs/runtime/destruct.md
import type { Ctx, Damage, DestructService, Entity, System, V3Like, WallRef } from '../core/types';
import { Blasts } from './explode';
import { Cliff, type CliffOpt } from './cliff';
import { Collapses, type CollapseOpt } from './collapse';
import { Debris } from './debris';
import { Fires, type FireOpt } from './fire';
import { Glass, type GlassOpt } from './glass';
import { Joinery } from './joinery';
import { defineMats } from './mats';
import { Memory } from './memory';
import { Panels, type HitOpt, type HitOut, type HoleX } from './panels';
import { Props } from './props';
import { Rams } from './rams';
import { Structure } from './structure';

export class Destruct implements DestructService {
  debris: Debris; panels: Panels; glass: Glass; joinery: Joinery; rams: Rams; blasts: Blasts; props: Props; collapses: Collapses; structure: Structure; fires: Fires; memory: Memory; cliff: Cliff; ready: Promise<void>; private ok!: () => void;
  constructor(public ctx: Ctx) {
    this.ready = new Promise(r => this.ok = r); this.debris = new Debris(ctx); this.panels = new Panels(ctx, this.debris);
    this.glass = new Glass(ctx, this.panels, this.debris); this.joinery = new Joinery(ctx, { panels: this.panels, debris: this.debris, glass: this.glass }); this.panels.onOpening = (p, o, b) => { this.joinery.opening(p, o, b); this.glass.opening(p, o, b); };
    this.props = new Props(ctx, this.debris, this.glass);
    this.rams = new Rams(ctx, { panels: this.panels, debris: this.debris, barrier: (h, m) => this.joinery.barrier(h, m), pane: (h, d, J, v, r, by) => this.glass.ram(h, d, J, v, r, by), paneLimit: (h, m) => this.glass.limit(h, m), prop: (e, m, v, d, p, by) => this.props.ram(e, m, v, d, p, by), piece: (b, i, m, v, d, p, by) => this.props.ramPiece(b, i, m, v, d, p, by), fragile: (e, J, v, d, p, o) => this.props.fragile(e, J, v, d, p, o) });
    this.blasts = new Blasts(ctx, { panels: this.panels, debris: this.debris, joinery: (p, k, see, by) => this.joinery.blast(p, k, see, by), glass: (p, k, see, by) => this.glass.blast(p, k, see, by), props: (p, k, by) => this.props.blast(p, k, by), ignite: (p, r, k) => { this.fires.ignite(p, r, k, { flash: true }); } });
    this.collapses = new Collapses(ctx, { panels: this.panels, debris: this.debris, glass: this.glass, joinery: this.joinery, blast: (p, k, by) => this.glass.blast(p, k, () => 1, by), size: e => this.props.size(e), ram: (e, m, v, d, p, by) => this.props.crush(e, m, v, d, p, by) });
    this.structure = new Structure(ctx, { panels: this.panels, collapses: this.collapses }); this.panels.onChange = (p, ch, blow) => this.structure.onPanel(p, ch, blow); this.blasts.onBlast = (p, k) => this.structure.blast(p, k);
    this.fires = new Fires(ctx, { props: this.props, glass: this.glass, debris: this.debris, panels: this.panels, explode: (p, k, by) => this.explode(p, k, by) }); this.props.onHeat = (p, r, k) => { this.fires.ignite(p, r, k); }; this.props.onBang = (e, by) => this.fires.boom(e, by);
    this.cliff = new Cliff(ctx, this.debris); this.memory = new Memory(ctx, { cliff: this.cliff, panels: this.panels, debris: this.debris, glass: this.glass, joinery: this.joinery, props: this.props, collapses: this.collapses, structure: this.structure, fires: this.fires });
  }
  async init() { await Promise.all([defineMats(this.ctx), this.props.init()]); const P = this.ctx.physics as any; if (P?.ready) await P.ready; this.rams.init(); this.ok(); }
  // ---- queries of the builders
  state(bldg: string) { return this.panels.state(bldg); }
  holes(bldg: string): HoleX[] { return this.panels.state(bldg)?.holes ?? []; }
  // ---- damage
  /** a blow on a wall, a closed door, garage door or shutter in it, or a gate. energy in kJ; without a type and a size a small blow is a bullet */
  hitWall(w: WallRef, point: V3Like, dir: V3Like, energy: number, o: HitOpt = {}): HitOut { if (!o.type && o.r === undefined && energy < 20) o = { ...o, type: 'bullet' }; return this.joinery.hit(w, point, dir, energy, o) ?? this.panels.hit(w, point, dir, energy, o); }
  /** interiors: an outer door came off its hinges there and lies about as a board */
  doorGone(bldg: string, opening: number) { this.joinery.doorGone(bldg, opening); }
  /** target: physics hit, {bldg, opening, pane}, entity, or a free pane (PaneSpec) */
  breakGlass(target: any, point: V3Like, dir: V3Like, o?: GlassOpt): boolean { return this.glass.hit(target, point, dir, o); }
  /** furniture, street furniture, trees: d.amount in health points, d.impulse in N·s. true = it took notice */
  hitProp(prop: any, d: Damage): boolean { return this.props.hit(prop, d); }
  explode(p: V3Like, power: number, source: Entity | null = null, o?: any) { this.blasts.explode(p, power, source, o); }
  /** the building (or a part of it) comes down after some seconds of creaking. from = first storey that gives way, region = part of the outline (plan frame) */
  collapse(bldg: string, o: CollapseOpt = {}) { return this.collapses.start(bldg, o); }
  /** the seaward half of Parque Marea goes down to the beach road: 0 … .3 cracks, … .7 the outer strip with wall and lamps, … 1 the whole block. Call it with 0 some 20 s before; max = it holds from there on; instant = end state at once (loaded game) */
  cliffCollapse(progress: number, o: CliffOpt = {}): Promise<void> { return this.cliff.collapse(progress, o); }
  /** fire at p: r metres, heat 0…1; {fuel: seconds} for petrol and the like */
  ignite(p: V3Like, r = .5, heat = 1, o: FireOpt = {}) { return this.fires.ignite(p, r, heat, o); }
  /** water or foam; returns how many fires it reached */
  extinguish(p: V3Like, r = 1, k = 1) { return this.fires.extinguish(p, r, k); }
  update(dt: number) { this.panels.update(dt); this.fires.update(dt); this.joinery.update(dt); this.glass.update(dt); this.props.update(dt); this.structure.update(dt); this.collapses.update(dt); this.cliff.update(dt); this.debris.update(dt); this.memory.update(dt); }
  // ---- savegame
  save() { return this.memory.save(); }
  /** null = undamaged city */
  load(d: any) {
    this.blasts.clear();
    this.rams.clear();
    this.memory.load(d);
    (this.ctx.interiors as any)?.resetDamage?.(this.memory.gone.keys());
  }
  fixedUpdate(dt: number) { this.rams.flush(dt); this.props.flush(dt); this.blasts.update(dt); this.cliff.fixed(dt); }
  stats() { return { ...this.debris.stats(), buildings: this.panels.b.size, jobs: this.panels.jobs + this.glass.jobs + this.joinery.jobs + this.props.jobs + this.collapses.jobs, props: this.props.broken, jobMs: +this.panels.ms.toFixed(1), cliff: this.cliff.stats() }; }
}
export default (ctx: Ctx): System => { const d = new Destruct(ctx); ctx.destruct = d as any; return { name: 'destruct', init: () => d.init(), fixedUpdate: dt => d.fixedUpdate(dt), update: dt => d.update(dt) }; };
