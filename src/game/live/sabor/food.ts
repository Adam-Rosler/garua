// What food does, in one place, for every cart, table, bag and delivery on the computer and on the phone.
//
//   Salud    health points that come back while you eat.
//   Energía  seconds in which you do not tire and run a little faster.
//
// Food is mostly health, a drink is mostly energy. Nothing else changes: the same dish does the same wherever you eat it.
export interface Fare { kind?: string; hp?: number; stamina?: number }
export const MAX_ENERGY = 120;
/** how much faster the legs are with energy left */
export const SPRING = 1.08;
/** extra health that comes with a yapa */
export const YAPA = 10;
export interface Good { hp: number; energy: number }
export const good = (d: Fare | undefined): Good => {
  if (!d) return { hp: 0, energy: 0 };
  const eats = d.kind === 'food' || d.kind === 'drink', drink = Math.round((d.stamina ?? 0) * 60);
  return { hp: d.hp ?? 0, energy: !eats ? 0 : d.kind === 'food' ? Math.max(drink, Math.round((d.hp ?? 0) / 2)) : drink };
};
type Say = { es: string; en: string };
/** «+60 salud · +30 energía» */
export function effect(d: Fare | undefined, yapa = false): Say {
  const { hp, energy } = good(d), h = hp + (yapa ? YAPA : 0), es: string[] = [], en: string[] = [];
  if (h) { es.push(`+${h} salud`); en.push(`+${h} health`); }
  if (energy) { es.push(`+${energy} energía`); en.push(`+${energy} energy`); }
  return { es: es.join(' · '), en: en.join(' · ') };
}
export const addEnergy = (now: number | undefined, more: number) => Math.min(MAX_ENERGY, Math.max(0, now ?? 0) + more);
/** «0:45» */
export const clock = (s: number) => { const n = Math.max(0, Math.ceil(s)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };
/** a share of a meal for the desktop's lead: 1 is all of it. The tank of the lungs fills with it */
export function nourish(P: any, d: Fare | undefined, share = 1, yapa = false): void {
  const g = good(d), hp = (g.hp + (yapa ? YAPA : 0)) * share, e = g.energy * share;
  if (hp > 0) P.heal?.(hp);
  if (e > 0) { P.energy = addEnergy(P.energy, e); P.stamina = Math.min(1, (P.stamina ?? 0) + e / 60); }
}
