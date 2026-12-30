// Things in the hand that belong to a clip: play({ clip, prop: true }) or prop: 'cup_togo'. Models: the shared hand items (src/ai/peds/gearmodels.ts, grip frame) and the prop packs of the world.
import type { Ctx } from '../core/types'; import type { Human } from './human'; import type { Clip } from './clips'; import type { ModelHandle } from '../gfx/scene';
interface Held { id: string; bone?: string; pos?: number[]; quat?: number[]; /** stays upright although the hand turns */ up?: number }
const r90x = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
/** clip name or prop word → model */
const BY: [RegExp, Held][] = [
  [/cell_phone|phone|selfie|take_picture|text/, { id: 'phone', pos: [.012, .012, .012] }], [/umbrella/, { id: 'umbrella', up: .7 }], [/newspaper/, { id: 'newspaper' }], [/documents|clipboard/, { id: 'ph:clipboard', bone: 'grip_l', pos: [.02, .04, .1] }], [/smoke/, { id: 'cigarette' }], [/drink_|drink$|coffee/, { id: 'cup_togo', pos: [.02, .02, 0], up: .8 }], [/water|bottle/, { id: 'water', pos: [.01, .02, 0], up: .8 }], [/eat_stand|sandwich|^eat/, { id: 'sandwich', pos: [.03, 0, .03] }], [/tray/, { id: 'tray', bone: 'grip_l', pos: [0, .05, 0], up: 1 }], [/read_stand|book/, { id: 'book' }], [/carry_box|lift_box/, { id: 'cardboard_box', bone: 'spine3', pos: [0, .38, 0] }], [/sweep|broom|mop/, { id: 'broom', quat: r90x }], [/hammer/, { id: 'ph:hammer_wood' }], [/guitar/, { id: 'guitar' }] ];
export class Props {
  private models: any = null; private asked: Promise<any> | null = null; constructor(private ctx: Ctx, private svc: any) { }
  /** model by id: hand items, world prop packs, registered models */
  model(id: string): ModelHandle | null | Promise<ModelHandle | null> { const S = this.ctx.gfx.scene, d = S.model(id) ?? S.model('props/' + id) ?? S.model('ped/' + id); if (d) return d; if (this.models) return this.models.get(id) ?? this.wait(id); return (this.asked ??= import('../ai/peds/gearmodels').then(m => { this.models = new m.GearModels(this.ctx); })).then(() => this.models.get(id) ?? this.wait(id)); }
  /** pack models arrive a little later */
  private async wait(id: string): Promise<ModelHandle | null> { if (!this.models?.has(id)) return null; for (let i = 0; i < 80; i++) { const h = this.models.get(id); if (h) return h; await new Promise(r => setTimeout(r, 100)); if (i > 5 && !this.models.has(id)) return null; } return null; }
  /** props for a clip; null when nothing belongs to it */
  hold(h: Human, c: Clip, what: boolean | string, flip = false): { remove(): void } | null { const word = typeof what === 'string' ? what : String(c.meta.prop ?? c.name), e = BY.find(b => b[0].test(word))?.[1] ?? (typeof what === 'string' ? { id: what } as Held : null); if (!e) return null; let bone = e.bone ?? (c.meta.mask === 'arm_l' || this.svc.lib.hand(c) < 0 ? 'grip_l' : 'grip_r'); if (flip) bone = bone.endsWith('_l') ? bone.slice(0, -1) + 'r' : bone.endsWith('_r') ? bone.slice(0, -1) + 'l' : bone; const a = this.svc.attach(h, e.id, bone, e.pos, e.quat); a.up = e.up ?? 0; return a; }
}
