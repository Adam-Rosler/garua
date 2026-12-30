import type { Art } from './items';
export function paintArt(g: OffscreenCanvasRenderingContext2D, w: number, h: number, a: Art) { g.fillStyle = '#cbb99a'; g.fillRect(0, 0, w, h); void a; }
