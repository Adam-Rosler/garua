import { graphFile, receiveGraphs } from './files'; import { RoadGraph } from './graph'; import { Router } from './route'; import { PedGraph } from './ped'; import { cycleWays } from './cycle';
let R: Promise<Router> | null = null; export const workerRouter = () => R ??= graphFile('roads').then(b => new Router(new RoadGraph(b)));
export const jobs = {
  'nav.files': receiveGraphs,
  /** paths for bicycles as long lines with their street crossings */
  'nav.cycle': async () => { const [p, r] = await Promise.all([graphFile('ped'), workerRouter()]), o = cycleWays(new PedGraph(p), r.g); return { result: o, transfer: [o.off, o.pts, o.cum, o.w, o.ends, o.co, o.cross].map(x => x.buffer) }; },
  /** landmark distances for the A* lower bound */
  'nav.pedalt': async (a: { k: number }) => { const g = new PedGraph(await graphFile('ped')), m = g.landmarks(a.k); return { result: m, transfer: [m.table.buffer] }; },
  'nav.alt': async (a: { k: number }) => { const r = await workerRouter(), m = r.landmarks(a.k); return { result: { table: m.table, k: m.k }, transfer: [m.table.buffer] }; },
};
