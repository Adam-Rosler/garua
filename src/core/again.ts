/** Small files the start cannot do without and that do not go through gbin.ts (physics, sound mixer, map sheet): one lost request must not cost the whole visit.
 *  Tries again after a short pause, longer each time (about 36 s in all), at once when the line is back. */
export async function fetchAgain(url: string, tries = 10): Promise<Response> {
  for (let k = 0; ; k++) {
    const stop = new AbortController(); /* no answer at all, or stuck half way */ let timer = setTimeout(() => stop.abort(), 15000);
    try { const r = await fetch(url, { signal: stop.signal }); clearTimeout(timer); timer = setTimeout(() => stop.abort(), 90000); if (r.ok) return new Response(await r.arrayBuffer(), { headers: r.headers }); if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) return r; throw new Error(`${r.status} ${url}`); }
    catch (e) { if (k + 1 >= tries) throw e; await new Promise<void>(go => { const t = setTimeout(go, Math.min(6000, 400 * 2 ** k)); (globalThis as any).addEventListener?.('online', () => { clearTimeout(t); go(); }, { once: true }); }); } finally { clearTimeout(timer); }
  }
}
/** For the loaders of physics, which fetch their module themselves and only once: the address of a copy that has already arrived */
export async function arrivedURL(url: string, type = 'application/wasm', disk = !!(globalThis as any).process?.versions?.node): Promise<string> { if (disk) return url; /* in Node, also behind a stand-in for the page, the loaders read from the disk and know no blob: address */ const r = await fetchAgain(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return URL.createObjectURL(new Blob([await r.arrayBuffer()], { type })); }
/** A helper thread whose script may get lost on the way. Until it answers for the first time everything it was told is kept; if its script did not arrive it is started again and told again.
 *  A mistake inside the script (an error with a message) is passed on as before. Looks like a Worker from outside. */
export function sureWorker(make: () => Worker, tries = 10): Worker {
  let w!: Worker, told: any[] | null = [], over = false, k = 0; const me: any = {
    onmessage: null, onerror: null,
    postMessage(m: any, t: Transferable[] = []) { if (told) told.push(t.length ? structuredClone(m) : m); w.postMessage(m, t); },
    terminate() { over = true; told = null; w.terminate(); },
  };
  const start = () => {
    const x = w = make(); x.onmessage = e => { told = null; me.onmessage?.(e); };
    x.onerror = e => { if (over || x !== w) return; if (!told || (e as ErrorEvent).message || ++k >= tries) { me.onerror?.(e); return; } x.terminate(); setTimeout(() => { if (over || !told) return; const again = told; start(); for (const m of again) w.postMessage(m); }, Math.min(6000, 400 * 2 ** (k - 1))); };
  };
  start(); return me as Worker;
}
