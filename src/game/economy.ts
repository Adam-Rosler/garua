import type { Bank, L, Movement } from './types'; import type { Game } from './game'; import { T } from './util'; import { clamp } from '../core/math'; import { assets } from './live/negocio/rules';
const toL = (w?: string | L): L => !w ? T('Movimiento', 'Payment') : typeof w === 'string' ? T(w, w) : w;
/** cash in the pocket, one bank account with a debit card, one loan */
export class Economy implements Bank {
  cash = 0; balance = 0; movements: Movement[] = []; loan: { owed: number; due: number } | null = null; private warned = 0;
  constructor(private g: Game) { this.reset(); }
  reset() { this.cash = 86; this.balance = 412; this.movements = []; this.loan = null; }
  get worth() { return this.cash + this.balance; }
  private log(amount: number, why: L, account: 'cash' | 'bank') { this.movements.unshift({ t: this.g.clock.minutes, amount: Math.round(amount * 100) / 100, why, account }); if (this.movements.length > 120) this.movements.length = 120; }
  /** positive: cash in. negative: cash first, the rest from the card; false and no change when both are not enough */
  add(n: number, why?: string | L): boolean {
    n = Math.round(n * 10) / 10; if (!n) return true; const w = toL(why);
    if (n < 0) { const need = -n; if (this.cash + this.balance < need - 1e-6) return false; const c = Math.min(this.cash, need); this.cash -= c; if (c) this.log(-c, w, 'cash'); if (need - c > 1e-6) { this.balance -= need - c; this.log(-(need - c), w, 'bank'); } this.g.stat('spent', need); }
    else { this.cash += n; this.log(n, w, 'cash'); this.g.stat('earned', n); }
    this.cash = Math.round(this.cash * 100) / 100; this.balance = Math.round(this.balance * 100) / 100;
    this.g.ctx.events.emit('money', { delta: n, total: this.cash, bank: this.balance, why: w }); return true;
  }
  /** straight to the account (salaries, app payments) */
  credit(n: number, why: L) { this.balance = Math.round((this.balance + n) * 100) / 100; this.log(n, why, 'bank'); this.g.stat('earned', n); this.g.ctx.events.emit('money', { delta: n, total: this.cash, bank: this.balance, why, account: 'bank' }); }
  /** somebody grabbed the wallet */ lose(share: number, why: L) { const n = Math.floor(this.cash * share); if (n > 0) { this.cash -= n; this.log(-n, why, 'cash'); this.g.ctx.events.emit('money', { delta: -n, total: this.cash, bank: this.balance, why }); } return n; }
  deposit(n: number) { n = Math.floor(n); if (n <= 0 || n > this.cash) return false; this.cash -= n; this.balance += n; this.log(n, T('Depósito', 'Deposit'), 'bank'); this.g.ctx.events.emit('money', { delta: 0, total: this.cash, bank: this.balance, why: T('Depósito', 'Deposit') }); return true; }
  withdraw(n: number) { n = Math.floor(n); if (n <= 0 || n > this.balance) return false; this.balance -= n; this.cash += n; this.log(-n, T('Retiro', 'Withdrawal'), 'bank'); this.g.ctx.events.emit('money', { delta: 0, total: this.cash, bank: this.balance, why: T('Retiro', 'Withdrawal') }); return true; }
  get loanMax() { return this.loan ? 0 : Math.round(clamp(800 + (this.g.respect ?? 0) * 45 + this.g.properties.filter(p => p.owned).length * 4000 + assets(this.g.acts?.data?.negocio), 800, 30000) / 100) * 100; }
  takeLoan(n: number) { n = Math.floor(n); if (this.loan || n <= 0 || n > this.loanMax) return false; this.loan = { owed: Math.round(n * 1.12), due: this.g.clock.minutes + 14 * 1440 }; this.warned = 0; this.credit(n, T('Préstamo Tumi Fácil', 'Tumi Easy loan')); return true; }
  payLoan(n: number) { const l = this.loan; if (!l) return false; n = Math.min(Math.floor(n), l.owed); if (n <= 0 || !this.add(-n, T('Pago de préstamo', 'Loan payment'))) return false; l.owed -= n; if (l.owed <= 0) { this.loan = null; this.g.addRespect(2); } return true; }
  /** once per game hour */
  hourly() { const l = this.loan; if (!l) return; const left = l.due - this.g.clock.minutes; if (left < 1440 && !this.warned) { this.warned = 1; this.g.phone.push('banco', T(`Hola. Tu préstamo de S/ ${l.owed} vence mañana. No es una amenaza: es un recordatorio con corbata.`, `Hi. Your S/ ${l.owed} loan is due tomorrow. This is not a threat: it's a reminder wearing a tie.`)); }
    if (left < 0 && this.warned < 2) { this.warned = 2; const fee = Math.round(l.owed * .1); l.owed += fee; l.due += 7 * 1440; this.g.addRespect(-2); this.g.phone.push('banco', T(`Tu préstamo venció. Sumamos S/ ${fee} de mora y una semana de plazo. De nada.`, `Your loan is overdue. We added a S/ ${fee} late fee and one more week. You're welcome.`)); this.warned = 0; } }
  save() { return { cash: this.cash, balance: this.balance, movements: this.movements.slice(0, 60), loan: this.loan }; }
  load(d: any) { this.reset(); if (!d) return; this.cash = +d.cash || 0; this.balance = +d.balance || 0; this.movements = d.movements ?? []; this.loan = d.loan ?? null; }
}
