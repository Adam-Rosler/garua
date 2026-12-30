import { hits, type Block } from './buildings';

export interface Disk { x: number; z: number; body: number; y?: number }
type Shape = Block | Disk;

const PAD = 1.3;
/** A post further above or below than this stands on another floor. */
const STOREY = 2.1;
const cell = (x: number) => Math.floor(x / 8);

/** A single hash lookup for the camera and ordinary walking / driving probes.
 * Padding belongs to the index only. Fine tests always use the requested radius.
 * With a height, a lamp on a bridge does not stop a car on the road below it. */
export class Obstacles {
  private cells = new Map<number, Shape[]>();

  index(shape: Shape, add: boolean) {
    const disk = 'body' in shape;
    if (disk ? !shape.body : !shape.solid) return;
    const left = cell((disk ? shape.x - shape.body : shape.x0) - PAD);
    const right = cell((disk ? shape.x + shape.body : shape.x1) + PAD);
    const top = cell((disk ? shape.z - shape.body : shape.z0) - PAD);
    const bottom = cell((disk ? shape.z + shape.body : shape.z1) + PAD);
    for (let j = top; j <= bottom; j++) for (let i = left; i <= right; i++) {
      const id = j * 2048 + i;
      const list = this.cells.get(id);
      if (add) {
        if (list) list.push(shape);
        else this.cells.set(id, [shape]);
      } else if (list) {
        const at = list.indexOf(shape);
        if (at !== -1) list.splice(at, 1);
        if (!list.length) this.cells.delete(id);
      }
    }
  }

  blocked(x: number, z: number, radius: number, y?: number): boolean {
    const extra = Math.max(0, radius - PAD);
    const left = cell(x - extra), right = cell(x + extra);
    const top = cell(z - extra), bottom = cell(z + extra);
    for (let j = top; j <= bottom; j++) for (let i = left; i <= right; i++) {
      const list = this.cells.get(j * 2048 + i);
      if (!list) continue;
      for (const s of list) {
        if ('body' in s) {
          if (y !== undefined && s.y !== undefined && Math.abs(s.y - y) > STOREY) continue;
          if ((x - s.x) ** 2 + (z - s.z) ** 2 < (s.body + radius) ** 2) return true;
        } else if (hits(s, x, z, radius)) return true;
      }
    }
    return false;
  }
}
