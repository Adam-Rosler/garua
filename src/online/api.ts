import type { Look } from './look';
/** Network boundary shared by the desktop and touch roam clients. All positions
 * are game metres. Nothing here references a save, device, account or real GPS. */
export const kinds = ['foot','taxi','car','combi','bus','moto','boat','truck'] as const;
export type Kind = typeof kinds[number];
export const weapons = ['fists','bat','stun','pistol'] as const;
/** Only to be seen: nobody can be hurt over the network. `shots` counts on and starts again at 0 after 3. */
export type Gear = { weapon: typeof weapons[number]; stance: 'free' | 'ready' | 'reload' | 'aim'; shots: number };
export interface Pose {
  x: number; y: number; z: number; yaw: number;  // horizontal forward vector (sin yaw, cos yaw)
  kind: Kind; lead: 'maca' | 'teo';
  speed: number;  // signed metres/second
  action?: 'idle' | 'run' | 'jump' | 'wave' | 'dance' | 'sit' | 'brake' | 'away';
  gear?: Gear;  // weapon in the hand; missing for players of an older version
}
export interface Peer extends Pose {
  id: number;        // random room-local positive integer
  color: number;     // 24-bit rgb
  name: string;      // callsign of the place or the cleaned name of an own character, render as textContent
  look?: Look;       // body and colours; missing for players of an older version
  phrase: string;    // short translated quick-chat line or empty
  age: number;       // seconds since last message
}
export type Marker = { x: number; z: number; label: string; color: number };
export interface Adapter {
  /** Null during loading, scripted missions and private interiors. */
  sample(): Pose | null;
  /** Local, checked placement inside the park at the beginning of a shared visit. */
  land?(x:number,z:number,yaw:number):boolean;
  /** Body, colours and name of the player, asked once when a room is joined. */
  look?(): Look | null;
  /** Render the latest interpolated snapshots without affecting local physics.
   * A missing peer (including an empty list) should be removed. */
  draw(peers: readonly Peer[], dt: number, marker?: Marker): void;
  /** Local player initiated fast travel. Use game collision/room checks. */
  travel(x: number, z: number): Promise<boolean>;
  /** Set a navigable waypoint using the device's normal map/route system. */
  waypoint(x: number, z: number): void;
  clearWaypoint?(): void;
  dispose(): void;
}
export interface OnlineController {
  readonly active: boolean;
  readonly racing?: boolean;
  frame(dt: number): void;   // dt in seconds
  /** room: joined by itself as soon as the player stands in the street */
  open(room?: string): void;
  dispose(): void;
}
