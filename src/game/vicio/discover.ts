// Makes existing and new city activities, radio, tours and changing weather discoverable without walls of text.
import type { Game } from '../game';
import type { Blip } from '../hud';
import type { L } from '../types';
import { T, d2, d3 } from '../util';

interface HintMemory {
  radioCar?: number;
  radioFoot?: number;
  tours?: number;
  weather?: number;
  nearby: Record<string, number>;
}

const NEAR_RADIUS = 36;
const BLIP_RADIUS = 175;
const NEAR_COOLDOWN_MIN = 35; // game minutes before mentioning the same spot again

export class Discovery {
  private blips = new Map<string, Blip>();
  private driveT = 0;
  private roamT = 0;
  private weatherChanged = false;
  private offWeather: (() => void) | null = null;
  private hintCool = 0;

  constructor(private g: Game) {}

  private mem(): HintMemory {
    const d = this.g.acts.data;
    const m: HintMemory = d.vicioHints ??= { nearby: {} };
    if (!m.nearby) m.nearby = {};
    return m;
  }

  bind() {
    this.offWeather?.();
    this.offWeather = this.g.ctx.events.on('weather', () => {
      if (this.g.started && this.roamT > 4) this.weatherChanged = true;
    });
  }

  reset() {
    this.clearBlips();
    this.driveT = 0;
    this.roamT = 0;
    this.weatherChanged = false;
    this.hintCool = 0;
  }

  private clearBlips() {
    for (const b of this.blips.values()) b.remove();
    this.blips.clear();
  }

  private keyLabel(action: string, fallback: string): string {
    const ui: any = this.g.ctx.ui;
    const code: string | undefined = ui?.binds?.codes?.(action)?.[0];
    if (!code) return fallback;
    if (code === 'Period') return '.';
    if (code.startsWith('Key')) return code.slice(3);
    if (code.startsWith('Digit')) return code.slice(5);
    return fallback;
  }

  private quiet(): boolean {
    const g = this.g;
    if (!g.free || g.testing || g.hud.busy || g.dialog.now || g.live.event || g.travel.busy) return true;
    if ((g.ctx.police?.level ?? 0) > 0) return true;
    return false;
  }

  private showOnce(flag: 'radioCar' | 'radioFoot' | 'tours' | 'weather', text: L, icon: string) {
    const m = this.mem();
    if (m[flag]) return false;
    m[flag] = 1;
    this.hintCool = 14;
    this.g.hud.toast(text, { icon, kind: 'info', dur: 5.5 });
    return true;
  }

  update(dt: number) {
    const g = this.g;
    if (!g.started) return;
    if (!g.free) {
      if (this.blips.size) this.clearBlips();
      return;
    }

    this.updateBlips();

    if (this.hintCool > 0) this.hintCool = Math.max(0, this.hintCool - dt);
    if (this.quiet()) return;

    this.roamT += dt;
    const veh: any = g.ctx.player?.vehicle;
    const inCar = !!veh && g.ctx.player?.mode === 'vehicle' && !/moto|bicycle|scooter|boat|glider/.test(String(veh.spec?.cls ?? veh.type ?? ''));
    this.driveT = inCar ? this.driveT + dt : 0;

    if (this.hintCool > 0) return;

    // 1. Radio hint: right when first driving (after 3.5 s) or after 35 s on foot.
    const m = this.mem();
    if (inCar && !m.radioCar && this.driveT > 3.5) {
      const k = this.keyLabel('radioNext', '.');
      if (this.showOnce('radioCar', T(
        `Radio: pulsa ${k} para cambiar entre 7 emisoras de Lima.`,
        `Radio: press ${k} to switch between 7 Lima stations.`,
      ), 'radio')) return;
    }
    if (!inCar && !m.radioFoot && !m.radioCar && this.roamT > 36) {
      const p = this.keyLabel('phone', 'P');
      if (this.showOnce('radioFoot', T(
        `Celular (${p}) → Radio: 7 emisoras de Lima en vivo; también en Juegos verás qué hacer.`,
        `Phone (${p}) → Radio: 7 live Lima stations; check Games for nearby activities.`,
      ), 'radio')) return;
    }

    // 2. Tours hint: when passing near the Parapuerto / Malecón cliff walk.
    if (!m.tours) {
      const tour = g.acts.def('tour');
      const spot = tour && g.acts.open(tour) ? g.acts.nearest(tour) : null;
      if (spot && d2(spot.pos, g.pos) < 210) {
        if (this.showOnce('tours', T(
          'Tours en parapente con Rolando aquí en el Parapuerto (08:00–17:30).',
          'Tandem paragliding tours with Rolando here at the Parapuerto (08:00–17:30).',
        ), 'paraglider')) return;
      }
    }

    // 3. Changing weather hint: when the sky first shifts, or after 75 s of roaming.
    if (!m.weather && (this.weatherChanged || this.roamT > 75)) {
      const p = this.keyLabel('phone', 'P');
      if (this.showOnce('weather', T(
        `El clima cambia solo — revisa pronóstico, marea y viento en Celular (${p}) → Clima.`,
        `Weather changes on its own — check forecast, tide & wind in Phone (${p}) → Weather.`,
      ), 'weather')) return;
    }

    // 4. Small pass-by proximity hint when walking or cruising past an activity spot.
    this.nearbyHint();
  }

  private updateBlips() {
    const g = this.g;
    const keep = new Set<string>();
    for (const d of g.acts.defs) {
      if (!g.acts.open(d) || d.off?.(g)) continue;
      for (const s of g.acts.places(d)) {
        if (d3(s.pos, g.pos) > BLIP_RADIUS) continue;
        const k = d.id + '#' + s.id;
        keep.add(k);
        if (!this.blips.has(k)) {
          this.blips.set(k, g.hud.blip({
            pos: s.pos,
            icon: d.icon || d.kind,
            color: '#ffd27a',
            label: d.title,
            prio: 2,
            dist: BLIP_RADIUS + 20,
          }));
        }
      }
    }
    for (const [k, b] of this.blips) {
      if (!keep.has(k)) {
        b.remove();
        this.blips.delete(k);
      }
    }
  }

  private nearbyHint() {
    const g = this.g, m = this.mem(), now = g.clock.minutes;
    let best: { d: (typeof g.acts.defs)[number]; dist: number } | null = null;
    for (const d of g.acts.defs) {
      if (!g.acts.open(d) || d.off?.(g)) continue;
      const s = g.acts.nearest(d);
      if (!s) continue;
      const dist = d3(s.pos, g.pos);
      if (dist > NEAR_RADIUS || dist < (d.r ?? 1.9) + 1.5) continue;
      if (now - (m.nearby[d.id] ?? -1e9) < NEAR_COOLDOWN_MIN) continue;
      if (!best || dist < best.dist) best = { d, dist };
    }
    if (!best) return;
    const { d, dist } = best;
    m.nearby[d.id] = now;
    this.hintCool = 12;
    const open = !d.hours || g.clock.within(d.hours[0], d.hours[1]);
    const r = Math.max(5, Math.round(dist / 5) * 5);
    const line = open
      ? T(`${d.title.es} a ${r} m — acércate para jugar.`, `${d.title.en} ${r} m away — step closer to play.`)
      : T(`${d.title.es} a ${r} m · abre a las ${g.clock.hhmm(d.hours![0])}.`, `${d.title.en} ${r} m away · opens at ${g.clock.hhmm(d.hours![0])}.`);
    g.hud.toast(line, { icon: d.icon || d.kind, kind: 'info', dur: 4.5 });
  }
}
