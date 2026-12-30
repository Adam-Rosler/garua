// Save slots in IndexedDB (story autosave 0, manual 1–5, free roam autosave 6). Versioned: old saves are lifted to the current shape step by step.
import type { SaveInfo } from './types';
export const ROAM_SLOT = 6;
export const SAVE_VERSION = 3; const DB = 'garua', STORE = 'saves';
interface Row { slot: number; info: SaveInfo; data: any }
const memory = new Map<number, Row>(); let db: Promise<IDBDatabase | null> | null = null;
function open(): Promise<IDBDatabase | null> {
  return db ??= new Promise(res => { try { if (typeof indexedDB === 'undefined') return res(null); const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'slot' }); }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db = null; }; res(r.result); }; r.onerror = () => { console.warn('[save] no database, saves live until the page closes', r.error); res(null); }; r.onblocked = () => res(null); } catch (e) { console.warn('[save]', e); res(null); } });
}
const ask = <T>(d: IDBDatabase, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => new Promise((res, rej) => { const t = d.transaction(STORE, mode), q = f(t.objectStore(STORE)); q.onsuccess = () => { if (mode === 'readonly') res(q.result); }; q.onerror = () => rej(q.error); t.oncomplete = () => res(q.result); t.onabort = () => rej(t.error); });
/** steps[n] turns version n into n+1 */
const steps: Record<number, (d: any) => any> = {
  1: d => ({ ...d, v: 2, acts: d.acts ?? {}, live: d.live ?? {} }),
  2: d => ({ ...d, v: 3, estate: d.estate ?? { owned: d.properties ?? [] } }),
};
export function lift(d: any): any | null { if (!d || typeof d.v !== 'number') return null; if (d.v > SAVE_VERSION) { console.warn('[save] made by a newer version', d.v); return null; } while (d.v < SAVE_VERSION) { const s = steps[d.v]; if (!s) return null; d = s(d); } return d; }
// A failed IndexedDB write must remain playable even if an older row is still on disk.
export const Store = {
  // A mission rehearsal has its own short-lived slots, including manual saves.
  // Deliberately avoid opening the player's campaign database for that session.
  rehearsal() { memory.clear(); db=Promise.resolve(null); },
  async list(): Promise<SaveInfo[]> {
    const d = await open();
    const slots = new Map<number, SaveInfo>();
    if (d) try {
      const rows: Row[] = await ask(d, 'readonly', s => s.getAll());
      for (const r of rows) if (r?.info) slots.set(r.slot, r.info);
    } catch (e) { console.warn('[save] list', e); }
    for (const [slot, r] of memory) slots.set(slot, { ...r.info, temporary: true });
    return [...slots.values()].sort((a, b) => b.when - a.when);
  },
  async read(slot: number): Promise<any | null> {
    const d = await open();
    try {
      const r: Row | undefined = memory.get(slot) ?? (d ? await ask(d, 'readonly', s => s.get(slot)) : undefined);
      return r ? lift(structuredClone(r.data)) : null;
    } catch (e) { console.warn('[save] read', e); return null; }
  },
  /** Returns true only after the transaction has committed on disk. */
  async write(slot: number, info: SaveInfo, data: any): Promise<boolean> {
    const row: Row = { slot, info, data };
    const d = await open();
    if (d) try {
      await ask(d, 'readwrite', s => s.put(row));
      memory.delete(slot);
      return true;
    } catch (e) { console.warn('[save] write', e); }
    memory.set(slot, structuredClone(row));
    return false;
  },
  async remove(slot: number): Promise<void> {
    const d = await open();
    if (d) try { await ask(d, 'readwrite', s => s.delete(slot)); }
    catch (e) { console.warn('[save] delete', e); return; }
    memory.delete(slot);
  },
};
