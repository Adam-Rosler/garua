// The phone from the inside: people one can write to, conversations with replies, messages that arrive later, calls that do something.
import { leadName, standIn } from '../player/identity';
import { OWN_ORIGINS } from '../player/own';
import type { Contact, L, Msg, PhoneData, Reply, Thread } from './types'; import type { Game } from './game'; import { Flow, isCancel } from './flow'; import { CHATS, CONTACTS, CALLS } from './chats'; import { T } from './util';
interface Later { at: number; contact: string; text: L; chat?: string; pic?: string }
export class Phone implements PhoneData {
  threads: Thread[] = []; private queue: Later[] = []; private seen = new Set<string>(); private met = new Set<string>(); calling: string | null = null; private callFlow: Flow | null = null; private next = 0;
  constructor(private g: Game) { this.reset(); }
  reset() { this.threads = []; this.queue = []; this.seen.clear(); this.met = new Set(['elvira', 'wili', 'chato', 'jaloo', 'banco', 'mecanico', 'taxi']); this.callFlow?.end('reset'); this.calling = null; }
  name(id: string) { if (id === 'maca' || id === 'teo') return leadName(this.g.ctx, id); return CONTACTS[id]?.name ?? id; }
  get unread() { let n = 0; for (const t of this.threads) n += t.unread; return n; }
  /** the number is in the address book from now on */ meet(id: string) { this.met.add(id); }
  knows(id: string) { return this.met.has(id); }
  get contacts(): Contact[] { const w = this.g.who, o: Contact[] = []; for (const id of this.met) { const c = CONTACTS[id]; if (c && id !== w) o.push({ id, name: c.name, role: c.role, seed: c.seed, available: !this.calling && !!CALLS[id]?.(this.g) }); } const other = w === 'maca' ? 'teo' : 'maca'; if (this.g.flags.duo) o.push({ id: other, name: this.name(other), role: standIn(this.g.ctx, other) ? OWN_ORIGINS[standIn(this.g.ctx, other)!.origin].title : other === 'teo' ? T('Piloto de parapente', 'Paraglider pilot') : T('Taxista, turno noche', 'Cabbie, night shift'), seed: other === 'teo' ? 7002 : 7001, available: true }); return o.sort((a, b) => a.name.localeCompare(b.name)); }
  private thread(id: string): Thread { let t = this.threads.find(x => x.id === id); if (!t) { t = { id, name: this.name(id), seed: CONTACTS[id]?.seed ?? 1, msgs: [], unread: 0, replies: [] }; this.threads.unshift(t); } else if (this.threads[0] !== t) { this.threads.splice(this.threads.indexOf(t), 1); this.threads.unshift(t); } return t; }
  /** a message arrives now */
  push(contact: string, text: L, replies: Reply[] = [], pic?: string) { this.met.add(contact); const t = this.thread(contact), m: Msg = { from: contact, text, t: this.g.clock.minutes, pic }; t.msgs.push(m); if (t.msgs.length > 60) t.msgs.splice(0, t.msgs.length - 60); t.unread++; if (replies.length) t.replies = replies; this.g.ctx.events.emit('message', { thread: contact, msg: m }); const u: any = this.g.ctx.ui; if (this.g.started && !(u?.phone?.isOpen && u.phone.app === 'messages')) this.g.hud.notify(t.name, text); }
  /** … after `s` seconds of play, and not in the middle of a scene */ later(contact: string, text: L, s = 0, chat?: string) { this.queue.push({ at: this.g.time + s, contact, text, chat }); }
  /** start a written conversation (chats.ts) once */
  chat(id: string, s = 0, again = false): boolean { const c = CHATS[id]; if (!c || (!again && this.seen.has(id))) return false; this.seen.add(id); this.later(c.from, c.text, s, id); return true; }
  had(id: string) { return this.seen.has(id); }
  read(id: string) { const t = this.threads.find(x => x.id === id); if (t && t.unread) { t.unread = 0; this.g.ctx.events.emit('messageRead', { thread: id }); } }
  reply(id: string, rid: string) {
    const t = this.threads.find(x => x.id === id), r = t?.replies.find(x => x.id === rid); if (!t || !r) return; t.replies = []; t.unread = 0; t.msgs.push({ from: 'me', text: r.text, t: this.g.clock.minutes }); this.g.ctx.events.emit('message', { thread: id, msg: t.msgs[t.msgs.length - 1] });
    const [cid, k] = rid.split('/'), o = CHATS[cid]?.replies?.[+k]; if (!o) return; try { o.do?.(this.g); } catch (e) { console.error('[phone]', rid, e); } if (o.then) this.later(id, o.then, 2.5 + Math.min(5, o.then.es.length * .035)); if (o.chat) this.chat(o.chat, 4);
  }
  update() {
    if (this.g.time < this.next) return; this.next = this.g.time + .25; if (!this.queue.length || this.g.cine.active || this.calling) return; const now = this.g.time; let i = -1; for (let k = 0; k < this.queue.length; k++) if (this.queue[k].at <= now && (i < 0 || this.queue[k].at < this.queue[i].at)) i = k; if (i < 0) return; const q = this.queue.splice(i, 1)[0]; this.next = now + 1.6;
    const c = q.chat ? CHATS[q.chat] : null; this.push(q.contact, q.text, c?.replies?.map((r, k) => ({ id: `${q.chat}/${k}`, text: r.text })) ?? [], q.pic);
  }
  /** the player dials */
  async call(id: string): Promise<void> {
    if (this.calling) return; const body = CALLS[id]?.(this.g) ?? null; if (id === 'maca' || id === 'teo') { if (id !== this.g.who && this.g.free) await this.g.asLead(id, undefined, undefined, true); return; }
    if (!body) { this.g.hud.toast(id === 'beto' ? T('El número que usted marcó se encuentra apagado o fuera de servicio.', 'The number you have dialled is switched off or out of range.') : T('No contesta.', 'No answer.'), { icon: 'phone' }); return; }
    this.calling = id; const f = this.callFlow = new Flow('call ' + id, null); this.g.flows.add(f); const me = this.g.ctx.player?.ent, clip = `${me?.sex ?? 'f'}_cell_phone_talk_01`; if (me && !this.g.ctx.player?.vehicle) me.play?.({ clip, upper: true, loop: true, fade: .4 }); this.g.ctx.audio?.play?.('phone_dial', { bus: 'ui' }); try { await f.sleep(1.6); await body(f); } catch (e) { if (!isCancel(e)) console.error('[phone] call', id, e); } finally { me?.stop?.(clip, .5); f.end('hung up'); this.g.flows.delete(f); this.calling = null; this.callFlow = null; }
  }
  hangUp() { this.callFlow?.end('hung up'); }
  save() { return { threads: this.threads.slice(0, 40).map(t => ({ ...t, msgs: t.msgs.slice(-30) })), queue: this.queue.map(q => ({ ...q, at: Math.max(0, q.at - this.g.time) })), seen: [...this.seen], met: [...this.met] }; }
  load(d: any) { this.reset(); if (!d) return; this.threads = d.threads ?? []; for (const t of this.threads) t.name = this.name(t.id); this.queue = (d.queue ?? []).map((q: any) => ({ ...q, at: this.g.time + q.at })); this.seen = new Set(d.seen ?? []); for (const m of d.met ?? []) this.met.add(m); }
}
