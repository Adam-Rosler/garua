// The life model supplies ordinary customers and staff. Only the story's familiar
// shopkeepers and the leads' own flats need an exception to its occupancy rules.
import type { Actor } from '../core/types';
import type { Body } from './cast';
import type { Game } from './game';
import type { Till } from './shops';
import { d2 } from './util';

const keepers = [
  { place: 'bodega', id: 'elvira', name: 'Doña Elvira', after: 'm05' },
  { place: 'wash', id: 'chato', name: 'Chato', after: 'm03' },
];
type Keeper = { key: string; unit: number; body: Body; release?: () => void };

export class Residents {
  private shop: Keeper | null = null;
  private flats = new Map<string, () => void>();
  private timer = 0;
  constructor(private g: Game) { }

  /** Only this counter may use the resident. A scene's copy belongs to that scene. */
  at(t: Till): Actor | null {
    const k = this.shop;
    if (!k || k.key !== t.key || k.unit !== t.unit || !k.body.alive || k.body.a.ragdoll ||
        Math.abs(k.body.pos[1] - t.c[1]) > 1 || d2(k.body.pos, t.c) > 1.6) return null;
    return k.body.a;
  }

  update(dt: number) {
    const g = this.g, peds: any = g.ctx.peds;
    if (g.story.active || g.cine.active || !g.started) this.leave();
    if ((this.timer -= dt) > 0) return;
    this.timer = .35;
    const wanted = new Set<string>();
    if (peds?.reserve) for (const p of g.estate.list) {
      if (!p.owned || p.kind !== 'flat' || !p.unit || d2(p.pos, g.pos) > 70) continue;
      const u = p.unit, key = p.bldg + '/' + u.level + '/' + u.id;
      wanted.add(key);
      if (!this.flats.has(key)) this.flats.set(key, peds.reserve(p.bldg, u.level, u.id));
    }
    for (const [key, release] of this.flats) if (!wanted.has(key)) { release(); this.flats.delete(key); }

    if (!g.started || g.story.active || g.cine.active || g.shops.busy || g.downReason) return;
    for (const def of keepers) {
      const place = g.places.raw[def.place];
      if (!place || !g.story.passed(def.after)) continue;
      const t = g.shops.tills.find(t => t.bldg === place.b && t.cat === place.cat && t.name === place.name &&
        t.kind !== 'table' && t.open && t.unit !== undefined && d2(g.pos, t.c) < 22);
      if (!t || t.unit === undefined) continue;
      if (this.shop?.key === t.key && this.shop.unit === t.unit && this.shop.body.alive) return;
      this.leave();
      if (g.cast.find(def.id) || !g.ctx.actors) return;
      const release = peds?.reserve?.(t.bldg, t.level, t.unit);
      try {
        const body = g.cast.spawn(def.id, t.c, t.yaw, { name: def.name });
        this.shop = { key: t.key, unit: t.unit, body, release };
      } catch (e) { release?.(); console.warn('[residents] keeper unavailable', def.id, e); }
      return;
    }
    this.leave();
  }

  private leave() {
    const k = this.shop;
    if (!k) return;
    this.shop = null;
    k.release?.();
    this.g.cast.drop(k.body);
  }

  clear() {
    this.leave();
    for (const release of this.flats.values()) release();
    this.flats.clear();
    this.timer = 0;
  }
}
