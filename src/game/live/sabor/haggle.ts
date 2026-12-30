// Bargaining at a street stall. Pure arithmetic with a temper: the seller has a price on the board, a floor nobody sees and so much patience.
export type Mood = 'sonriente' | 'tranquilo' | 'picado';
export type Answer =
  | { k: 'deal'; price: number; yapa?: boolean }
  | { k: 'counter'; price: number }
  /** take it or leave it */ | { k: 'last'; price: number }
  | { k: 'no' }
  | { k: 'gone' };
export interface HaggleOpt { list: number; floor: number; /** 0..1: how well they know you */ loyal?: number; /** the ice is melting, the coals are dying: cheaper */ late?: boolean; rnd?: () => number }

export class Haggle {
  readonly list: number; readonly floor: number; ask: number; patience = 3; rounds = 0; final = false; over = false; private called = false; private asked = false; private rnd: () => number;
  constructor(o: HaggleOpt) {
    this.rnd = o.rnd ?? Math.random;
    const k = Math.min(1, Math.max(0, o.loyal ?? 0));
    this.list = Math.max(1, Math.round(o.list * (1 - .15 * k)));
    const f = o.floor * (o.late ? .84 : 1) * (1 - .14 * k) * (.97 + this.rnd() * .08);
    this.floor = Math.min(this.list, Math.max(1, Math.round(f))); this.ask = this.list;
  }
  get mood(): Mood { return this.patience >= 3 ? 'sonriente' : this.patience === 2 ? 'tranquilo' : 'picado'; }
  /** three sums worth saying out loud, highest first, all below what is being asked */
  offers(): number[] { if (this.final || this.over) return []; const L = [.88, .74, .56].map(k => Math.max(1, Math.round(this.ask * k))); return [...new Set(L)].filter(n => n < this.ask); }
  private end(price: number, yapa = false): Answer { this.over = true; this.ask = price; return { k: 'deal', price, ...(yapa ? { yapa } : {}) }; }
  accept(): Answer { return this.over ? { k: 'gone' } : this.end(this.ask); }
  offer(n: number): Answer {
    if (this.over) return { k: 'gone' }; n = Math.round(n); if (!(n > 0)) return { k: 'no' }; if (n >= this.ask) return this.end(this.ask); this.rounds++;
    if (this.final) return { k: 'last', price: this.ask };
    // a fair sum closes it; the first one is always tested once, because that is the game
    if (n >= this.floor && (this.rounds > 1 || n >= (this.floor + this.ask) / 2)) return this.end(n);
    this.patience -= n < this.floor * .62 ? 2 : 1; const goal = Math.max(this.floor, n);
    if (this.patience <= 0) { this.final = true; this.ask = Math.min(this.ask, Math.max(goal, Math.round(this.ask - (this.ask - goal) * .35))); return { k: 'last', price: this.ask }; }
    this.ask = Math.max(goal, Math.min(this.ask - 1, Math.round(this.ask - (this.ask - goal) * .55))); return { k: 'counter', price: this.ask };
  }
  /** "¿Y la yapa?" the little extra that comes with a price nobody argued about */
  yapa(): Answer { if (this.over) return { k: 'gone' }; if (this.asked) return { k: 'no' }; this.asked = true; if (this.ask >= this.list * .8 && this.patience >= 2) return this.end(this.ask, true); this.patience = Math.max(1, this.patience - 1); return { k: 'no' }; }
  /** turning round to go. Once, the seller calls you back */
  walk(): Answer { if (this.over) return { k: 'gone' }; if (!this.called && this.ask > this.floor && this.patience > 0) { this.called = true; this.final = true; this.ask = Math.max(this.floor, Math.round(this.floor + (this.ask - this.floor) * .25)); return { k: 'last', price: this.ask }; } this.over = true; return { k: 'gone' }; }
}
