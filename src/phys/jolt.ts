// Loads the Jolt WASM module (own SIMD build, see tools/phys/build_jolt.sh) and builds the simulation: layer tables, limits, solver settings.
// Single-threaded on purpose: works without cross-origin isolation, allows JS callbacks inside the step, and is fast enough (docs/runtime/physics.md, "Cost").
import initJolt from './wasm/jolt.js';
import wasmUrl from './wasm/jolt.wasm?url';
import { arrivedURL } from '../core/again';
import { LAYER } from '../core/types';

/** which layers a body of each layer touches in the simulation (queries use their own masks) */
const L = LAYER;
export const COLLIDES: Record<number, number> = {
  [L.world]: L.dynamic | L.character | L.vehicle | L.debris | L.ragdoll,
  [L.dynamic]: L.world | L.dynamic | L.character | L.vehicle | L.debris | L.ragdoll | L.glass | L.sensor,
  [L.character]: L.world | L.dynamic | L.character | L.vehicle | L.debris | L.ragdoll | L.glass | L.sensor,
  [L.vehicle]: L.world | L.dynamic | L.character | L.vehicle | L.debris | L.ragdoll | L.glass | L.sensor | L.foliage,
  [L.debris]: L.world | L.dynamic | L.character | L.vehicle | L.debris | L.ragdoll | L.glass,
  [L.ragdoll]: L.world | L.dynamic | L.character | L.vehicle | L.debris | L.ragdoll | L.glass | L.sensor,
  [L.glass]: L.dynamic | L.character | L.vehicle | L.debris | L.ragdoll,
  [L.sensor]: L.dynamic | L.character | L.vehicle | L.ragdoll,
  [L.foliage]: L.vehicle,
};
/** Jolt object layer = own group bits | (mask of groups it collides with) << 16 */
export const objLayer = (layer: number, mask = COLLIDES[layer] ?? 0xffff) => ((layer & 0xffff) | ((mask & 0xffff) << 16)) >>> 0;
export const MAX_BODIES = 24576;

/** names of the exports of tools/phys/garua.cpp */
const NAMES = ['io', 'poses', 'active', 'tables', 'init', 'step', 'events_cfg', 'events', 'event_peek', 'scrapes', 'broken', 'add', 'adopt', 'set_shape', 'remove', 'enable', 'alive', 'state', 'body', 'pose_set', 'kinematic', 'vel_set', 'impulse', 'twist', 'force', 'torque', 'wake', 'sleep', 'motion', 'layer', 'sensor', 'set', 'conveyor', 'bounds', 'kinetic',
  'shape', 'shape_ref', 'shape_free', 'shape_info', 'restore', 'mesh', 'ray', 'rays', 'ray_all', 'sphere', 'sweep', 'overlap', 'touch', 'blast', 'ghost', 'joint', 'joint_free', 'joint_motor', 'joint_drive', 'joint_friction', 'joint_state', 'joint_ptr', 'joint_steps', 'group', 'group_off', 'group_free', 'group_set',
  'field', 'field_move', 'field_free', 'wind', 'wet', 'ashore', 'buoy', 'walk_new', 'walk_body', 'walk_free', 'walk_set', 'walk_place', 'walk_enable', 'walk_height', 'walk', 'debug', 'stats', 'malloc', 'free'] as const;
export type Native = Record<(typeof NAMES)[number], (...a: number[]) => number>;

export interface JoltBoot { J: any; jolt: any; system: any; bi: any; n: Native; flavour: string }
export async function bootJolt(): Promise<JoltBoot> {
  const J: any = await initJolt(await arrivedURL(wasmUrl).then(at => ({ locateFile: () => at })));
  const s = new J.JoltSettings(); s.mMaxBodies = MAX_BODIES; s.mMaxBodyPairs = 65536; s.mMaxContactConstraints = 16384; s.mMaxWorkerThreads = 0;
  const bpl = new J.BroadPhaseLayerInterfaceMask(4), BP = (i: number) => new J.BroadPhaseLayer(i);
  bpl.ConfigureLayer(BP(0), L.world | L.glass | L.foliage, 0); bpl.ConfigureLayer(BP(1), L.dynamic | L.character | L.vehicle | L.ragdoll, 0); bpl.ConfigureLayer(BP(2), L.debris, 0); bpl.ConfigureLayer(BP(3), 0xffff, 0);
  s.mBroadPhaseLayerInterface = bpl; s.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterMask(bpl); s.mObjectLayerPairFilter = new J.ObjectLayerPairFilterMask();
  const jolt = new J.JoltInterface(s); J.destroy(s); const system = jolt.GetPhysicsSystem();
  const g = new J.Vec3(0, -9.81, 0); system.SetGravity(g); J.destroy(g);
  const ps = system.GetPhysicsSettings(); ps.mNumVelocitySteps = 8; ps.mNumPositionSteps = 2; ps.mTimeBeforeSleep = .5; ps.mPointVelocitySleepThreshold = .04; ps.mMinVelocityForRestitution = .8; system.SetPhysicsSettings(ps);
  const n = {} as Native; for (const k of NAMES) { n[k] = J['_g_' + k]; if (!n[k]) throw new Error('[physics] missing native function ' + k); }
  n.init(J.getPointer(system)); return { J, jolt, system, bi: system.GetBodyInterfaceNoLock(), n, flavour: 'st-simd' };
}
