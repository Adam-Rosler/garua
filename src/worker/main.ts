// Generic worker: collects every *.jobs.ts module. "$all:" jobs block this worker until each sibling has taken one (barrier by BroadcastChannel).
const mods = import.meta.glob('../**/*.jobs.ts'); const table: Record<string, (a: any) => any> = {}; let booted: Promise<void> | null = null;
let lost = 0; async function boot() { for (const k in mods) { try { const m: any = await mods[k](); Object.assign(table, m.jobs ?? {}); } catch (e) { lost++; console.warn('[worker] failed to load', k, e); } } }
(globalThis as any).__arrived = (n: number) => (self as any).postMessage({ arrived: n });
{ let n = 0; (globalThis as any).__net = (d: number) => { n = d ? Math.max(0, n + d) : Math.max(0, n - 1); (self as any).postMessage({ net: n }); }; }
self.onmessage = async (e: MessageEvent) => {
  const m = e.data; if (m.init) { (globalThis as any).__GARUA_BASE = m.init.base; booted = boot(); await booted; /* a part did not arrive: a fresh worker can ask for it again, this one cannot. The last one works with what it has */ (self as any).postMessage(lost && !m.init.last ? { broken: true } : { ready: true }); return; }
  await booted; const all = m.name.startsWith('$all:'); const name = all ? m.name.slice(5) : m.name;
  try { const f = table[name]; if (!f) throw new Error('unknown job ' + name); const r = (await f(m.args)) ?? {}; if (all) await new Promise(r => setTimeout(r, 60)); (self as any).postMessage({ id: m.id, result: r.result }, r.transfer ?? []); }
  catch (err: any) { (self as any).postMessage({ id: m.id, err: String(err?.stack ?? err) }); }
};
export { };
