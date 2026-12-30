/** Save slots as concert tickets: automatic tickets are kept separately for the story and free roam. */
import { cleanName } from '../../player/clean';
import { ROAM_SLOT, Store } from '../../game/save';
import type { Ui } from '../index';
import type { L, SaveInfo } from '../../game/types';
import { anim, bi, fill, h } from '../core/dom';
import { icon } from '../core/icons';
import { hhmm, l, num, soles } from '../core/lang';
import { dateOf } from '../content/almanac';
import { sfx } from '../core/sound';
import { poster, toneFor } from '../art/poster';
import { Dialog, head, Sheet } from './kit';
/** the story counts its days from Friday 10 April, day 100 of the year */ const FIRST = 100;
/** date and hour of the city when the ticket was written */
export const when = (s: SaveInfo, lang: 'es' | 'en') => `${dateOf(FIRST + s.day - 1)[lang]}, ${hhmm(s.hour)}`;
const played = (s: number) => { const m = Math.floor(s / 60), H = Math.floor(m / 60); return H ? `${H} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`; };
/** whoever was being played */ const player = (s: SaveInfo) => (typeof s.name === 'string' && cleanName(s.name)) || (s.who === 'teo' ? 'Teo' : 'Maca');
/** date and hour on the player's own clock */
export const real = (t: number) => { const f = (g: string) => new Date(t).toLocaleString(g, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }); return l(f('es-PE'), f('en-GB')); };
export class SavesSheet extends Sheet {
  private list = h('div.slots.scroll'); private data: SaveInfo[] = [];
  constructor(ui: Ui, private mode: 'save' | 'load', private pick?: (slot: number) => void) { super(ui, 'saves', 'saves'); this.scroll = this.list; this.el.append(h('div.bgd'), head(mode === 'save' ? l('Guardar', 'Save') : l('Cargar', 'Load'), mode === 'save' ? l('La historia y el modo libre se guardan por separado.', 'Story and free roam have separate autosaves.') : l('Elige desde dónde seguir.', 'Choose where to carry on.')), this.list); }
  open() { super.open(); void this.load(); }
  private async load() { const G: any = this.c.game; /* the menu may be open before the game is */ this.data = await (G?.saves ? G.saves() : Store.list()).catch(() => []) ?? []; if (!this.isOpen) return; this.draw(); }
  private draw() {
    const rows: HTMLElement[] = [];
    const last = this.data.some(s => s.slot === ROAM_SLOT) ? ROAM_SLOT : ROAM_SLOT - 1;
    for (let i = 0; i <= last; i++) { const s = this.data.find(x => x.slot === i), off = this.mode === 'load' ? !s : i === 0 || i === ROAM_SLOT; const e = h('button.slot' + (s ? '' : '.empty'), { 'data-nav': off ? null : '', onclick: () => { if (!off) void this.use(i, s); } },
      s ? poster({ title: s.title, motif: this.key4(s.title), tone: toneFor(this.key4(s.title)), sup: i === ROAM_SLOT ? l('Automático', 'Automatic') : l(i ? `Boleto ${i}` : 'Automático', i ? `Ticket ${i}` : 'Automatic') }) : h('i.no', i ? String(i) : icon('save')),
      h('div.in', h('b', bi(s ? s.title : i ? l(`Boleto ${i} libre`, `Ticket ${i} is free`) : l('Aún no hay guardado automático', 'No automatic save yet'))), s ? h('span', bi(l(`${player(s)}, ${when(s, 'es')}`, `${player(s)}, ${when(s, 'en')}`))) : null, s ? h('small', bi(s.temporary ? l('Solo en esta pestaña', 'This tab only') : real(s.when))) : null), s ? h('div.st', h('b', `${num(s.progress * 100)} %`), h('span', soles(s.money)), h('small', played(s.playtime))) : null); if (off) e.classList.add('off'); rows.push(e); }
    fill(this.list, rows); rows.forEach((r, i) => void anim(r, [{ opacity: 0, transform: 'translateY(2rem)' }, { opacity: 1, transform: 'none' }], .3, { delay: i * 35 })); this.ui.layers.auto(rows.find(r => r.hasAttribute('data-nav'))); this.hints([['ok', this.mode === 'save' ? l('Guardar aquí', 'Save here') : l('Seguir desde aquí', 'Carry on from here')], ['x', l('Borrar', 'Delete'), () => void this.erase()], ['back', l('Volver', 'Back'), () => this.back()]]);
  }
  /** the poster of the mission the ticket was bought for */
  private key4(t: L) { return ((this.c.game as any)?.missions ?? []).find((m: any) => m.title?.es === t.es)?.id ?? t.es; }
  key(e: KeyboardEvent) { if (e.code === 'KeyX' || e.code === 'Delete') { void this.erase(); return true; } } pad(b: number) { if (b === 2) { void this.erase(); return true; } }
  private get at() { return [...this.list.children].indexOf(this.ui.layers.focused!); }
  private async erase() { const i = this.at, s = this.data.find(x => x.slot === i); if (!s) { sfx(this.c, 'error'); return; } if (await new Dialog(this.ui, l('¿Borrar este boleto?', 'Delete this ticket?'), [{ t: l('Borrar', 'Delete'), danger: true }, { t: l('Conservar', 'Keep') }], l(`${s.title.es}, ${when(s, 'es')}. No se puede deshacer.`, `${s.title.en}, ${when(s, 'en')}. This cannot be undone.`)).ask() !== 0) return; const G: any = this.c.game; await (G?.deleteSave ? G.deleteSave(i) : Store.remove(i)); await this.load(); }
  private async use(i: number, s?: SaveInfo) {
    const G: any = this.c.game; if (this.mode === 'load') { if (this.pick) { this.close(); this.pick(i); return; } if (await new Dialog(this.ui, l('¿Cargar este boleto?', 'Load this ticket?'), [{ t: l('Cargar', 'Load') }, { t: l('Volver', 'Back') }], l('Lo que hiciste desde el último guardado se pierde.', 'Everything since your last save will be lost.')).ask() !== 0) return; this.close(); this.ui.pause(false); await G?.load?.(i); return; }
    if (s && await new Dialog(this.ui, l('¿Escribir encima?', 'Write over it?'), [{ t: l('Guardar', 'Save') }, { t: l('Cancelar', 'Cancel') }], l(`Este boleto dice: ${s.title.es}, ${when(s, 'es')}.`, `This ticket says: ${s.title.en}, ${when(s, 'en')}.`)).ask() !== 0) return; await G?.save?.(i); // the game itself says "saved" or why not
    const was = s?.when; await this.load(); if (!this.isOpen) return; const now = this.data.find(x => x.slot === i), ok = !!now && !now.temporary && now.when !== was; sfx(this.c, ok ? 'ok' : 'error'); const row = this.list.children[i] as HTMLElement | undefined; if (ok && row) { this.ui.layers.focus(row); void anim(row, [{ filter: 'brightness(1.9)' }, { filter: 'none' }], .7); }
  }
}
