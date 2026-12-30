import { AddressForAll, type DoorData, type DoorRecord } from './addressforall';
import { fetchBuf, tryJSON } from './gbin';

declare const __GARUA_DOORS__: boolean | undefined;
/** True only when this build ships the optional AddressForAll overlay file. */
export const hasDoorOverlay = typeof __GARUA_DOORS__ === 'boolean' ? __GARUA_DOORS__ : false;

// Authored hosts are not ordinary street frontages. These are game IDs, never source references.
const hosts = new Set<string>(["b5k2slxn", "b7x5vb1i", "b9fko7eo", "bdmw8vy7", "bdzibmky", "bedgnoeu", "bh65cgum", "bhuj3bbp", "bp3x6qkx", "bte41b7k", "bvovhnmz", "bvvem3lu", "bwmt6bh2", "bxrvzgml", "bzvvkrf3", "bzy3qhy3"]);
const expected = 'cffb0887c9fcf848a0462d37d11f4591a5d1ec4cb3b1f06cacaaa966d4552f6d';

async function loadDoors() {
  const [bytes, centres] = await Promise.all([
    fetchBuf('data/addressforall/doors.json'),
    tryJSON<number[][]>('data/ui/building_centers.json'),
  ]);
  if (globalThis.crypto?.subtle) {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    if (Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') !== expected)
      throw new Error('Wrong AddressForAll release');
  }
  const data: DoorData = JSON.parse(new TextDecoder().decode(bytes));
  if (data.doors?.length !== 32682 || data.streets?.length !== 355 || data.fronts?.length !== 8952)
    throw new Error('Incomplete AddressForAll layer');
  return new AddressForAll(data, hosts, centres ?? []);
}

export type AddressStatus = 'off' | 'loading' | 'on' | 'unavailable';

/** One session-only opt-in. Keep a denied or failed download out of the base map's loading path. */
export class AddressLayer {
  private ticket = 0;
  private listeners = new Set<() => void>();
  private value?: AddressForAll;
  private state: AddressStatus = 'off';
  private version = 0;

  constructor(private readonly load = loadDoors) {}
  get active() { return this.value; }
  get status() { return this.state; }
  get revision() { return this.version; }
  subscribe(fn: () => void, signal?: AbortSignal) {
    if (signal?.aborted) return () => {};
    this.listeners.add(fn);
    const off = () => { this.listeners.delete(fn); };
    signal?.addEventListener('abort', off, { once: true });
    return off;
  }

  private update(state: AddressStatus, data?: AddressForAll) {
    if (this.value !== data) this.version++;
    this.state = state;
    this.value = data;
    for (const fn of this.listeners) fn();
  }

  async set(on: boolean) {
    if (!on) {
      this.ticket++;
      this.update('off');
      return;
    }
    if (this.state === 'loading' || this.state === 'on') return;
    const ticket = ++this.ticket;
    this.update('loading');
    let data: AddressForAll;
    try {
      data = await this.load();
    } catch {
      if (ticket === this.ticket) this.update('unavailable');
      return;
    }
    if (ticket === this.ticket) this.update('on', data);
  }

  /** A missing result inside the district stays blank. Never combine address sources there. */
  number(r: DoorRecord) {
    return this.value?.coversRecord(r) ? this.value.numberFor(r) : r.num;
  }
}

export const addressLayer = new AddressLayer();
