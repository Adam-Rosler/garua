// The mouth of a driver: recorded remarks (audio contexts), written lines with subtitle for everything else.
import type { Ctx } from '../../core/types'; import type { Line } from './lines';
const eye = (c: Ctx, p: ArrayLike<number>) => { const e = c.view?.pos; return e ? Math.hypot(e[0] - p[0], e[1] - p[1], e[2] - p[2]) : 1e9; };
/** says a written line aloud (subtitle when somebody is close enough to hear it); returns its length in seconds */
export function speak(ctx: Ctx, h: any, who: string, q: Line, far = 14): number {
  if (!h || h.removed || h.alive === false) return 0; const A: any = ctx.audio, r = A?.speech?.find?.('', q[0], h), d = r?.dur ?? Math.max(1.4, .55 + q[0].length * .061), near = eye(ctx, h.pos) < far || (h.seat?.v && h.seat.v === (ctx.player as any)?.vehicle); if (!near) return d; if (A?.line) { void A.line('', h, { who, es: q[0], en: q[1], dur: d, prio: 1, queue: false, subtitle: true }); return d; } (ctx.ui as any)?.subtitle?.(who, q[0], q[1], d + .3); return d; }
/** one of the recorded remarks of a situation; 0 = said nothing */
export function bark(ctx: Ctx, h: any, what: string, force = false): number { if (!h || h.removed || h.alive === false) return 0; return (ctx.audio as any)?.bark?.(what, h, force ? { force: true } : undefined) || 0; }
