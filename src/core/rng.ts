/** Deterministic randomness: everything procedural must come from here, seeded by stable ids. */
export function hash32(...n: number[]): number { let h = 0x811c9dc5; for (const v of n) { let x = (Math.fround(v) === v && Number.isInteger(v) ? v : Math.round(v * 1024)) | 0; x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); x ^= x >>> 16; h = Math.imul(h ^ x, 0x01000193); h ^= h >>> 13; } h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h ^= h >>> 13; return h >>> 0; }
export function hashStr(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export const hash01 = (...n: number[]) => hash32(...n) / 4294967296;
export class Rng {
  private s: number; constructor(seed: number | string) { this.s = (typeof seed === 'string' ? hashStr(seed) : hash32(seed)) >>> 0; }
  next(): number { let t = (this.s = (this.s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); } int(a: number, b: number) { return Math.floor(this.range(a, b + 1)); } bool(p = .5) { return this.next() < p; }
  pick<T>(a: readonly T[]): T { return a[Math.min(a.length - 1, Math.floor(this.next() * a.length))]; }
  weighted<T>(a: readonly (readonly [T, number])[]): T { let s = 0; for (const x of a) s += x[1]; let r = this.next() * s; for (const x of a) { r -= x[1]; if (r <= 0) return x[0]; } return a[a.length - 1][0]; }
  gauss(m = 0, sd = 1) { return m + sd * Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(6.283185307 * this.next()); }
  shuffle<T>(a: T[]): T[] { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; } fork(k: number | string) { return new Rng(hash32(this.s, typeof k === 'string' ? hashStr(k) : k)); }
}
