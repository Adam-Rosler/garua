// One line to write on: the name of the player's business. Loaded when somebody first wants to write one.
import type { Ui } from '../../../ui/index';
import { bi, h } from '../../../ui/core/dom';
import { l, tr } from '../../../ui/core/lang';
import { sfx } from '../../../ui/core/sound';
import { Sheet } from '../../../ui/menu/kit';
import { cleanName } from '../../../player/clean';

export class SignSheet extends Sheet {
  solo = false; private res: (s: string | null) => void = () => { }; readonly field: HTMLInputElement;
  constructor(ui: Ui, value: string, max: number) {
    super(ui, 'keypad', 'keypad'); const t = l('El letrero', 'The sign'), e = this.field = h('input', { type: 'text', value, maxLength: max * 2, spellcheck: false, autocomplete: 'off', 'data-nav': '', 'data-first': '', placeholder: tr(l('Como quieras', 'Any name')), 'aria-label': tr(t) }) as HTMLInputElement; let ime = false;
    const take = () => { if (ime) return; const v = cleanName(e.value, max, true); if (v === e.value) return; const at = Math.max(0, (e.selectionStart ?? v.length) - (e.value.length - v.length)); e.value = v; e.setSelectionRange(at, at); };
    e.addEventListener('compositionstart', () => { ime = true; }); e.addEventListener('compositionend', () => { ime = false; take(); }); e.addEventListener('input', take); e.addEventListener('enter', () => this.end(e.value)); e.addEventListener('focus', () => ui.layers.focus(e, false, true)); e.addEventListener('focused', () => { if (this.c.input.lastDevice !== 'pad') e.focus({ preventScroll: true }); }); e.addEventListener('blurred', () => e.blur());
    const b = (label: ReturnType<typeof l>, run: () => void) => h('button.ci', { 'data-nav': '', onclick: run }, h('b', bi(label)));
    this.el.append(h('div.shade'), h('div.bx', h('h2', bi(t)), h('label.cfield', h('span', bi(l(`Hasta ${max} letras. Solo se ve en tu partida.`, `Up to ${max} letters. Only seen in your own game.`))), e), b(l('Pintarlo', 'Paint it'), () => this.end(e.value)), b(l('Dejarlo como está', 'Leave it as it is'), () => this.back()))); this.hints([['ok', l('Aceptar', 'Accept')], ['back', l('Dejarlo', 'Leave it'), () => this.back()]]);
  }
  ask(): Promise<string | null> { return new Promise(r => { this.res = r; this.open(); }); }
  private end(s: string | null) { if (!this.isOpen) return; sfx(this.c, 'ok'); this.field.blur(); this.close(); this.res(s); }
  back() { if (!this.isOpen) return; sfx(this.c, 'back'); this.field.blur(); this.close(); this.res(null); }
}
