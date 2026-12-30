// Sabor: the street kitchens of the neighbourhood. Carts with cooks and guests, haggling, food that heals, food that comes to you, and a night at the grill.
import type { Game } from '../../game';
import type { BarrioModule, BarrioService } from '../barrio';
import { Stalls } from './stalls';
import { Delivery } from './delivery';
import { Wili } from './plate';
import { brasa } from './brasa';
import { ITEMS } from '../../items';
import { T } from '../../util';
import { effect } from './food';
import { own, wrong } from './events';

export class Sabor implements BarrioService {
  readonly stalls: Stalls; readonly delivery: Delivery; private wili: Wili; private off: (() => void) | null = null; constructor(readonly g: Game) { this.stalls = new Stalls(g); this.delivery = new Delivery(g); this.wili = new Wili(g);
    // eaten out of the bag: say what it did, in the same words as at the cart
    this.off = g.ctx.events.on('itemUsed', (e: any) => { const d = ITEMS[e?.id]; if (!d || e.table || !/^(food|drink)$/.test(d.kind)) return; const x = effect(d); g.hud.toast(T(`${d.name.es}: ${x.es}`, `${d.name.en}: ${x.en}`), { kind: 'good', icon: 'food' }); }) as any; }
  update(dt: number) { if (this.g.started) { this.stalls.update(dt); this.wili.update(dt); } }
  clear() { this.stalls.clear(); this.delivery.stop(); this.wili.clear(); } reset() { this.clear(); } dispose() { this.clear(); this.off?.(); this.off = null; if (live.get(this.g) === this) live.delete(this.g); }
}
const live = new WeakMap<Game, Sabor>();
/** the one kitchen of this game */
export const service = (g: Game): Sabor => { let s = live.get(g); if (!s) live.set(g, s = new Sabor(g)); return s; };
/** opens the ordering screen (menu, basket, status of the ride). Call it from the phone; it closes the phone by itself */
export function orderFood(g: Game): void { void service(g).delivery.show(); }
/** for the phone: is somebody on the way, and how far */
export const foodStatus = (g: Game) => { const d = service(g).delivery; return { busy: d.busy, state: d.state, left: d.left, text: d.status() }; };
own.busy = g => !!live.get(g)?.delivery.busy;
export const sabor: BarrioModule = { activities: g => [brasa(g, () => service(g).stalls)], events: [wrong], mount: g => service(g) };
