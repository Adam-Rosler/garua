import { unzipAsset } from '../../tools/common/unzip-asset.mjs';
// Focused tests for door and rock fracture dynamics, physics launch responses, progressive boulder spalling, and deterministic save/load.
import { deepStrictEqual, ok } from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { PS } from '../../src/core/types';
import { Destruct } from '../../src/destruct';
import { doorLeverage, launchLeafFrag } from '../../src/destruct/joinery';
import { joinery, TAG_CORE, TAG_HINGE, TAG_METAL, TAG_SPLINT, type Grab, type LeafJob } from '../../src/destruct/leafgeo';
import { pack, propFracture, ROCK_CORE, ROCK_SPALL } from '../../src/destruct/propgeo';
import { recOf, rockSpallThreshold, toughness } from '../../src/destruct/proprec';
import { launchRockFrag } from '../../src/destruct/props';
import { r3 } from '../../src/destruct/geom';
import { S } from '../../src/destruct/soup';

const root = path.resolve(process.cwd(), 'public');
(globalThis as any).__GARUA_BASE = 'http://x/';
(globalThis as any).fetch = async (u: string) => {
  const f = path.join(root, u.replace('http://x/', ''));
  let b = fs.readFileSync(f);
  if (b[0] === 0x1f && b[1] === 0x8b) b = unzipAsset(b);
  return new Response(b as any);
};

/** Builds a synthetic front-facing door quad (2 triangles forming a quad, q[0]=1) matching facade Grab layout. */
function makeDoorGrab(x0: number, y0: number, x1: number, y1: number, z = -.06, mat = 1, leafs = 1): Grab {
  const v: number[] = [], m: number[] = [], k: number[] = [], q: number[] = [];
  const pushV = (x: number, y: number, zz: number) => {
    v.push(x, y, zz, 0, 0, 1, x, -y, 200, 175, 145, 255);
  };
  for (let i = 0; i < leafs; i++) {
    const a = x0 + (x1 - x0) * i / leafs, b = x0 + (x1 - x0) * (i + 1) / leafs;
    // tri 0: a,y0 -> b,y0 -> b,y1 (q=1 marks quad with tri 1)
    pushV(a, y0, z); pushV(b, y0, z); pushV(b, y1, z);
    m.push(mat); k.push(14); q.push(1);
    // tri 1: a,y0 -> b,y1 -> a,y1
    pushV(a, y0, z); pushV(b, y1, z); pushV(a, y1, z);
    m.push(mat); k.push(14); q.push(0);
  }
  return { v: Float32Array.from(v), m: Uint16Array.from(m), k: Uint8Array.from(k), q: Uint8Array.from(q) };
}

function makeJob(over: number, fam: LeafJob['fam'], blow: Partial<LeafJob['blow']> = {}, o: Partial<LeafJob> = {}): LeafJob {
  const W = o.W ?? 1.0, H = o.H ?? 2.15, leafs = o.leafs ?? 1;
  return {
    what: 'leaf', fam, W, H, y0: 0, a: .06, b: .12, leafs,
    g: makeDoorGrab(0, 0, W, H, -.06, 1, leafs),
    blow: { x: W * .82, y: 1.02, rx: .12, ry: .18, dir: [0, 0, -1], E: 2.2, kind: 'impact', ...blow },
    torn: null, over, sky: 1, seed: 1337, cook: false, max: 32, ...o,
  };
}

export const tests: Record<string, () => Promise<string | void> | string | void> = {
  doorWoodImpact() {
    // Deterministic hinge side for seed=1337
    const hingeLeft = r3(1337, 19, 3) < .5;
    const lockX = hingeLeft ? .86 : .14, hingeX = hingeLeft ? .08 : .92;
    // Moderate lock breach: must fracture into multiple planks + splinters AND leave a torn hinge stub
    const mod = joinery(makeJob(1.3, 'wood', { x: lockX, y: 1.02 }));
    const planks = mod.list.filter(f => !((f.tag ?? 0) & TAG_SPLINT));
    const splints = mod.list.filter(f => ((f.tag ?? 0) & TAG_SPLINT) !== 0);
    ok(planks.length >= 3, `expected >= 3 fractured wood planks on moderate breach, got ${planks.length}`);
    ok(splints.length >= 4, `expected >= 4 wood splinters, got ${splints.length}`);
    ok(mod.kept.ni > 0, 'expected jagged hinge-side wood stub in kept mesh on lock-side breach');
    // Stub must stay narrow on the hinge edge so doorway remains passable
    let sx0 = 1e9, sx1 = -1e9;
    for (let i = 0; i < mod.kept.n; i++) { sx0 = Math.min(sx0, mod.kept.pos[i * 3]); sx1 = Math.max(sx1, mod.kept.pos[i * 3]); }
    ok(sx1 - sx0 < .14, `hinge stub too wide: ${(sx1 - sx0).toFixed(3)} m`);
    // Splinters must cluster near the strike point, not uniformly across the far hinge edge
    const meanDx = splints.reduce((a, f) => a + Math.abs(f.com[0] - lockX), 0) / splints.length;
    ok(meanDx < .36, `splinters not clustered near impact: mean |dx|=${meanDx.toFixed(2)}`);

    // Heavy vehicle ram must produce finer impact-zone fragmentation than moderate breach
    const heavy = joinery(makeJob(3.8, 'wood', { x: .5, y: 1.05, rx: .45, ry: .45, E: 25 }));
    const heavyPlanks = heavy.list.filter(f => !((f.tag ?? 0) & TAG_SPLINT));
    ok(heavyPlanks.length > planks.length, `heavy impact should produce more planks (${heavyPlanks.length}) than moderate (${planks.length})`);
    ok(heavyPlanks.some(f => ((f.tag ?? 0) & TAG_CORE) !== 0), 'expected TAG_CORE planks inside impact footprint');

    // Direct hinge-edge strike must shear off the hinge side cleanly (no hinge stub)
    const hingeHit = joinery(makeJob(1.5, 'wood', { x: hingeX, y: 1.0 }));
    ok(hingeHit.kept.ni === 0, 'direct strike on hinge edge should not leave a hinge stub');

    // Double door struck on left leaf: left leaf must fracture more finely than distant right leaf
    const dbl = joinery(makeJob(2.6, 'wood', { x: .35, y: 1.05, rx: .15, ry: .2 }, { W: 1.8, leafs: 2 }));
    const leftPlanks = dbl.list.filter(f => !((f.tag ?? 0) & TAG_SPLINT) && f.com[0] < .9);
    const rightPlanks = dbl.list.filter(f => !((f.tag ?? 0) & TAG_SPLINT) && f.com[0] >= .9);
    ok(leftPlanks.length > rightPlanks.length, `struck left leaf (${leftPlanks.length}) should fragment more than right leaf (${rightPlanks.length})`);

    // Determinism check
    const mod2 = joinery(makeJob(1.3, 'wood', { x: lockX, y: 1.02 }));
    deepStrictEqual(mod.list.map(f => f.com.map(v => +v.toFixed(4))), mod2.list.map(f => f.com.map(v => +v.toFixed(4))));
    return `mod ${planks.length}p+${splints.length}s, heavy ${heavyPlanks.length}p, dbl ${leftPlanks.length}/${rightPlanks.length}`;
  },

  doorSteelAndShutter() {
    const hingeLeft = r3(1337, 19, 3) < .5;
    const lockX = hingeLeft ? .82 : .18;
    // High-impulse steel door tears into multiple bent metal panels + sheared hardware shards
    const stMod = joinery(makeJob(1.7, 'steel', { x: lockX, y: 1.0 }));
    ok(stMod.kept.ni > 0, 'expected bent hinge strip in kept for moderate steel door breach');
    ok(stMod.list.every(f => ((f.tag ?? 0) & TAG_METAL) !== 0), 'steel fragments should carry TAG_METAL');

    const stHigh = joinery(makeJob(3.6, 'steel', { x: .52, y: 1.05, rx: .35, ry: .35, E: 30 }));
    const panels = stHigh.list.filter(f => !((f.tag ?? 0) & TAG_SPLINT));
    const shards = stHigh.list.filter(f => ((f.tag ?? 0) & TAG_SPLINT) !== 0);
    ok(panels.length >= 2, `high-impulse steel door should tear into >= 2 bent panels, got ${panels.length}`);
    ok(shards.length >= 2, `expected sheared metal strips at high impulse, got ${shards.length}`);

    // Roller shutter: lower part tears out while upper ragged apron stays hanging
    const roll = joinery(makeJob(3.0, 'roll', { x: 1.1, y: .9, rx: .5, ry: .4 }, { W: 2.6, H: 2.4 }));
    ok(roll.list.length >= 2, `wide high-impulse shutter should tear into >= 2 panels, got ${roll.list.length}`);
    ok(roll.kept.ni > 0, 'roller shutter should leave torn upper apron hanging in kept');
    return `steel ${panels.length} panels + ${shards.length} shards, shutter ${roll.list.length} panels`;
  },

  doorLeverageAndLaunch() {
    // Lock/latch zone yields more easily than hinge edge on single and double doors
    const levCenter = doorLeverage(1.8, 2.2, 0, 2, 'wood', 'b1|1|door', .9, 1.05, 'melee');
    const levHinge = doorLeverage(1.8, 2.2, 0, 2, 'wood', 'b1|1|door', .08, 1.05, 'melee');
    ok(levCenter > levHinge * 1.4, `double-door lock leverage (${levCenter}) must exceed hinge (${levHinge})`);

    // Launch physics: proximity, splinter burst, lever-arm torque r x D, determinism
    const blow: LeafJob['blow'] = { x: .5, y: 1.0, rx: .2, ry: .2, dir: [0, 0, -1], E: 8, kind: 'impact' };
    const opt = { areal: 24, fam: 'wood' as const, speed: 6, seed: 42 };
    const vNear = [0, 0, 0], wNear = [0, 0, 0], vFar = [0, 0, 0], wFar = [0, 0, 0], vSplint = [0, 0, 0], wSplint = [0, 0, 0];
    launchLeafFrag({ com: [.52, 1.02, -.05], mass: 4, r: .25, tag: TAG_CORE }, 0, blow, opt, vNear, wNear);
    launchLeafFrag({ com: [.1, 1.9, -.05], mass: 8, r: .45, tag: TAG_HINGE }, 1, blow, opt, vFar, wFar);
    launchLeafFrag({ com: [.52, 1.02, -.05], mass: .08, r: .12, tag: TAG_SPLINT | TAG_CORE }, 2, blow, opt, vSplint, wSplint);
    ok(Math.abs(vNear[2]) > Math.abs(vFar[2]) * 1.5, 'impact-zone plank must travel faster along blow dir than far plank');
    ok(Math.hypot(...vSplint) > Math.hypot(...vNear), 'splinter must burst faster than heavy plank');

    // Lever-arm torque: above vs below pitches opposite (w[0]); left vs right yaws opposite (w[1])
    const vTop = [0, 0, 0], wTop = [0, 0, 0], vBot = [0, 0, 0], wBot = [0, 0, 0];
    launchLeafFrag({ com: [.5, 1.65, -.05], mass: 5, r: .3, tag: 0 }, 3, blow, opt, vTop, wTop);
    launchLeafFrag({ com: [.5, .35, -.05], mass: 5, r: .3, tag: 0 }, 4, blow, opt, vBot, wBot);
    ok(wTop[0] * wBot[0] < 0, `top (${wTop[0].toFixed(2)}) and bottom (${wBot[0].toFixed(2)}) must pitch in opposite directions`);

    const vL = [0, 0, 0], wL = [0, 0, 0], vR = [0, 0, 0], wR = [0, 0, 0];
    launchLeafFrag({ com: [.12, 1.0, -.05], mass: 5, r: .3, tag: 0 }, 5, blow, opt, vL, wL);
    launchLeafFrag({ com: [.88, 1.0, -.05], mass: 5, r: .3, tag: 0 }, 6, blow, opt, vR, wR);
    ok(wL[1] * wR[1] < 0, `left (${wL[1].toFixed(2)}) and right (${wR[1].toFixed(2)}) must yaw in opposite directions`);

    // Determinism check
    const vCheck = [0, 0, 0], wCheck = [0, 0, 0];
    launchLeafFrag({ com: [.52, 1.02, -.05], mass: 4, r: .25, tag: TAG_CORE }, 0, blow, opt, vCheck, wCheck);
    deepStrictEqual(vCheck, vNear);
    deepStrictEqual(wCheck, wNear);

    // Moderate lock breach: hinge-side plank swings about vertical axis
    const vSwing = [0, 0, 0], wSwing = [0, 0, 0];
    launchLeafFrag({ com: [.15, 1.0, -.05], mass: 12, r: .6, tag: TAG_HINGE }, 0, { ...blow, x: .85, E: 1.8 }, { ...opt, speed: 2.8, tip: true }, vSwing, wSwing);
    ok(Math.abs(wSwing[1]) > .6, `hinge plank on moderate breach should swing inward (|wy|=${Math.abs(wSwing[1]).toFixed(2)})`);
    return `lev ${levCenter.toFixed(2)}/${levHinge.toFixed(2)}, splint ${Math.hypot(...vSplint).toFixed(1)} vs core ${Math.hypot(...vNear).toFixed(1)} m/s`;
  },

  async rockClassificationAndFracture() {
    const man: any[] = JSON.parse(fs.readFileSync(path.join(root, 'models/props_ph/manifest.json'), 'utf8'));
    const byId = new Map(man.map(m => [m.id, m]));
    for (const id of ['ph:boulder_a', 'ph:boulder_b', 'ph:boulder_c', 'ph:rock_moss_a', 'ph:rock_c', 'ph:rock_e', 'rock', 'ph:pebble_a', 'ph:coast_rocks_a']) {
      const r = recOf(byId.get(id));
      ok(r && r.mode === 'rock', `${id} should be classified as mode='rock'`);
    }
    for (const id of ['ph:rock_face_a', 'ph:rock_face_b', 'ph:coast_rocks_e', 'ph:coast_rocks_c']) {
      ok(recOf(byId.get(id)) === null, `${id} should remain excluded landmass/cliff`);
    }
    ok(recOf(byId.get('ph:rocking_chair'))?.mode === 'kit', 'rocking_chair must stay kit/wood');

    // Fracture real boulder_a & rock_c meshes and verify geological tags, PS.stone surface, mass conservation, determinism
    const bRec = recOf(byId.get('ph:boulder_a'))!;
    const g = await pack(bRec.pack), ids = g.meta.materials.map((_: any, i: number) => i + 1);
    const f1 = await propFracture({ rec: bRec, ids, seed: 11, cook: false, maxTris: 4200 });
    const f2 = await propFracture({ rec: bRec, ids, seed: 11, cook: false, maxTris: 4200 });
    ok(f1.list.length >= 7, `boulder_a should have >= 7 rock chunks, got ${f1.list.length}`);
    ok(f1.list.every(p => p.surface === PS.stone), 'all boulder fragments must use PS.stone surface');
    ok(f1.dust.length > 0 && f1.dust.every(d => d.surface === PS.stone), 'boulder gravel crumbs must use PS.stone');
    ok(f1.list.some(p => p.tag === ROCK_CORE) && f1.list.some(p => p.tag === ROCK_SPALL), 'anchored boulder must separate ROCK_CORE and ROCK_SPALL chunks');
    const sumM = f1.list.reduce((a, p) => a + p.mass, 0);
    ok(Math.abs(sumM - bRec.mass) < bRec.mass * .01, `mass mismatch ${sumM} vs ${bRec.mass}`);
    deepStrictEqual(f1.list.map(p => p.com.map(v => +v.toFixed(4))), f2.list.map(p => p.com.map(v => +v.toFixed(4))));
    return `boulder_a ${f1.list.length} chunks (${f1.list.filter(p => p.tag === ROCK_CORE).length} core, ${f1.list.filter(p => p.tag === ROCK_SPALL).length} spall), ${f1.dust.length} crumbs`;
  },

  async rockImpactPhysicsAndSpalling() {
    // 1. Pure rock fragment launch physics: mass weighting, proximity, lever-arm torque, determinism
    const cen = [0, .5, 0], blow = { p: [-.8, .5, 0], dir: [1, 0, 0], E: 12000, v: 12, type: 'impact' as const };
    const vLight = [0, 0, 0], wLight = [0, 0, 0], vHeavy = [0, 0, 0], wHeavy = [0, 0, 0];
    launchRockFrag([-.6, .7, .2], cen, blow, 8, 1.8, 45, 200, .32, vLight, wLight, 11);
    launchRockFrag([-.6, .7, .2], cen, blow, 8, 1.8, 320, 200, .55, vHeavy, wHeavy, 11);
    ok(Math.hypot(...vLight) > Math.hypot(...vHeavy) * 1.3, 'light outer rock spall must accelerate faster than heavy core slab');
    // Opposite sides of hit point spin with opposite torque around Y
    const vLeft = [0, 0, 0], wLeft = [0, 0, 0], vRight = [0, 0, 0], wRight = [0, 0, 0];
    launchRockFrag([-.5, .5, .55], cen, blow, 8, 1.8, 90, 200, .38, vLeft, wLeft, 11);
    launchRockFrag([-.5, .5, -.55], cen, blow, 8, 1.8, 90, 200, .38, vRight, wRight, 11);
    ok(wLeft[1] * wRight[1] < 0, `opposite flank rock chunks must spin oppositely (wy ${wLeft[1].toFixed(2)} vs ${wRight[1].toFixed(2)})`);
    // Determinism
    const vDup = [0, 0, 0], wDup = [0, 0, 0];
    launchRockFrag([-.6, .7, .2], cen, blow, 8, 1.8, 45, 200, .32, vDup, wDup, 11);
    deepStrictEqual(vDup, vLight); deepStrictEqual(wDup, wLight);

    // 2. Progressive boulder spalling, vehicle ram momentum response, and deterministic save/load roundtrip
    const man: any[] = JSON.parse(fs.readFileSync(path.join(root, 'models/props_ph/manifest.json'), 'utf8'));
    const bDef = man.find(m => m.id === 'ph:boulder_a')!;
    const bRec = recOf(bDef)!;
    const g = await pack(bRec.pack), ids = g.meta.materials.map((_: any, i: number) => i + 1);
    const fr = await propFracture({ rec: bRec, ids, seed: 11, cook: false, maxTris: 4200 });
    const propOut: any = {
      parts: { skin: { min: [0, 0, 0], ext: [1, 1, 1], parts: [{ cls: 'opaque', verts: new Uint8Array(1), skin: new Uint8Array(1), idx: new Uint32Array(1), lod: [3, 3, 3] }], mats: [1] }, frags: fr.list },
      dust: null, fam: fr.list.map(p => p.fam), from: [], links: new Float32Array(fr.links), ground: fr.ground, panes: [], bytes: 1000, ms: 10,
    };

    const fxCalls: string[] = [], sfxCalls: string[] = [], events: string[] = [];
    const ctx: any = {
      env: { hours: 10 }, settings: { q: { debris: 120 } }, time: { frame: 1 },
      view: { pos: [0, 1.5, 4] },
      gfx: {
        addFeature() {},
        mats: { has: () => true, id: () => 1, cls: () => 'opaque', define: () => 1 },
        scene: {
          inst: { u32: new Uint32Array(128), touch() {} },
          addChunk: () => ({ slot: 0, visible: true, min: [0, 0, 0], max: [1, 1, 1], maxDist: 100 }),
          removeChunk() {}, allocBones: () => 0, freeBones() {},
          bonesCpu: new Float32Array(2048), bones: {}, geo: { upload: () => ({}), free() {} },
        },
      },
      jobs: {}, events: { emit(n: string) { events.push(n); } },
      fx: { burst(n: string) { fxCalls.push(n); }, decal(n: string) { fxCalls.push('decal:' + n); } },
      audio: { play(n: string) { sfxCalls.push(n); } },
      ents: { remove() {} },
      world: { restoreProp() {} },
    };
    (globalThis as any).device = { queue: { writeBuffer() {} } };
    const D = new Destruct(ctx);
    ctx.destruct = D;
    // Stub debris.spawn with real Batch state tracking (no GPU/Jolt needed)
    D.debris.spawn = (inp: any, o: any) => {
      const n = inp.frags.length;
      const st = new Uint8Array(n);
      const pose = new Float32Array(n * 7);
      const mass = Float32Array.from(inp.frags, (f: any) => f.mass);
      const r = Float32Array.from(inp.frags, (f: any) => f.r);
      for (let i = 0; i < n; i++) {
        if (o.poses) { for (let a = 0; a < 7; a++) pose[i * 7 + a] = o.poses[i * 7 + a]; }
        else { pose[i * 7] = o.origin[0] + inp.frags[i].com[0]; pose[i * 7 + 1] = o.origin[1] + inp.frags[i].com[1]; pose[i * 7 + 2] = o.origin[2] + inp.frags[i].com[2]; pose[i * 7 + 6] = 1; }
        st[i] = o.stand?.(i) ? 7 : 2;
      }
      const b: any = {
        n, pose, state: st, body: new Uint32Array(n), mass, r, origin: o.origin.slice(), o, tag: o.tag, dead: false,
        at(i: number, out = [0, 0, 0]) { out[0] = pose[i * 7]; out[1] = pose[i * 7 + 1]; out[2] = pose[i * 7 + 2]; return out; },
        stands(i: number) { return st[i] === 7; },
        alive(i: number) { return st[i] !== 0; },
      };
      D.debris.batches.add(b);
      return b;
    };
    D.debris.loosen = (b: any, i: number) => { b.state[i] = 1; };
    D.debris.remove = (b: any) => { b.dead = true; D.debris.batches.delete(b); };

    const kind = D.props.kindOf({ kind: 'prop', model: 'ph:boulder_a', def: bDef })!;
    kind.out = propOut;
    kind.load = Promise.resolve(propOut);
    D.props.need = async () => propOut;

    const boulder: any = { kind: 'prop', model: 'ph:boulder_a', def: bDef, pos: [0, 0, 0], yaw: 0, scale: 1, key: '0_0#7', state: 'up', body: 42, remove() { this.state = 'gone'; } };
    // Sub-threshold bullet hit must chip stone without shattering the 1.9t boulder
    const bulletReact = D.hitProp(boulder, { amount: 30, type: 'bullet', point: [-.6, .5, 0], dir: [1, 0, 0], impulse: 5, source: null });
    ok(bulletReact, 'bullet should register chip reaction on boulder');
    ok(boulder.state === 'up', 'single bullet must not shatter a 1.9t boulder');
    ok(fxCalls.includes('concrete_chips') && sfxCalls.includes('stone_hit'), 'bullet chip must emit stone chips and stone_hit audio');

    // Slow car bump must be stopped solid (Infinity); medium flank ram cleaves outer wedges while core stands
    const slowRam = D.props.ram(boulder, 1400, 2.2, [1, 0, 0], [-.7, .5, 0], null);
    ok(slowRam === Infinity, `slow car bump should bounce off solid boulder, got dp=${slowRam}`);
    D.props.flush(.25);
    const flankRam = D.props.ram(boulder, 1400, 4.8, [1, 0, 0], [-.7, .5, 0], null);
    ok(isFinite(flankRam) && flankRam > 2500, `medium flank ram should cleave boulder with heavy momentum transfer, got dp=${flankRam}`);

    // Flush the queued ram: boulder transitions to standing Wreck, struck flank cleaves off while core stays standing
    D.props.flush(.016);
    ok(boulder.state === 'gone', 'original intact boulder should swap to fractured wreck');
    ok(D.props.wrecks.size === 1, 'expected 1 active boulder wreck');
    const [wreck] = [...D.props.wrecks];
    let standing = 0, loose = 0;
    for (let i = 0; i < wreck.b.n; i++) if (wreck.b.stands(i)) standing++; else loose++;
    ok(loose >= 1 && standing >= 1, `localized flank impact should cleave outer wedges (${loose} loose) while core stands (${standing} standing)`);
    ok(events.includes('propBroken'), 'boulder fracture should emit propBroken event');

    // Deterministic save & reload roundtrip preserves exact standing core bitstring
    const saved = JSON.parse(JSON.stringify(D.save()));
    ok(saved.heaps.length === 1 && saved.heaps[0].m === 'ph:boulder_a', 'save must record fractured boulder heap');
    const stBefore = saved.heaps[0].st;
    D.load(saved);
    D.memory.update(1);
    await new Promise(r => setTimeout(r, 10));
    const saved2 = JSON.parse(JSON.stringify(D.save()));
    deepStrictEqual(saved2.heaps[0].st, stBefore, 'reload must restore exact standing/cleaved boulder chunk state');

    // Subsequent high-energy demolition blow shatters the remaining standing core
    const [wreck2] = [...D.props.wrecks];
    D.props.strike(wreck2, { p: [0, .5, 0], dir: [1, 0, 0], E: 85000, J: 15000, v: 14, type: 'impact', by: null });
    let standAfter = 0;
    for (let i = 0; i < wreck2.b.n; i++) if (wreck2.b.stands(i)) standAfter++;
    ok(standAfter < standing, `second heavy strike should cleave more of the standing core (${standAfter} < ${standing})`);
    ok(rockSpallThreshold(toughness(bRec), bRec.mass, true) < toughness(bRec), 'spall threshold must be below full boulder toughness');
    return `cleaved ${loose}/${wreck.b.n} chunks (core standing ${standing} -> ${standAfter}), flankRam dp=${flankRam.toFixed(0)} N·s, save/load exact`;
  },
};
