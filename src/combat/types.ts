// Shared types of the combat area. Public contract: docs/runtime/combat.md
import type { Actor, Ctx, Damage, Entity, V3Like, Vehicle } from '../core/types';
export type WeaponKind = 'melee' | 'gun' | 'throw';
export type AmmoId = '9mm' | '12g' | 'volt';
export type AimStyle = 'none' | 'pistol' | 'long' | 'throw' | 'melee';
export type Faction = NonNullable<Entity['faction']>;
/** pose of a grip socket: position xyz + quaternion xyzw */
export type Pose7 = Float32Array;
export interface GunDef {
  ammo: AmmoId; mag: number; /** one more round can sit in the chamber */ chamber: boolean; rpm: number; auto: boolean; pellets: number;
  /** torso damage per projectile at muzzle energy (100 kills) */ damage: number;
  /** m/s, kg, drag 1/m (v' = -k v²) */ v0: number; mass: number; drag: number;
  /** cone half angles in radians */ spread: { hip: number; aim: number; move: number; perShot: number; max: number; recover: number; choke: number };
  /** radians per shot; pattern repeats its tail; recover = share of the climb the shooter pulls back by himself */ recoil: { up: number; side: number; pattern: number[][]; recover: number; rate: number; back: number; rise: number; roll: number };
  loud: number; reload: 'mag' | 'shell'; reloadTime: number; reloadEmpty: number; pump?: number; muzzle: number[]; eject: number[]; ejectDir: number[]; casing: 'c9' | 'c12'; zero: number; /** rubber shot: hurts and throws people off balance, never goes in */ soft?: boolean;
}
export interface MeleeDef { /** metres from the grip to the striking end */ reach: number; /** base torso damage of a light / heavy blow */ light: number; heavy: number; mass: number; type: 'blunt' | 'blade'; twoHand: boolean; speed: number; stun: number; /** kJ against walls and props */ energy: number; wear: number }
export interface ThrowDef { mass: number; speed: number; radius: number; fuse: number; on: 'impact' | 'fuse' | 'hit'; effect: 'fire' | 'smoke' | 'glass' | 'blunt'; damage: number; spin: number }
export interface WeaponDef {
  id: string; es: string; en: string; kind: WeaponKind; slot: number; model: string | null; price: number; desc: { es: string; en: string }; weight: number; aimStyle: AimStyle; equip: number;
  gun?: GunDef; melee?: MeleeDef; throw?: ThrowDef; /** legal to carry openly without anyone minding */ harmless?: boolean; mag: number; ammo?: AmmoId; stack?: number; /** lies on the ground as this weapon (special loads of the police) */ dropAs?: string;
}
export interface WeaponItem { id: string; mag: number; n: number; /** rounds that fit this weapon outside of it; refreshed by ctx.combat.loadout() */ reserve?: number }
export interface Loadout { items: WeaponItem[]; cur: string; ammo: Record<string, number>; infinite?: boolean }
/** what a projectile or a fist hit on a body */
export type Zone = 'head' | 'neck' | 'chest' | 'belly' | 'pelvis' | 'arm_l' | 'arm_r' | 'hand_l' | 'hand_r' | 'leg_l' | 'leg_r' | 'foot_l' | 'foot_r';
export interface BodyHit { ent: Entity; zone: Zone; bone: string; t: number; tOut: number; point: number[]; normal: number[] }
export interface CoverSpot { pos: number[]; /** unit vector from the spot to the thing that protects */ dir: number[]; low: boolean; /** side step (metres, + = left when facing dir) that opens the line of fire; 0 = shoot over the top */ peek: number; body: number; veh: Vehicle | null; /** 1 = the enemy can be seen from the corner, less = something else is in the way */ sight?: number; score: number; user: any; t: number }
export interface HudHit { t: number; kind: 'hit' | 'head' | 'kill' | 'armor' }
export interface HudDmg { t: number; from: number[]; amount: number }
export interface CombatHud {
  show: boolean; weapon: string; es: string; en: string; icon: string; kind: WeaponKind; mag: number; magSize: number; reserve: number; infinite: boolean; reload: number; aim: number; aimStyle: AimStyle; spread: number;
  target: 'none' | 'hostile' | 'neutral' | 'police' | 'friend'; blocked: number[] | null; hits: HudHit[]; dmg: HudDmg[]; arc: Float32Array | null; arcN: number; lock: Entity | null; charge: number; suppressed: number; bleeding: number; /** yaw the lead's body should turn to now (aiming, firing, a blow), null = free */ face?: number | null; /** guard is up: jump means dodge */ guard: boolean; guardHeld: boolean; parry: boolean; counter: boolean; stamina?: number;
}
export type CombatDamage = Damage & { zone?: Zone; /** set when armour and zone are already applied */ final?: boolean; energy?: number; knock?: number };
/** a text in both languages */
export interface L { es: string; en: string }
export type { Actor, Ctx, Damage, Entity, V3Like, Vehicle };
