export class Events { private m = new Map<string, Set<(p: any) => void>>();
  on<T = any>(name: string, f: (p: T) => void) { let s = this.m.get(name); if (!s) this.m.set(name, s = new Set()); s.add(f); return () => s!.delete(f); }
  once<T = any>(name: string, f: (p: T) => void) { const off = this.on<T>(name, p => { off(); f(p); }); return off; }
  emit(name: string, payload?: any) { const s = this.m.get(name); if (s) for (const f of [...s]) { try { f(payload); } catch (e) { console.error(`[event ${name}]`, e); } } } }
