// The city's emoliente cart comes with somebody else's name painted on it. Whoever stands behind one in this story gets their own.
import type { V3Like } from '../../../core/types';
import { quat } from '../../../core/math';
import type { Game } from '../../game';
import type { P3 } from '../../types';
import { sheet } from '../../dressing';
import { ahead, d2 } from '../../util';
import { EAVES, EMOLIENTE, PANEL } from './kinds';
import { paint } from './models';

export function nameplate(g: Game, at: V3Like, yaw: number, name: string): { move(at: V3Like, yaw: number): void; remove(): void } {
  const E = EMOLIENTE, spot = (p: V3Like, y: number, [turn, up, out]: number[]): P3 => ahead([p[0], p[1], p[2]], y + turn, out, 0, up);
  const all = [PANEL, ...EAVES].map((k, i) => ({ k, s: sheet(g, spot(at, yaw, k), yaw + k[0], k[3], k[4], i ? paint.own(name.toUpperCase(), E) : paint.front(E.title, name, E.ink, E.edge, E.paper), { kind: 'matte', res: i ? 320 : 420, dist: i ? 45 : 90 }) }));
  return { move(p, y) { for (const { k, s } of all) s.move(spot(p, y, k), quat.euler([0, 0, 0, 1], y + k[0], 0, 0)); }, remove() { for (const { s } of all) s.remove(); } };
}
/** Don Wili's cart stands at its corner from the first morning on, until the story takes it away */
export class Wili {
  private t = 0; private plate: { remove(): void } | null = null; constructor(private g: Game) { }
  update(dt: number) {
    if ((this.t -= dt) > 0) return; this.t = .5; const g = this.g; let q: { p: V3Like; yaw: number } | null = null;
    try { q = g.places.at('wili_cart'); } catch { } const cart: any = q && d2(q.p, g.pos) < 95 ? ((g.ctx.world as any)?.propsNear?.(q.p, 4) ?? []).find((r: any) => r.model === 'cart_emoliente' && r.state !== 'gone' && r.state !== 'broken') : null;
    if (cart && !this.plate) this.plate = nameplate(g, cart.pos, cart.yaw, 'Don Wili'); else if (!cart) this.clear();
  }
  clear() { this.plate?.remove(); this.plate = null; }
}
