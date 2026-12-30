/** Action-mapped input: keyboard, mouse (pointer lock) and gamepad. Values 0..1; axes −1..1. */
export type Action = 'fwd' | 'back' | 'left' | 'right' | 'jump' | 'sprint' | 'crouch' | 'use' | 'enter' | 'fire' | 'aim' | 'reload' | 'melee' | 'nextWeapon' | 'prevWeapon' | 'wheel' | 'handbrake' | 'horn' | 'lights' | 'camera' | 'lookBack' | 'map' | 'phone' | 'pause' | 'radioNext' | 'cover' | 'cinematic' | 'photo' | 'siren' | 'switch' | 'drop' | 'whistle' | 'heal' | 'ahora';
const KEYS: Record<string, Action> = { KeyW: 'fwd', ArrowUp: 'fwd', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyC: 'crouch', KeyE: 'use', KeyF: 'enter', KeyR: 'reload', KeyQ: 'melee', Tab: 'wheel', KeyH: 'horn', KeyL: 'lights', KeyV: 'camera', KeyB: 'lookBack', KeyM: 'map', ArrowRightAlt: 'phone', KeyP: 'phone', Escape: 'pause', Period: 'radioNext', KeyX: 'cover', KeyZ: 'cinematic', KeyK: 'photo', KeyG: 'siren', KeyT: 'switch', KeyJ: 'drop', KeyN: 'whistle', KeyY: 'heal', KeyO: 'ahora' };
KEYS.Mouse0 = 'fire';
KEYS.Mouse2 = 'aim';
export class Input {
  /** Physical keys are translated once, on keydown. Different keys can hold the same action. */
  mapCode = (code: string): string | null => code;
  filter?: { mask: ((a: string) => boolean) | null; noLook: boolean };
  readonly down = new Set<string>();
  private readonly sources = new Map<string, string>();
  private readonly pending = new Set<Action>();
  private readonly blockedButtons = new Set<number>();
  private act: Record<string, number> = {};
  private prev: Record<string, number> = {};
  mouseDX = 0; mouseDY = 0; wheel = 0; mx = 0; my = 0; locked = false; enabled = true;
  pad: Gamepad | null = null; lookX = 0; lookY = 0; lastDevice: 'kb' | 'pad' = 'kb';
  synthetic: Record<string, number> = {};

  constructor(public el: HTMLElement) {
    addEventListener('keydown', e => {
      const t = e.target as HTMLElement | null;
      if (e.isComposing || e.metaKey || e.ctrlKey || t?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? '')) return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.press(e.code);
    });
    addEventListener('keyup', e => {
      // macOS may omit keyup while Cmd is held.
      if (e.code.startsWith('Meta')) this.clear();
      else this.release(e.code);
    });
    addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.clear(); });
    addEventListener('mousemove', e => {
      if (this.locked) { this.mouseDX += e.movementX; this.mouseDY += e.movementY; this.lastDevice = 'kb'; }
      this.mx = e.clientX; this.my = e.clientY;
    });
    addEventListener('mousedown', e => this.press('Mouse' + e.button));
    addEventListener('mouseup', e => this.release('Mouse' + e.button));
    addEventListener('wheel', e => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === el;
      if (this.locked && !locked) this.clear();
      this.locked = locked;
    });
  }
  press(physical: string) {
    const code = this.mapCode(physical);
    if (!code || this.sources.has(physical)) return;
    const a = KEYS[code];
    // Latch taps that begin and end during a single slow frame. A second
    // physical binding for an already held action is still just one hold.
    if (a && !this.down.has(code)) {
      let held = false;
      for (const key of this.down) if (KEYS[key] === a) { held = true; break; }
      if (!held) this.pending.add(a);
    }
    this.sources.set(physical, code);
    this.down.add(code);
    this.lastDevice = 'kb';
  }
  private release(physical: string) {
    const code = this.sources.get(physical);
    this.sources.delete(physical);
    if (!code) return;
    for (const c of this.sources.values()) if (c === code) return;
    this.down.delete(code);
  }
  /** Drop queued button edges on a screen change, optionally carrying movement and the held wheel key across it. */
  clear(keep?: (action: string) => boolean) {
    this.pending.clear();
    this.mouseDX = this.mouseDY = this.wheel = this.lookX = this.lookY = 0;
    for (const [key, code] of this.sources) if (!keep?.(KEYS[code])) this.sources.delete(key);
    for (const code of this.down) if (!keep?.(KEYS[code])) this.down.delete(code);
    for (const k in this.act) if (!keep?.(k)) delete this.act[k];
    for (const k in this.prev) if (!keep?.(k)) delete this.prev[k];
  }
  /** A gamepad button used to dismiss a menu belongs to that menu until released. */
  suppressPadUntilUp() {
    this.pad?.buttons.forEach((b, i) => { if (b.value > .5) this.blockedButtons.add(i); });
  }
  lock() { if (!this.locked) (this.el as any).requestPointerLock?.({ unadjustedMovement: true })?.catch?.(() => (this.el as any).requestPointerLock()?.catch?.(() => {})); }
  unlock() { document.exitPointerLock?.(); }
  begin() {
    this.prev = this.act;
    const a: Record<string, number> = {};
    const set = (k: string, v: number) => { if (v > (a[k] ?? 0)) a[k] = v; };
    if (this.enabled) {
      for (const c of this.down) { const k = KEYS[c]; if (k) set(k, 1); }
      for (const k of this.pending) { set(k, 1); delete this.prev[k]; }
      if (a.jump) set('handbrake', 1);
      if (this.wheel) { const k = this.wheel > 0 ? 'nextWeapon' : 'prevWeapon'; set(k, 1); delete this.prev[k]; }
    }
    this.pending.clear();
    this.pad = null;
    for (const p of navigator.getGamepads?.() ?? []) if (p?.connected && p.mapping === 'standard') { this.pad = p; break; }
    for (const i of this.blockedButtons) if ((this.pad?.buttons[i]?.value ?? 0) <= .5) this.blockedButtons.delete(i);
    this.lookX = this.mouseDX * .0022;
    this.lookY = this.mouseDY * .0022;
    if (this.pad && this.enabled) {
      const g = this.pad, dz = (v = 0) => Math.abs(v) < .14 ? 0 : (v - Math.sign(v) * .14) / .86;
      const b = (i: number) => this.blockedButtons.has(i) ? 0 : g.buttons[i]?.value ?? 0;
      const lx = dz(g.axes[0]), ly = dz(g.axes[1]), rx = dz(g.axes[2]), ry = dz(g.axes[3]);
      if (lx || ly || rx || ry || g.buttons.some(x => x.pressed)) this.lastDevice = 'pad';
      set('right', lx); set('left', -lx); set('fwd', -ly); set('back', ly);
      this.lookX += rx * Math.abs(rx) * .055; this.lookY += ry * Math.abs(ry) * .04;
      set('jump', b(2)); set('sprint', b(0)); set('melee', b(1)); set('enter', b(3)); set('aim', b(6)); set('fire', b(7));
      set('handbrake', b(5)); set('wheel', b(4)); set('phone', b(12)); set('crouch', b(10)); set('lookBack', b(11));
      set('pause', b(9)); set('camera', b(8)); set('lights', b(14)); set('radioNext', b(15)); set('use', b(13)); set('reload', b(1)); set('heal', b(14));
    }
    for (const k in this.synthetic) set(k, this.synthetic[k]);
    if (this.filter?.mask) for (const k in a) if (!this.filter.mask(k)) delete a[k];
    if (this.filter?.noLook) this.lookX = this.lookY = 0;
    this.act = a;
    this.mouseDX = this.mouseDY = this.wheel = 0;
  }
  get(a: Action) { return this.act[a] ?? 0; }
  held(a: Action) { return this.get(a) > .5; }
  pressed(a: Action) { return this.held(a) && (this.prev[a] ?? 0) <= .5; }
  released(a: Action) { return !this.held(a) && (this.prev[a] ?? 0) > .5; }
  axis(neg: Action, pos: Action) { return this.get(pos) - this.get(neg); }
}
