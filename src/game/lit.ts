import type { Ctx, V3Like } from '../core/types';
type Light = [day: number, lamp: number, emission: number, sky: number];
const OPEN: Light = [0, 0, 1, 1];
interface Item { pos: V3Like; inst(): number; keep?(l: Light): void }
/** Things that scripts put into a room take the light of that room, as people do (actors/index.ts, light). The renderer's own default is the open sky:
 *  with it a cardboard sign in a market hall is a thousand times brighter than the hall. Rooms stream in and lamps are switched, so every thing is asked again now and then. */
export class Lit {
  private all: Item[] = []; private i = 0; constructor(private ctx: Ctx) { }
  at(p: V3Like): Light { const l = this.ctx.interiors?.light?.(p); return l ? [l.day ?? 0, l.lamp ?? 0, 1, l.sky ?? 0] : OPEN; }
  private set(o: Item) { const n = o.inst(), l = this.at(o.pos); o.keep?.(l); if (n >= 0) this.ctx.gfx?.scene?.setLight?.(n, l[0], l[1], l[2], l[3]); }
  /** returns the way out */ add(o: Item): () => void { this.all.push(o); this.set(o); return () => { const k = this.all.indexOf(o); if (k >= 0) this.all.splice(k, 1); }; }
  /** a few per frame */ tick() { for (let n = Math.min(12, this.all.length); n > 0; n--) { this.i = (this.i + 1) % this.all.length; this.set(this.all[this.i]); } }
}
