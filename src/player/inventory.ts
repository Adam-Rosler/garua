// Pockets: food, drinks, medicine, keepsakes. What an item is comes from ctx.game.items; weapons live in ctx.combat.
import type { V3Like } from '../core/types';
import type { Player } from './player';
import { nourish } from '../game/live/sabor/food';
interface Def { id: string; name: { es: string; en: string }; kind?: string; hp?: number; stamina?: number; armor?: number; model?: string }
/** used when the game system is not loaded, and for props of the animations */
const BASIC: Record<string, Def> = {
  agua: { id: 'agua', name: { es: 'Agua', en: 'Water' }, kind: 'drink', stamina: .5, hp: 4, model: 'bottle_water' }, gaseosa: { id: 'gaseosa', name: { es: 'Gaseosa amarilla', en: 'Yellow soda' }, kind: 'drink', stamina: .7, hp: 6, model: 'bottle_soda' }, emoliente: { id: 'emoliente', name: { es: 'Emoliente caliente', en: 'Hot emoliente' }, kind: 'drink', stamina: 1, hp: 14, model: 'cup' }, cafe: { id: 'cafe', name: { es: 'Café pasado', en: 'Coffee' }, kind: 'drink', stamina: 1, hp: 5, model: 'coffee_cup' },
  butifarra: { id: 'butifarra', name: { es: 'Butifarra', en: 'Butifarra sandwich' }, kind: 'food', hp: 35, model: 'sandwich' }, empanada: { id: 'empanada', name: { es: 'Empanada', en: 'Empanada' }, kind: 'food', hp: 20, model: 'empanada' }, picarones: { id: 'picarones', name: { es: 'Picarones', en: 'Picarones' }, kind: 'food', hp: 25, stamina: .4, model: 'plate' }, botiquin: { id: 'botiquin', name: { es: 'Botiquín', en: 'First-aid kit' }, kind: 'med', hp: 100, model: 'first_aid' }, chaleco: { id: 'chaleco', name: { es: 'Chaleco antibalas', en: 'Body armour' }, kind: 'armor', armor: 100 },
};
type Barred = 'dead' | 'down' | 'place' | 'hands';
export class Inventory {
  items: Record<string, number> = {}; busy = false; /** something held with both hands (missions) */ carrying: { model: string; prop: any } | null = null; private prop: { remove(): void } | null = null; private t = 0; private T = 0; private pend: { d: Def; at: number } | null = null; private clip: { ent: object; name: string | null } | null = null;
  constructor(private P: Player) { }
  get weapons(): { id: string; ammo: number; clip: number }[] { const l = (this.P.ctx.combat as any)?.loadout?.(this.P.ent); return l?.items ? l.items.map((w: any) => ({ id: w.id, clip: w.mag ?? 0, ammo: w.reserve ?? 0 })) : []; }
  def(id: string): Def | null { const G: any = this.P.ctx.game; const L = G?.items; const d = Array.isArray(L) ? L.find((x: any) => x.id === id) : L?.[id]; return d ?? BASIC[id] ?? null; }
  has(id: string) { return (this.items[id] ?? 0) > 0; } count(id: string) { return this.items[id] ?? 0; }
  add(id: string, n = 1) { const C: any = this.P.ctx.combat; if (C?.weapons?.[id]) { C.give?.(this.P.ent, id, n > 1 ? n : undefined); return; } this.items[id] = Math.max(0, (this.items[id] ?? 0) + n); if (!this.items[id]) delete this.items[id]; this.P.ctx.events.emit('item', { id, n, total: this.items[id] ?? 0 }); }
  take(id: string, n = 1) { if ((this.items[id] ?? 0) < n) return false; this.add(id, -n); return true; }
  select(id: string) { const C: any = this.P.ctx.combat; if (C?.weapons?.[id]) C.equip?.(this.P.ent, id); else void this.use(id); }
  /** why nothing can be eaten or bandaged right now; null = go ahead */
  private get barred(): Barred | null {
    const P = this.P;
    if (P.vitals.dead || P.vitals.busted) return 'dead';
    if (P.state === P.vitals.down) return 'down';
    if (P.state === P.swim || P.state === P.climb || P.state === P.glide) return 'place';
    return this.carrying || P.ride.busy ? 'hands' : null;
  }
  /** eat, drink, bandage: the effect comes when the hand reaches the mouth, moving on slowly is allowed */
  use(id: string): boolean {
    const P = this.P, d = this.def(id);
    if (!d || !this.has(id) || this.busy || this.barred || P.aiming) return false;
    if (d.kind === 'armor') {
      if (!this.take(id)) return false;
      P.ent.armor = Math.max(P.ent.armor, d.armor ?? 100);
      P.play(['put_on_vest', 'adjust_clothes'], { upper: true });
      P.ctx.events.emit('itemUsed', { id });
      return true;
    }
    if (!d.hp && !d.stamina && d.kind !== 'food' && d.kind !== 'drink') return false;
    if (!this.take(id)) return false;
    const med = d.kind === 'med', drink = d.kind === 'drink';
    const clips = med ? ['bandage', 'treat_self', '$_idle_neutral_02'] : drink ? ['drink', '$_drink_drinking', 'eat'] : ['eat', 'eat_sandwich', '$_drink_drinking'];
    this.busy = true; this.t = 0; this.T = med ? 3.2 : drink ? 3 : 3.6;
    if (!P.play(clips, { upper: true, fade: .3, dur: this.T })) this.T = 1.2;
    this.clip = { ent: P.ent, name: P.clip(clips) };
    this.pend = { d, at: this.T * .55 };
    if (d.model) try { this.prop = P.ent.attach(d.model, 'grip_r') as any; } catch { this.prop = null; }
    P.ctx.audio?.play?.(drink ? 'drink' : med ? 'bandage' : 'eat', { follow: P.ent, gain: .6 });
    return true;
  }
  /** What heals best for the health that is missing: as much as possible without wasting a big one on a scratch. */
  best(): string | null {
    const miss = Math.max(1, 100 - this.P.ent.hp);
    let best: string | null = null, score = -1e9;
    for (const id in this.items) {
      const hp = this.has(id) ? this.def(id)?.hp ?? 0 : 0;
      if (hp <= 0) continue;
      const s = Math.min(hp, miss) - Math.max(0, hp - miss) * .25;
      if (s > score) { score = s; best = id; }
    }
    return best;
  }
  /** One key heals. Whatever happens is announced, so the HUD can say why nothing did. */
  quick(): boolean {
    const P = this.P, id = this.best();
    const why: Barred | 'busy' | 'full' | 'none' | 'aim' | null = this.busy ? 'busy' : this.barred ?? (P.ent.hp > 99 ? 'full' : !id ? 'none' : P.aiming ? 'aim' : null);
    const ok = !why && this.use(id!);
    P.ctx.events.emit('quickHeal', { who: P.ent, ok, why: ok ? null : why ?? 'hands', id });
    return ok;
  }
  /** what is being eaten or bandaged, and how far it is from working (0..1) */
  get using(): { def: Def; k: number } | null { return this.pend ? { def: this.pend.d, k: Math.min(1, this.t / this.pend.at) } : null; }
  frame(dt: number) {
    if (!this.busy) return;
    const P = this.P, I = P.ctx.input;
    // Fighting comes first: raising the hands again puts an unused kit back in the bag.
    const fight = !P.locked && !P.vehicle && (I.pressed('fire') || I.pressed('aim'));
    if (this.pend && (this.barred || fight)) { this.cancel(); return; }
    this.t += dt;
    if (this.pend && this.t >= this.pend.at) {
      const d = this.pend.d, hp = P.ent.hp;
      this.pend = null;
      if (d.kind === 'food' || d.kind === 'drink') nourish(P, d);
      else {
        if (d.hp) P.heal(d.hp);
        if (d.stamina) P.stamina = Math.min(1, P.stamina + d.stamina);
      }
      if (d.kind === 'med') { P.vitals.legs = 1; /* a bandage also stops the bleeding */ (P.ctx.combat as any)?.heal?.(P.ent, 0); }
      P.ctx.events.emit('itemUsed', { id: d.id, hp: P.ent.hp - hp });
    }
    if (this.t >= this.T) this.stop();
  }
  /** broken off before it worked: nothing was used up */
  private cancel() {
    const d = this.pend?.d;
    if (d) this.items[d.id] = (this.items[d.id] ?? 0) + 1;
    if (this.clip?.name) (this.clip.ent as any).stop?.(this.clip.name, .2);
    this.stop();
  }
  private stop() { this.busy = false; this.prop?.remove(); this.prop = this.clip = null; this.pend = null; }
  carry(model: string | null) { this.carrying?.prop?.remove?.(); this.carrying = null; if (model) { let prop: any = null; try { prop = this.P.ent.attach(model, 'grip_r', [0, 0, 0]); } catch { } this.carrying = { model, prop }; } }
  confiscate() { const C: any = this.P.ctx.combat; if (C?.take) C.take(this.P.ent); }
  /** something still on its way to the mouth has not been used yet */
  save() { const items = { ...this.items }, d = this.pend?.d; if (d) items[d.id] = (items[d.id] ?? 0) + 1; return { items }; }
  load(s: any) { this.pend = null; if (this.busy) this.cancel(); this.carry(null); this.items = { ...(s?.items ?? {}) }; }
}
export type { V3Like };
