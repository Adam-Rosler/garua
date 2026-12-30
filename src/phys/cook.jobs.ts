// Worker side of ctx.physics.addMesh / cookShapes. The WASM is fetched on the first job only.
export const jobs = {
  'phys.cook': async (a: { pos: Float32Array; idx: Uint32Array; surf: Uint8Array | null; fast?: boolean }) => { const { cookMesh } = await import('./cook'); const c = await cookMesh(a.pos, a.idx, { surface: a.surf ?? undefined, fast: a.fast }); return { result: c, transfer: c ? [c.bin.buffer] : [] }; },
  'phys.shapes': async (a: { shapes: any[] }) => { const { cookShape, cookTransfer } = await import('./cook'); const r = []; for (const s of a.shapes) r.push(await cookShape(s)); return { result: r, transfer: cookTransfer(...r) }; },
};
