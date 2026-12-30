// Pure magazine, reload, ammo-advice and hit-marker timing rules shared between desktop and phone.
export type AmmoAdvice = '' | 'reload' | 'busy' | 'none';

export const SERVICE_MAG:number = 15;
export const MAX_9MM:number = 400;
/** Hit confirmation marker duration in seconds (desktop reticle.ts). */
export const HIT_TIME = .24;
export const KILL_TIME = .5;

/** Magazine capacity including an optional chambered round when reloading non-empty. */
export function reloadCapacity(magSize: number, currentMag: number, chamber: boolean, locked: boolean): number {
  return magSize + (chamber && !locked && currentMag > 0 ? 1 : 0);
}

/** True when a magazine reload is allowed given current count, capacity and reserve. */
export function canReload(currentMag: number, capacity: number, reserve: number): boolean {
  return currentMag < capacity && reserve > 0;
}

/** Moves as many rounds as fit from reserve into the magazine. */
export function transferAmmo(
  currentMag: number,
  capacity: number,
  reserve: number,
  infinite = false,
): { mag: number; reserve: number; loaded: number } {
  const available = infinite ? capacity : Math.max(0, reserve);
  const loaded = Math.max(0, Math.min(capacity - currentMag, available));
  return {
    mag: currentMag + loaded,
    reserve: infinite ? reserve : Math.max(0, reserve - loaded),
    loaded,
  };
}

/** Low-ammo / reload prompt state shared by desktop cluster.ts and mobile HUD. */
export function ammoAdvice(
  mag: number,
  magSize: number,
  reserve: number,
  reloading: boolean,
  infinite = false,
): AmmoAdvice {
  if (infinite) return '';
  if (reloading) return 'busy';
  if (reserve > 0) return mag <= Math.floor(magSize * .27) ? 'reload' : '';
  return mag > 0 ? '' : 'none';
}
