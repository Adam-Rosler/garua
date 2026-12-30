import type { CombiStatus } from '../transit';

export type MobileAction = 'jump' | 'attack' | 'vehicle' | 'use' | 'pause' | 'map' | 'mission' | 'camera' | 'horn' | 'heal' | 'weapon' | 'reload' | 'ahora';
export interface MobileTargetMark {
  /** Normalized viewport coordinates 0..1 */
  x: number;
  y: number;
  hostile: boolean;
  distance: number;
}
export interface MobileCombatState {
  reticle: boolean;
  style: 'pistol' | 'stun' | 'melee';
  /** 0..1 dynamic spread expansion from movement & shots */
  spread: number;
  mag: number;
  magSize: number;
  reserve: number;
  reloading: boolean;
  reloadProgress: number;
  advice: '' | 'reload' | 'busy' | 'none';
  lock: MobileTargetMark | null;
  hitSeq: number;
  hitKind: 'hit' | 'ko' | 'stun';
  hitActive: boolean;
}
export interface Point { x: number; z: number }
export interface MobileMarker extends Point {
  name: string;
  kind?: 'mission' | 'place' | 'car' | 'shop' | 'food' | 'park' | 'school' | 'peer' | 'meeting' | 'game' | 'music' | 'tour';
  color?: string;
  detail?: string;
}
export interface MobileHUDState extends Point {
  /** World metres, facing (sin yaw, cos yaw). Speed in m/s. */
  yaw: number;
  cam?: number;
  hp: number;
  /** Seconds with energy left from the last meal. */
  energy?: number;
  money: number;
  street: string;
  zone?: string;
  time?: string;
  driving: boolean; motorbike?: boolean;
  inside?:boolean;
  speed: number;
  wanted?: number;
  objective?: string;
  target?: MobileMarker | null;
  route?: readonly Point[];
  markers?: readonly MobileMarker[];
  use?: string | null;
  canEnter?: boolean;
  combi?: CombiStatus | null;
  reverseState?: 'off' | 'ready' | 'active';
  healCooldown?: number;
  healCost?: number;
  weapon?: { id: 'fists' | 'bat' | 'stun' | 'pistol'; label: string; ammo?: string };
  combat?: MobileCombatState | null;
  guide?: string | null;
  /** The first lessons point at what they talk about. */
  teach?: '' | 'walk' | 'look' | 'use';
  /** "¿Qué hago ahora?": the words on the button, or nothing. */
  ahora?: { label: string; call: boolean } | null;
  /** Where to turn to for the target: 0 = straight on, + = right, radians. */
  bearing?: number | null;
}
export interface MobileHUDOptions {
  es: boolean;
  onAction: (action: MobileAction) => void;
  onTravel: (x: number, z: number) => void;
  onMap: (open: boolean) => void;
}
export interface MobileInput {
  /** The game consumes and zeroes lookX and lookY once per frame. */
  x: number; y: number; lookX: number; lookY: number;
  gas: number; brake: number; handbrake: boolean;
}
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const formatDistance = (n: number, es: boolean) => n < 1000
  ? Math.round(n) + ' m' : (n / 1000).toFixed(1).replace('.', es ? ',' : '.') + ' km';
export function setText(el: HTMLElement, text: string) {
  if (el.textContent !== text) el.textContent = text;
}
