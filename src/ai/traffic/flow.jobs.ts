import { workerRouter } from '../nav/nav.jobs'; import { destinations, fieldOf } from './flow'; import { Zones } from './zones';
let Z: Zones | null = null;
let D: ReturnType<typeof destinations> | null = null;
export const jobs = {
  /** the list of destinations (one second of work, therefore not on the main thread) */
  'traffic.dests': async () => { const R = await workerRouter(); D ??= destinations(R.g); return { result: D }; },
  /** exact conflict zones of the connectors c0 ≤ c < c1 */
  'traffic.zones': async (a: { c0: number; c1: number }) => { const R = await workerRouter(); Z ??= new Zones(R.g); const data = Z.bake(a.c0, a.c1); return { result: { c0: a.c0, data }, transfer: [data.buffer] }; },
  /** fields for the destinations a.ids; a.time = measured seconds per lane (optional) */
  'traffic.fields': async (a: { ids?: number[]; time?: Float32Array }) => { const R = await workerRouter(); D ??= destinations(R.g); const ids = a.ids ?? D.map(d => d.id), f = ids.map(i => fieldOf(R, D![i], a.time)); return { result: { ids, f }, transfer: f.map(x => x.buffer) }; },
};
