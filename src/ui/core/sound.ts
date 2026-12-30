/** Interface sounds. Ids follow public/audio/manifest.json; the first candidate that exists is used. */
import type { Ctx, SoundHandle } from '../../core/types';
const IDS = {
  hover: ['ui_hover'], ok: ['ui_confirm', 'ui_ok'], back: ['ui_back'], open: ['ui_open', 'ui_map', 'ui_confirm'], close: ['ui_close', 'ui_back'], tab: ['ui_tab', 'ui_hover'], error: ['ui_error', 'ui_deny', 'ui_back'], slider: ['ui_slider', 'ui_tick', 'ui_hover'], on: ['ui_toggle_on', 'ui_confirm'], off: ['ui_toggle_off', 'ui_back'], key: ['ui_key', 'ui_hover'], good: ['ui_good', 'ui_confirm'], bad: ['ui_bad', 'ui_error'], save: ['ui_save', 'ui_confirm'],
  map: ['ui_map', 'ui_open'], mapClose: ['ui_map_close', 'ui_close'], pin: ['ui_pin', 'ui_waypoint', 'ui_confirm'], wheel: ['ui_wheel_open', 'ui_open'], wheelClose: ['ui_wheel_close', 'ui_close'], tick: ['ui_tick', 'ui_hover'],
  phone: ['ui_phone_open', 'ui_open'], notify: ['phone_notify', 'ui_notify'], ring: ['phone_ring'], pickup: ['phone_pickup', 'ui_confirm'], hangup: ['phone_hangup', 'ui_back'], send: ['phone_send', 'ui_confirm'], receive: ['phone_receive', 'phone_notify'], shutter: ['camera_shutter', 'shutter'],
  toast: ['ui_toast', 'phone_notify'], objective: ['ui_objective', 'ui_confirm'], postal: ['ui_postal', 'ui_objective'], cashIn: ['ui_cash_in', 'coins'], cashOut: ['ui_cash_out', 'coins'], till: ['till', 'cash_register', 'coins'], tide: ['ui_tide_up', 'ui_error'], ebb: ['ui_tide_down', 'ui_back'], count: ['ui_count', 'race_count', 'ui_confirm'], go: ['ui_go', 'race_go', 'ui_confirm'], heart: ['ui_heartbeat_loop'],
  card: ['stinger_start', 'ui_map'], chapter: ['stinger_chapter', 'stinger_start'], place: ['stinger_discovery', 'ui_objective'], passed: ['stinger_passed', 'mission_passed', 'ui_passed'], failed: ['stinger_failed', 'mission_failed', 'ui_failed'], wasted: ['stinger_wasted', 'stinger_failed'], busted: ['stinger_busted', 'stinger_failed'],
} satisfies Record<string, string[]>;
export type UiSound = keyof typeof IDS;
let known: Set<string> | null = null; const last: Record<string, number> = {}; const pick: Record<string, string> = {};
/** the audio system tells which ids exist (manifest); until then the first candidate is tried */
export function knownSounds(ids: Iterable<string>) { known = new Set(ids); for (const k in pick) delete pick[k]; }
/** plays on the interface bus, which goes on while the city stands still; the short pieces of music go through the score, which ducks everything else and never plays one twice */
export function sfx(c: Ctx, id: UiSound, o: { gain?: number; pitch?: number; loop?: boolean } = {}): SoundHandle | null {
  const t = performance.now(); if (id === 'hover' || id === 'slider' || id === 'tick') { if (t - (last[id] ?? 0) < 45) return null; last[id] = t; }
  const L: string[] = IDS[id], name = pick[id] ??= L.find(i => known?.has(i)) ?? L[0]; if (known && !known.has(name)) return null;
  try { const A = c.audio as any; if (name.startsWith('stinger_') && A?.stinger) { A.stinger(name); return null; } return A?.play(name, { bus: 'ui', ...o }) ?? null; } catch { return null; }
}
