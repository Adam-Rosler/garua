import type { MobileAction, MobileInput } from './types';
import { clamp } from './types';
import { desk } from './desk';

type Key = MobileAction | 'gas' | 'brake' | 'handbrake';
type Contact = { type: 'stick' | 'look'; x: number; y: number } |
  { type: 'button'; button: HTMLButtonElement; key: Key };
const pedal = (key: Key) => key === 'gas' || key === 'brake' || key === 'handbrake';
const instant = (key: Key) => key === 'jump' || key === 'attack' || key === 'horn';

/** Pointer capture keeps the original role for every finger, even after crossing a button. */
export class TouchInput {
  readonly input: MobileInput = { x: 0, y: 0, lookX: 0, lookY: 0, gas: 0, brake: 0, handbrake: false };
  private contacts = new Map<number, Contact>();
  private stick: HTMLElement;
  private thumb: HTMLElement;
  private radius = 40;
  private driving = false;
  private repeat = 0;

  constructor(private pad: HTMLElement, private action: (key: MobileAction) => void, signal: AbortSignal) {
    this.stick = pad.querySelector('.mh-stick')!;
    this.thumb = pad.querySelector('.mh-thumb')!;
    // Interactions here are handled by pointer events. On iOS the synthetic
    // click from the same touch can otherwise activate the newly opened menu
    // underneath this finger, particularly in a short portrait viewport.
    pad.addEventListener('touchstart',e=>e.preventDefault(),{signal,passive:false});
    pad.addEventListener('pointerdown', e => this.down(e), { signal });
    pad.addEventListener('pointermove', e => this.move(e), { signal });
    pad.addEventListener('pointerup', e => this.release(e, true), { signal });
    pad.addEventListener('pointercancel', e => this.release(e, false), { signal });
    pad.addEventListener('lostpointercapture', e => this.release(e, false), { signal });
    pad.addEventListener('click', e => {
      // Keyboard and VoiceOver activation have no preceding pointer contact.
      if (e.detail !== 0) return;
      const key = (e.target as Element).closest<HTMLButtonElement>('[data-action]')?.dataset.action as Key;
      if (key && !pedal(key)) this.action(key as MobileAction);
    }, { signal });
  }

  /** The captured mouse: every movement turns the view, without a button. */
  look(dx: number, dy: number) { this.input.lookX += dx; this.input.lookY += dy; }
  /** The left button of the captured mouse is the attack button. */
  strike(down: boolean) {
    clearInterval(this.repeat);
    if (!down || this.driving) return;
    this.repeat = window.setInterval(() => this.action('attack'), 550);
    this.action('attack');
  }

  setDriving(driving: boolean) {
    if (driving === this.driving) return;
    this.reset();
    this.driving = driving;
  }

  private down(e: PointerEvent) {
    if (e.button !== 0 || this.contacts.has(e.pointerId)) return;
    const button = (e.target as Element).closest<HTMLButtonElement>('[data-action]');
    const x = e.clientX, y = e.clientY;
    e.preventDefault();
    if (button) {
      const key = button.dataset.action as Key;
      for (const p of this.contacts.values()) if (p.type === 'button' && p.key === key) return;
      this.contacts.set(e.pointerId, { type: 'button', key, button });
      this.capture(e);
      button.classList.add('mh-down');
      if (key === 'gas' || key === 'brake') this.input[key] = 1;
      else if (key === 'handbrake') this.input.handbrake = true;
      else if (instant(key)) {
        if (key === 'attack') this.repeat = window.setInterval(() => this.action('attack'), 550);
        this.action(key);
      }
      return;
    }

    const rect = this.pad.getBoundingClientRect();
    // The stick is for thumbs. With keys and mouse it is hidden, and every drag turns the view.
    const left = !desk.on && x - rect.left < rect.width * .46 && y - rect.top > rect.height * .42;
    const type = left ? 'stick' : 'look';
    for (const p of this.contacts.values()) if (p.type === type) return;
    if (left) {
      const s = this.stick.getBoundingClientRect();
      this.radius = Math.max(28, s.width * .34);
      let ox = s.left + s.width / 2, oy = s.top + s.height / 2;
      // A direct push on the ring engages immediately. Start a floating stick
      // for a thumb that lands elsewhere in the lower-left movement zone.
      if (Math.hypot(x - ox, y - oy) > s.width * .54) {
        const border = this.radius + 4;
        const cx = clamp(x, rect.left + border, rect.left + rect.width * .46);
        const cy = clamp(y, rect.top + border, rect.bottom - border);
        this.stick.style.transform = 'translate(' + (cx - ox) + 'px,' + (cy - oy) + 'px)';
        ox = cx; oy = cy;
      }
      this.stick.classList.add('mh-down');
      this.contacts.set(e.pointerId, { type, x: ox, y: oy });
      this.steer(x - ox, y - oy);
    } else this.contacts.set(e.pointerId, { type, x, y });
    this.capture(e);
  }

  private capture(e: PointerEvent) {
    // Safari can already have cancelled a pointer for a system gesture.
    if (this.pad.isConnected) {
      try { this.pad.setPointerCapture(e.pointerId); } catch { /* no active pointer */ }
    }
  }

  private steer(x: number, y: number) {
    if (this.driving) y = 0;
    const length = Math.hypot(x, y) || 1;
    const deflection = Math.min(this.radius, length);
    const speed = clamp((deflection / this.radius - .08) / .92, 0, 1);
    this.input.x = x / length * speed;
    this.input.y = -y / length * speed;
    this.thumb.style.transform = 'translate(' + (x / length * deflection) + 'px,' + (y / length * deflection) + 'px)';
  }

  private move(e: PointerEvent) {
    const p = this.contacts.get(e.pointerId);
    if (!p || p.type === 'button') return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (p.type === 'stick') this.steer(dx, dy);
    else {
      this.input.lookX += dx; this.input.lookY += dy;
      p.x = e.clientX; p.y = e.clientY;
    }
  }

  private release(e: PointerEvent, accept: boolean) {
    const p = this.contacts.get(e.pointerId);
    if (!p) return;
    this.contacts.delete(e.pointerId);
    if (p.type === 'stick') this.center();
    if (p.type !== 'button') return;
    const { button, key } = p;
    button.classList.remove('mh-down');
    if (key === 'attack') clearInterval(this.repeat);
    if (key === 'gas' || key === 'brake') this.input[key] = 0;
    else if (key === 'handbrake') this.input.handbrake = false;
    else if (accept && !instant(key) && !button.hidden) {
      const box = button.getBoundingClientRect();
      if (e.clientX >= box.left - 10 && e.clientX <= box.right + 10 &&
          e.clientY >= box.top - 10 && e.clientY <= box.bottom + 10) this.action(key);
    }
  }

  private center() {
    this.input.x = this.input.y = 0;
    this.stick.classList.remove('mh-down');
    this.thumb.style.transform = this.stick.style.transform = '';
  }

  reset() {
    clearInterval(this.repeat);
    for (const [id, p] of this.contacts) {
      if (p.type === 'button') p.button.classList.remove('mh-down');
      if (this.pad.hasPointerCapture(id)) this.pad.releasePointerCapture(id);
    }
    this.contacts.clear();
    this.center();
    this.input.gas = this.input.brake = this.input.lookX = this.input.lookY = 0;
    this.input.handbrake = false;
  }
}
