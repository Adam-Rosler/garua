/** Physical key bindings, action masks and device glyphs. */
import type { Action, Input } from '../../core/input';
import { h, s } from './dom';
import { l, tr, getLang, type L } from './lang';
/** default physical codes per action (same table as core/input.ts) */
export const DEF: Partial<Record<Action, string[]>> = { fwd: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], sprint: ['ShiftLeft', 'ShiftRight'], jump: ['Space'], crouch: ['KeyC'], cover: ['KeyX'], use: ['KeyE'], enter: ['KeyF'], fire: ['Mouse0'], aim: ['Mouse2'], reload: ['KeyR'], melee: ['KeyQ'], wheel: ['Tab'], drop: ['KeyJ'], heal: ['KeyY'], ahora: ['KeyO'], whistle: ['KeyN'], camera: ['KeyV'], lookBack: ['KeyB'], cinematic: ['KeyZ'], photo: ['KeyK'], horn: ['KeyH'], lights: ['KeyL'], radioNext: ['Period'], siren: ['KeyG'], switch: ['KeyT'], map: ['KeyM'], phone: ['KeyP'], pause: ['Escape'] };
export const ACTION_NAMES: Partial<Record<Action, L>> = { fwd: l('Avanzar / acelerar', 'Forward / throttle'), back: l('Retroceder / frenar y reversa', 'Back / brake and reverse'), left: l('Izquierda', 'Left'), right: l('Derecha', 'Right'), sprint: l('Correr', 'Sprint'), jump: l('Saltar, trepar / freno de mano', 'Jump, climb / handbrake'), crouch: l('Agacharse', 'Crouch'), cover: l('Cubrirse', 'Take cover'), use: l('Usar, hablar', 'Use, talk'), enter: l('Subir o bajar del vehículo', 'Enter or leave vehicle'), fire: l('Atacar / disparar', 'Attack / fire'), aim: l('Apuntar / concentración', 'Aim / focus'), reload: l('Recargar', 'Reload'), melee: l('Golpe cuerpo a cuerpo', 'Melee'), wheel: l('Armas, comida y botiquín (mantener)', 'Weapons, food and first aid (hold)'), drop: l('Soltar arma', 'Drop weapon'), heal: l('Curarse', 'Heal'), ahora: l('¿Qué hago ahora?', 'What do I do now?'), whistle: l('Silbar', 'Whistle'), camera: l('Cambiar cámara', 'Change camera'), lookBack: l('Mirar atrás', 'Look back'), cinematic: l('Cámara de cine', 'Cinematic camera'), photo: l('Modo foto', 'Photo mode'), horn: l('Claxon', 'Horn'), lights: l('Luces', 'Lights'), radioNext: l('Siguiente radio', 'Next station'), siren: l('Sirena', 'Siren'), switch: l('Cambiar entre Maca y Teo', 'Switch Maca / Teo'), map: l('Mapa', 'Map'), phone: l('Celular', 'Phone'), pause: l('Pausa', 'Pause') };
export const ACTION_GROUPS: { t: L; a: Action[] }[] = [{ t: l('A pie', 'On foot'), a: ['fwd', 'back', 'left', 'right', 'sprint', 'jump', 'crouch', 'cover', 'use', 'whistle'] }, { t: l('Acción', 'Action'), a: ['fire', 'aim', 'reload', 'melee', 'wheel', 'heal', 'drop'] }, { t: l('Vehículos', 'Vehicles'), a: ['enter', 'horn', 'lights', 'radioNext', 'siren'] }, { t: l('Cámara y pantalla', 'Camera and screen'), a: ['camera', 'lookBack', 'cinematic', 'photo', 'map', 'phone', 'ahora', 'switch', 'pause'] }];
/** gamepad button index per action (core/input.ts) */
const PAD: Partial<Record<Action, number>> = { jump: 2, sprint: 0, melee: 1, reload: 1, enter: 3, aim: 6, fire: 7, handbrake: 5, wheel: 4, phone: 12, crouch: 10, lookBack: 11, pause: 9, camera: 8, lights: 14, radioNext: 15, use: 13, heal: 14 };
export type KeyMap = Partial<Record<Action, string[]>>;
/** Actions added after players had already moved their keys. The first of these that no other
 * action was given on purpose is used, so an old remapping never loses its key to a new action. */
const SPARE: KeyMap = { heal: ['KeyY', 'KeyU', 'KeyI', 'KeyO', 'Digit6', 'Digit7'], ahora: ['KeyO', 'KeyI', 'Digit8', 'Digit9'] };
/** physical keys of an action under a stored remapping */
export function codesOf(user: KeyMap, a: Action): string[] {
  const own = user[a], spare = SPARE[a];
  if (own || !spare) return own ?? DEF[a] ?? [];
  const taken = new Set(Object.values(user).flat());
  const free = spare.find(c => !taken.has(c));
  return free ? [free] : [];
}
export class Binds {
  user: KeyMap = {}; private table = new Map<string, string | null>(); mask: ((a: string) => boolean) | null = null; noLook = false; private layout: Map<string, string> | null = null;
  constructor(private input: Input) {
    input.mapCode = code => { const t = this.table.get(code); return t === undefined ? code : t; };
    input.filter = this;
    (navigator as any).keyboard?.getLayoutMap?.().then((m: any) => { this.layout = m; }).catch(() => { });
  }
  codes(a: Action): string[] { return codesOf(this.user, a); }
  set(a: Action, codes: string[] | null) { if (codes) this.user[a] = codes; else delete this.user[a]; this.build(); }
  load(u: KeyMap | undefined) { this.user = { ...(u ?? {}) }; this.build(); }
  /** action that currently owns a physical code */
  owner(code: string, not?: Action): Action | null { for (const a in DEF) if (a !== not && this.codes(a as Action).includes(code)) return a as Action; return null; }
  private build() { this.table.clear(); for (const a in this.user) for (const c of DEF[a as Action] ?? []) if (!this.user[a as Action]!.includes(c)) this.table.set(c, null); for (const a in DEF) for (const c of this.codes(a as Action)) { const canon = DEF[a as Action]![0]; if (c !== canon && !(DEF[a as Action]!.includes(c) && !this.user[a as Action])) this.table.set(c, canon); else this.table.delete(c); } this.input.clear(); }
  name(code: string): string { return keyName(code, getLang(), this.layout); }
}
const named: Record<string, string> = { ShiftLeft: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt Gr', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', Backspace: '⌫', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Mouse3: 'M4', Mouse4: 'M5' };
const labels: Record<string, L> = { Space: l('Espacio', 'Space'), ShiftRight: l('Shift der.', 'Shift R'), CapsLock: l('Bloq', 'Caps'), Mouse0: l('Clic izq.', 'Left click'), Mouse1: l('Rueda', 'Wheel click'), Mouse2: l('Clic der.', 'Right click') };
const punctuation: Record<string, string> = { Period: '.', Comma: ',', Slash: '/', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Quote: "'", Backquote: '`', Backslash: '\\' };
/** Shared by loading tips and the controls. Named keys (including Space) have labels even when the layout returns whitespace. */
export function keyName(code: string, lang = getLang(), layout?: ReadonlyMap<string, string> | null): string {
  const label = named[code] ?? labels[code]?.[lang];
  if (label) return label;
  const key = layout?.get(code);
  if (key) return key.toUpperCase();
  if (code === 'Semicolon') return lang === 'es' ? 'Ñ' : ';';
  return punctuation[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
}
const DOT = [[12, 18.6], [18.6, 12], [5.4, 12], [12, 5.4]];
const LET = ['A', 'B', 'X', 'Y'];
/** button hint of a gamepad: face buttons by position (true for every brand), the rest by name */
export function padGlyph(i: number, pad?: Gamepad | null): HTMLElement {
  const g = h('i.gl.pad'); if (i < 4) { const lt = /xbox|045e|xinput/i.test(pad?.id ?? ''); const v = s('svg', { viewBox: '0 0 24 24' }); DOT.forEach(([x, y], k) => v.appendChild(s('circle', { cx: x, cy: y, r: k === i ? 4.6 : 2.5, class: k === i ? 'p' : 'q' }))); if (lt) { g.className = 'gl pad lt'; g.textContent = LET[i]; } else g.appendChild(v); return g; }
  if (i >= 12 && i <= 15) { const v = s('svg', { viewBox: '0 0 24 24' }), A = ['M9 3h6v6l-3 3-3-3z', 'M9 21h6v-6l-3-3-3 3z', 'M3 9v6h6l3-3-3-3z', 'M21 9v6h-6l-3-3 3-3z']; A.forEach((d, k) => v.appendChild(s('path', { d, class: k === i - 12 ? 'p' : 'q' }))); g.appendChild(v); return g; }
  g.className = 'gl pad bar'; g.textContent = ({ 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 8: '⧉', 9: '≡', 10: 'L3', 11: 'R3' } as any)[i] ?? String(i); return g;
}
function mouseGlyph(b: number): HTMLElement { const v = s('svg', { viewBox: '0 0 24 24' }, s('path', { d: 'M12 2.5c-3.6 0-6 2.5-6 6v7c0 3.5 2.4 6 6 6s6-2.5 6-6v-7c0-3.5-2.4-6-6-6z', class: 'o' }), s('path', { d: b === 0 ? 'M11.2 3.4C8.500 3.700 6.900 5.700 6.900 8.500V11h4.300z' : 'M12.800 3.400c2.700.3 4.300 2.300 4.300 5.100V11h-4.300z', class: 'p' })); return h('i.gl.mouse', {}, v); }
/** hint for a gameplay action on the device used last */
export function glyph(b: Binds, input: Input, a: Action): HTMLElement {
  if (input.lastDevice === 'pad' && PAD[a] !== undefined) return padGlyph(PAD[a]!, input.pad);
  const c = b.codes(a)[0] ?? '?'; if (c === 'Mouse0') return mouseGlyph(0); if (c === 'Mouse2') return mouseGlyph(2); const n = b.name(c); return h('kbd.gl.key' + (n.length > 2 ? '.wide' : ''), n);
}
/** hint for a menu command */
export function uiGlyph(input: Input, a: 'ok' | 'back' | 'x' | 'y' | 'hide' | 'tabs' | 'nav' | 'lt' | 'rt' | 'scroll'): HTMLElement {
  const pad = input.lastDevice === 'pad'; if (pad) { if (a === 'tabs') return h('span.gg', padGlyph(4), padGlyph(5)); if (a === 'nav') return padGlyph(13); if (a === 'scroll') return padGlyph(11); return padGlyph({ ok: 0, back: 1, x: 2, y: 3, hide: 3, lt: 6, rt: 7 }[a], input.pad); }
  const K: Record<string, string[]> = { ok: ['Enter'], back: ['Esc'], x: ['X'], y: ['C'], hide: ['H'], tabs: ['Q', 'E'], nav: ['↑', '↓'], lt: ['−'], rt: ['+'], scroll: ['↕'] }; return h('span.gg', K[a].map(k => h('kbd.gl.key' + (k.length > 2 ? '.wide' : ''), k)));
}
export const actionName = (a: Action) => tr(ACTION_NAMES[a] ?? a);
