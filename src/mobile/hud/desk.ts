/**
 * A computer or a phone? What counts is what was used last: a key or a mouse hides the touch controls and names keys in the
 * hints, the first finger brings the touch controls back. So a laptop with a touch screen can do both.
 */
const media = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches;
export const desk = { on: media('(hover:hover) and (pointer:fine)') };
const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

/** The keys on the card at the start and in Controls. */
export const keyList = (es: boolean, all = false): [string, string][] => {
  const t = (a: string, b: string) => es ? a : b;
  const list: [string, string][] = [
    ['W A S D', t('Caminar y manejar', 'Walk and drive')],
    [t('Clic', 'Click'), t('Mirar con el mouse · golpear', 'Look with the mouse · hit')],
    ['F', t('Subir y bajar del auto', 'Get in and out of the car')],
    [t('Espacio', 'Space'), t('Saltar · freno de mano', 'Jump · handbrake')],
    ['E', t('Usar, hablar, entrar', 'Use, talk, enter')],
    ['J', t('Golpear', 'Hit')],
    ['H', t('Bocina', 'Horn')],
    ['C', t('Cámara', 'Camera')],
    ['M', t('Mapa', 'Map')],
    ['Esc', t('Pausa', 'Pause')],
  ];
  if (all) list.splice(9, 0, ['T', t('Misiones', 'Missions')], ['G', t('Curarte', 'Heal')], ['Q', t('Cambiar de equipo', 'Switch gear')], ['R', t('Recargar', 'Reload')]);
  return list;
};

/** Rows of a key and what it does. */
export function keyRows(es: boolean, all = false) {
  const list = document.createElement('dl');
  list.className = 'mh-keylist';
  for (const [key, what] of keyList(es, all)) {
    const row = document.createElement('div'), k = document.createElement('dt'), w = document.createElement('dd');
    for (const cap of /^(\w )+\w$/.test(key) ? key.split(' ') : [key]) k.append(Object.assign(document.createElement('kbd'), { textContent: cap }));
    w.textContent = what;
    row.append(k, w);
    list.append(row);
  }
  return list;
}

/** Switches the play layer between touch and keyboard, and shows the card with the keys for the first half minute of play. */
export class DeskView {
  private card = document.createElement('div');
  private left = 30;
  private last = 0;

  constructor(private play: HTMLElement, es: boolean, signal: AbortSignal, private changed: () => void,
    look: (dx: number, dy: number) => void, strike: (down: boolean) => void, tell: () => void) {
    this.card.className = 'mh-keys';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = es ? 'Entendido' : 'Got it';
    close.onclick = () => { this.left = 0; this.draw(); };
    this.card.append(keyRows(es), close);
    // The layer below captures every press for the view, and the click would then miss the button.
    this.card.addEventListener('pointerdown', e => e.stopPropagation(), { signal });
    play.append(this.card);
    const set = (on: boolean) => { if (desk.on !== on) { desk.on = on; if (!on) this.free(); this.draw(); this.changed(); } };
    addEventListener('keydown', e => { if (e.code && !typing(e)) set(true); }, { capture: true, signal });
    addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') set(false);
      else if (e.pointerType === 'mouse' && media('(any-pointer:fine)')) set(true);
    }, { capture: true, signal });
    this.capture(look, strike, tell, signal);
    this.draw();
  }

  /** Once per picture of the screen, only while somebody plays. */
  tick(now = performance.now()) {
    if (this.left > 0 && desk.on) {
      this.left -= Math.min(.5, Math.max(0, now - this.last) / 1000);
      if (this.left <= 0) this.draw();
    }
    this.last = now;
    // A question, a bout or a game with its own buttons needs the arrow.
    if (this.locked && (this.play.dataset.ask || this.play.dataset.collection === 'open')) this.free();
  }

  /** A click into the picture captures the mouse. Esc gives it back (the browser does that), and so does everything that needs the arrow. */
  private capture(look: (dx: number, dy: number) => void, strike: (down: boolean) => void, tell: () => void, signal: AbortSignal) {
    const { play } = this;
    let told = false;
    play.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !desk.on || this.locked || (e.target as Element).closest('button, a, input')) return;
      // The browser may say no, for a moment after Esc or altogether. Dragging still turns the view then.
      try { void Promise.resolve(play.requestPointerLock?.()).catch(() => { }); } catch { /* not offered */ }
    }, { signal });
    document.addEventListener('pointerlockchange', () => {
      strike(false);
      this.changed();
      if (this.locked && !told) { told = true; tell(); }
    }, { signal });
    document.addEventListener('mousemove', e => {
      // Some systems report one huge jump when the mouse is captured.
      if (this.locked && Math.abs(e.movementX) < 260 && Math.abs(e.movementY) < 260) look(e.movementX * .6, e.movementY * .6);
    }, { signal });
    document.addEventListener('mousedown', e => {
      if (!this.locked || e.button !== 0) return;
      const speech = document.querySelector<HTMLElement>('.ph-speech:not([hidden])');
      if (speech) speech.click(); else strike(true);
    }, { signal });
    document.addEventListener('mouseup', e => { if (e.button === 0) strike(false); }, { signal });
    signal.addEventListener('abort', () => this.free(), { once: true });
  }
  get locked() { return !!document.pointerLockElement && document.pointerLockElement === this.play; }
  free() { if (this.locked) document.exitPointerLock(); }

  private draw() {
    this.play.classList.toggle('mh-desk', desk.on);
    this.card.hidden = !desk.on || this.left <= 0;
  }
}
