// Materials and models of the full game for the trips. Imported on Ultra only (dynamic import), so other levels load nothing of it.
import * as T from 'three';
import type { MobileCar, MobilePerson } from '../../../mobile/models';
import type { PropData } from '../../../mobile/world/props';
import { Cars } from './cars';
import { People } from './people';
import { air, plantKinds, Plants, type Patch } from './plants';
import { Surfaces, surfaceCells, surfaceLib } from './surfaces';
import { supported, Textures } from './textures';

export class UltraKit {
  /** Called once for every colour material, before its first use. Set it before load() ends. */
  patch?: Patch;
  readonly tex: Textures;
  readonly plantsOf: Plants;
  readonly cars: Cars;
  readonly people: People;
  /** plaster, brick, asphalt, slabs...: put `surfaces.uniforms` into the shader and `surfaceLib` before main() */
  readonly surfaces: Surfaces;
  private constructor(renderer: T.WebGLRenderer) {
    const hook = () => this.patch;
    this.tex = new Textures(Math.min(16, renderer.capabilities.getMaxAnisotropy()));
    this.plantsOf = new Plants(this.tex, hook);
    this.cars = new Cars(this.tex, hook);
    this.people = new People(this.tex, hook);
    this.surfaces = new Surfaces(Math.min(16, renderer.capabilities.getMaxAnisotropy()));
  }
  /** Throws when the card cannot read BC7/BC5: stay on High then. */
  static async load(renderer: T.WebGLRenderer, rideId: string, patch?: Patch) {
    if (!supported(renderer)) throw Error('Ultra needs BC7 and BC5 textures');
    const kit = new UltraKit(renderer); kit.patch = patch;
    const moto = ['carabayllo', 'olivos', 'sjl', 'ate', 'chaclacayo', 'trujillo'].includes(rideId);
    await Promise.all([kit.plantsOf.load(), kit.cars.load(moto, rideId === 'carabayllo' || rideId === 'olivos'), kit.surfaces.load()]);
    return kit;
  }
  /** plant types drawn here; Furniture keeps them in its collision index only */
  owns(type: string) { return this.plantsOf.owns(type); }
  /** add once to the scene: the trees of all blocks */
  get forest() { return this.plantsOf.object; }
  /** trees of one block; dispose() takes them away again */
  plants(data: PropData, at: (x: number, z: number) => number) { return this.plantsOf.plant(data, at); }
  /** a vehicle; its driver appears when it first moves. Hide the group 'occupant' while the player drives it. */
  car(variant: number) {
    const c = this.cars.car(variant), id = Math.abs(Math.trunc(variant));
    if (c) this.people.drive(c, ((id * 2246822519 + 77) >>> 0) / 2 ** 32, c.root.name === 'trimoto', this.cars.reach(variant));
    return c;
  }
  /** the player (Maca) sits at the wheel of `car` instead of its driver; without a car: got out. May be called every frame. */
  board(car?: MobileCar, variant = 0, name = 'maca') { this.people.board(car as any, name, car && this.cars.reach(variant)); }
  /** full body for a person of the light client (same movement, same interface); fetches its files by itself */
  dress(p: MobilePerson, seed?: number) { return this.people.dress(p, seed); }
  /** once per frame, before every pass. `eye` = camera, in the space of the trip */
  tick(time: number, eye: T.Vector3, wind = .34) {
    air.time.value = time; air.wind.value.z = wind;
    this.plantsOf.update(eye);
    this.people.update(eye);
  }
  dispose() { this.people.dispose(); this.plantsOf.dispose(); this.cars.dispose(); this.tex.dispose(); this.surfaces.dispose(); }
}
export { plantKinds, surfaceCells, surfaceLib };
