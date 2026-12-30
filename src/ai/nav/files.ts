import { loadGBin, type GBin } from '../../core/gbin';

// Only the immutable network arrays are shared. Search queues, routing
// estimates and per-trip state are still private to each worker.
type Graph = 'roads' | 'ped';
const files = new Map<Graph, Promise<GBin>>();
export const canShareGraph = typeof SharedArrayBuffer !== 'undefined' && globalThis.crossOriginIsolated;
function shared(source: GBin) {
  if (!canShareGraph) return source;
  const arrays = Object.values(source.arr);
  if (!arrays.length) return source;
  const memory = new SharedArrayBuffer(source.bytes);
  new Uint8Array(memory).set(new Uint8Array(arrays[0].buffer));
  for (const [key, a] of Object.entries(source.arr))
    source.arr[key] = new a.constructor(memory, a.byteOffset, a.length);
  return source;
}
export function graphFile(name: Graph, priority = 0): Promise<GBin> {
  const old = files.get(name);
  if (old) return old;
  const pending = loadGBin('data/net/' + name + '.gbin', priority).then(shared);
  files.set(name, pending);
  void pending.catch(() => { if (files.get(name) === pending) files.delete(name); });
  return pending;
}
export function receiveGraphs(graphs: Record<Graph, GBin>) {
  for (const name of ['roads', 'ped'] as const)
    files.set(name, Promise.resolve(graphs[name]));
}
