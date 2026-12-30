import { tidx } from './grid';

interface Coverage {
  /** tx, tz, first offset, end offset in runs */
  tiles: [number, number, number, number][];
  /** Pairs of start/end indices in the 512 × 512 quarter-metre cover map. */
  runs: Uint32Array;
}

const occupied = new Map<number, Uint32Array>();

export const jobs = {
  'world.parkCover'({ tiles, runs }: Coverage) {
    occupied.clear();
    for (const [x, z, a, b] of tiles) occupied.set(tidx(x, z), runs.subarray(a, b));
    return { result: null };
  },
};

/** Add authored beds and decks to this worker's temporary cover map. The
 * shared landmark cover pack is left alone, as are all ordinary city tiles. */
export function parkCover(tx: number, tz: number, map: Uint8Array | null) {
  const runs = occupied.get(tidx(tx, tz));
  if (!runs) return map;
  map ??= new Uint8Array(512 * 512);
  for (let i = 0; i < runs.length; i += 2) map.fill(1, runs[i], runs[i + 1]);
  return map;
}
