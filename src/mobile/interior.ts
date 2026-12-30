import * as T from 'three';
import { buildRoom } from './interior/room';

export type InteriorAction = 'exit' | 'food' | 'rest' | 'shop' | 'collection' | 'other';
export type Obstacle = { x: number; z: number; width: number; depth: number };
export interface Interaction {
  x: number; z: number; range: number; action: InteriorAction; label: string; detail?: string;
}
export interface Room {
  group: T.Group;
  ready: Promise<void>;
  name: string;
  halfWidth: number;
  halfDepth: number;
  obstacles: Obstacle[];
  actions: Interaction[];
  focus?: {x:number;z:number};
  update?(dt:number):void;
  dispose(): void;
}

/** One walkable ground floor in local coordinates. The door is on the south wall. */
export class Interior {
  readonly name: string;
  readonly ready: Promise<void>;
  detail = '';
  readonly spawn: { x: number; y: number; z: number; yaw: number };
  readonly collection: boolean;
  private room: Room;

  constructor(scene: T.Scene, record: any, es: boolean, display?: Room) {
    this.collection = !!display;
    this.room = display ?? buildRoom(record, es);
    this.name = this.room.name;
    this.ready = this.room.ready;
    this.spawn = { x: 0, y: 0, z: this.room.halfDepth - 3, yaw: Math.PI };
    scene.add(this.room.group);
  }

  get focus(){return this.room.focus;}
  update(dt:number) { this.room.update?.(dt); }
  blocked(x: number, z: number, radius: number): boolean {
    const { halfWidth, halfDepth, obstacles } = this.room;
    if (Math.abs(x) + radius > halfWidth || Math.abs(z) + radius > halfDepth) return true;
    for (const item of obstacles) {
      const dx = Math.max(0, Math.abs(x - item.x) - item.width * .5);
      const dz = Math.max(0, Math.abs(z - item.z) - item.depth * .5);
      if (dx * dx + dz * dz <= radius * radius) return true;
    }
    return false;
  }

  private nearby(x: number, z: number) {
    let closest: Interaction | undefined;
    let best = Infinity;
    for (const item of this.room.actions) {
      const d = (x - item.x) ** 2 + (z - item.z) ** 2;
      if (d <= item.range * item.range && d < best) { closest = item; best = d; }
    }
    return closest;
  }
  prompt(x: number, z: number): string | null { return this.nearby(x, z)?.label ?? null; }
  use(x: number, z: number): InteriorAction | null {
    const item = this.nearby(x, z);
    this.detail = item?.detail ?? '';
    return item?.action ?? null;
  }
  dispose(): void {
    this.room.group.removeFromParent();
    this.room.dispose();
  }
}
