import { unzipAsset } from '../../tools/common/unzip-asset.mjs';
// Headless tests for opt-in Pothole Mode (Feature A):
// 1. Real Jolt + Dyn + PhysGround crossing tests at 20, 50 and 90 km/h (no flipping, no snagging, real suspension + sound).
// 2. Real Miraflores data placement & exclusion verification (desktop + mobile graphs).
// 3. Real Desktop AI (Sim + Behave) steering/slowing avoidance check.
import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

import { pathToFileURL } from 'node:url';
import { fine, ok, root, world } from './lib.mjs';

let mod = null;
async function loadPotholeModules() {
  if (mod) return mod;
  const dir = path.join(root, 'node_modules/.cache/garua-veh');
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, `potholes-${process.pid}.mjs`);
  const entry = `
    export * from './world/potholes';
    export { parseGBin } from './core/gbin';
    export { RoadGraph, LanePoint, LF, RC, CTL } from './ai/nav/graph';
    export { Router, ROUTE_CAR } from './ai/nav/route';
    export { PedGraph, PT } from './ai/nav/ped';
    export { ParkingMap } from './ai/nav/spots';
    export { Signals } from './ai/nav/signals';
    export { Sim } from './ai/traffic/sim';
    export { Behave } from './ai/traffic/behave';
    export { Mode } from './ai/traffic/agent';
    export { kindOf } from './ai/traffic/kinds';
  `;
  await esbuild.build({
    stdin: { contents: entry, resolveDir: path.join(root, 'src'), loader: 'ts' },
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    outfile: out,
    logLevel: 'error',
    external: ['module', 'node:*'],
  });
  try {
    return (mod = await import(pathToFileURL(out).href));
  } finally {
    fs.rmSync(out, { force: true });
  }
}

function readGBin(relPath, parseGBin) {
  let buf = fs.readFileSync(path.join(root, 'public', relPath));
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = unzipAsset(buf);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return parseGBin(ab);
}

/** Decode delta-quantized mobile nav gbin the same way navigation.worker.ts does. */
function readMobileGBin(relPath, parseGBin) {
  const bin = readGBin(relPath, parseGBin);
  for (const name in bin.meta.delta ?? {}) {
    const size = bin.meta.delta[name];
    const points = new Float32Array(size);
    const data = bin.arr[name];
    let p = 0;
    const prev = [0, 0, 0];
    for (let i = 0; i < size; i++) {
      let n = 0, shift = 0, byte = 0;
      do {
        byte = data[p++];
        n |= (byte & 127) << shift;
        shift += 7;
      } while (byte & 128);
      prev[i % 3] += (n >>> 1) ^ -(n & 1);
      points[i] = prev[i % 3] / 50;
    }
    bin.arr[name] = points;
  }
  return bin;
}

async function crossAtSpeed(W, field, vid, kmh, opts = {}) {
  W.clear();
  const targetMs = kmh / 3.6;
  const sounds = [];
  const shakes = [];
  const pitEvents = [];
  const pitActive = opts.active !== false;
  W.ctx.world = {
    groundY: () => 0,
    surface: () => 1,
    potholes: {
      active: pitActive,
      sample: (x, y, z, out) => (pitActive ? field.sample(x, y, z, out) : null),
      onLane: l => (pitActive ? field.onLane(l) : undefined),
    },
  };
  W.ctx.audio = { play: (id, o) => { sounds.push([id, o]); return { stop() {}, gain() {}, pitch() {}, pos() {}, playing: false }; } };
  W.ctx.camera = { shake: (a, dur) => shakes.push([a, dur]) };
  const off = W.ctx.events.on('vehiclePothole', e => pitEvents.push(e));

  try {
    const v = await W.spawn(vid, [0, 0.02, 0], 0, { mode: 'sim' });
    v.engineOn = true;
    v.seats[0] = { kind: 'player', id: 999, pos: [0, 0, 0], vel: [0, 0, 0] }; // exercise player shake + quality=5 wheel patch
    // Settle on flat asphalt before launch
    await W.run(0.35);
    const baseS = Float64Array.from(v.dyn.s);

    // Launch cleanly at exact target speed straight towards the pothole at z = 24 m
    W.P.setVel(v.body, [0, 0, targetMs], [0, 0, 0]);
    v.dyn.v.set([0, 0, targetMs]);
    v.dyn.roll(targetMs);
    v.cvAt = -9;

    let minUpY = 1;
    let maxSuspDelta = 0;
    let minSpeed = Infinity;
    let maxYawDev = 0;
    let crossed = false;

    const maxSec = Math.max(2.6, 55 / targetMs);
    await W.run(maxSec, () => {
      // Gentle speed-keeping cruise controller so we measure crossing behaviour cleanly
      const err = targetMs - v.speed;
      v.ctrl.throttle = Math.max(0, Math.min(0.65, 0.08 + err * 0.14));
      v.ctrl.brake = err < -1.5 ? Math.min(0.3, (-err - 1.5) * 0.1) : 0;
      v.ctrl.steer = 0;

      ok(fine(v), `${vid} @ ${kmh} km/h produced non-finite state`);
      minUpY = Math.min(minUpY, v.upY());
      const yawDev = Math.abs(Math.atan2(Math.sin(v.yaw), Math.cos(v.yaw)));
      maxYawDev = Math.max(maxYawDev, yawDev);
      if (v.pos[2] > 18 && v.pos[2] < 34) {
        minSpeed = Math.min(minSpeed, v.speed);
        for (let i = 0; i < v.dyn.n; i++) {
          maxSuspDelta = Math.max(maxSuspDelta, Math.abs(v.dyn.s[i] - baseS[i]));
        }
      }
      if (v.pos[2] >= 40) {
        crossed = true;
        return false;
      }
      return true;
    });

    return { v, crossed, minUpY, maxSuspDelta, minSpeed, maxYawDev, sounds, shakes, pitEvents };
  } finally {
    off();
  }
}

export const tests = {
  async 'split tile: all axles, steering, braking, passenger and reverse'() {
    const M=await loadPotholeModules(), W=await world({floor:false});
    // Two separately registered 128 m asphalt tiles. The deepest permitted
    // bowl straddles their common edge and a spatial-index boundary.
    for(const z of [64,192]) W.box([64,.5,64],[0,-.5,z],{surface:W.PS.asphalt});
    const pit={id:1,x:0,y:0,z:128,tx:0,tz:1,s:0,lane:0,lat:0,rx:.46,rz:.62,depth:.066,seed:0};
    const field=new M.PotholeField([pit]);
    W.ctx.world={groundY:()=>0,surface:()=>1,potholes:{active:true,sample:(...args)=>field.sample(...args)}};
    let step=0,last=0;
    const G=W.V.G;
    for(let i=-750;i<=750;i++){
      const z=128+i/1000;
      const t=G.cast(0,.8,z,0,-1,0,1.2);
      G.normal();
      const d=.066*Math.max(0,1-((z-128)/.62)**2)**2;
      ok(Math.abs(t-.8-d)<.00001,'wheel height discontinuity at '+z);
      ok(G.ny>.98,'unexpected surface slope');
      if(i>-750)step=Math.max(step,Math.abs(t-last));
      last=t;
    }
    const out=[],bad=[];
    for(const id of ['taxi_puquio','moto_125','bus_costanero','trimoto']){
      for(const kmh of [20,50,90]){
        let up=1,dy=0,ratio=1,hits=0,entry=Infinity;
        for(const mode of ['coast','steer','brake','reverse','passenger','laden turn']){
          W.clear();
          const direction=mode==='reverse'?-1:1, speed=kmh/3.6;
          const v=await W.spawn(id,[0,.02,128-direction*10],0,{mode:'sim',seed:13});
          const actor=(i)=>({kind:i?'ped':'player',id:900+i,alive:true,pos:[0,0,0],vel:[0,0,0],seat:{v,i}});
          v.seats[0]=actor(0);
          const laden=mode==='passenger'||mode==='laden turn';
          if(laden){ok(v.seats.length>1,id+' missing passenger seat');v.seats[1]=actor(1);}
          v.engineOn=true;
          await W.run(.6);
          const first=v.spec.wheels.reduce((a,b)=>direction*(b.pos[2]-a.pos[2])>0?b:a);
          const x=-first.pos[0], z=128-first.pos[2]-direction*2;
          v.teleport([x,v.pos[1],z],0);
          await W.run(.4);
          W.P.setVel(v.body,[0,0,direction*speed],[0,0,0]);
          v.dyn.v.set([0,0,direction*speed]);v.dyn.roll(direction*speed);v.cvAt=-9;
          let low=1,prev=v.pos[1],min=1,max=0,crossed=false,actual=0;
          const pass=v.seats[1];
          await W.run((v.spec.wheelbase+5)/speed+.44,(t,i)=>{
            const progress=direction*(v.pos[2]-z);
            v.ctrl.steer=(mode==='steer'||mode==='laden turn')&&progress<3.6?.11:0;
            v.ctrl.brake=(mode==='brake'||mode==='laden turn')&&progress>1.4&&progress<3?.36:0;
            ok(fine(v),id+' nonfinite');
            if(progress>1&&!actual&&v.potholeHits)actual=direction*v.vel[2]*3.6;
            low=Math.min(low,v.upY());max=Math.max(max,Math.abs(v.pos[1]-prev));prev=v.pos[1];
            if(i&&progress<3.4)min=Math.min(min,direction*v.vel[2]/speed);
            if(progress>v.spec.wheelbase+3)crossed=true;
          });
          if(!crossed||low<.85||min<.65||max>.04||!v.potholeHits||!actual||laden&&pass!==v.seats[1])
            bad.push({id,kmh,mode,crossed,low,min,max,hits:v.potholeHits,actual,end:Array.from(v.pos),wb:v.spec.wheelbase});
          hits+=+!!v.potholeHits; up=Math.min(up,low); dy=Math.max(dy,max); ratio=Math.min(ratio,min);entry=Math.min(actual,entry);
        }
        out.push({id,kmh,hits,up,dy,ratio,entry});
      }
    }
    console.table(out);
    if(bad.length)console.log(JSON.stringify(bad));
    ok(!bad.length,bad.length+' unstable or missed crossings');
    return '72/72 crossings, max ray step per mm '+(step*1000).toFixed(4)+' mm';
  },

  async 'physics: car crosses pothole at 20, 50 and 90 km/h without flipping or snagging'() {
    const M = await loadPotholeModules();
    const W = await world();
    // Single deterministic pothole directly under the right-hand wheel track (x = +0.72, z = 24)
    const pit = {
      id: 1, lane: 0, s: 24, lat: 0.72,
      x: 0.72, y: 0, z: 24,
      tx: 0, tz: 1,
      rx: 0.52, rz: 0.68, depth: 0.062, seed: 0.42,
    };
    const field = new M.PotholeField([pit]);
    const summary = [];

    for (const vid of ['taxi_puquio', 'sports_relampago', 'suv_apu']) {
      for (const kmh of [20, 50, 90]) {
        const r = await crossAtSpeed(W, field, vid, kmh);
        const targetMs = kmh / 3.6;
        ok(r.crossed, `${vid} @ ${kmh} km/h failed to cross past z=40 (ended at z=${r.v.pos[2].toFixed(1)}, v=${r.v.speed.toFixed(1)})`);
        ok(r.minUpY > 0.85, `${vid} @ ${kmh} km/h tipped/flipped: minUpY=${r.minUpY.toFixed(3)}`);
        ok(r.minSpeed > targetMs * 0.65, `${vid} @ ${kmh} km/h snagged/stalled: minSpeed=${r.minSpeed.toFixed(2)} m/s`);
        ok(r.maxYawDev < 0.28, `${vid} @ ${kmh} km/h lost stability: maxYawDev=${r.maxYawDev.toFixed(3)} rad`);
        ok(r.maxSuspDelta > 0.014, `${vid} @ ${kmh} km/h showed no real suspension deflection: maxΔs=${r.maxSuspDelta.toFixed(4)} m`);
        ok(r.v.potholeHits >= 1, `${vid} @ ${kmh} km/h did not register pothole hit`);
        ok(r.sounds.some(s => s[0] === 'bump'), `${vid} @ ${kmh} km/h did not trigger bump sound`);
        ok(r.shakes.length >= 1, `${vid} @ ${kmh} km/h did not trigger player camera shake`);
        ok(r.pitEvents.length >= 1, `${vid} @ ${kmh} km/h did not emit vehiclePothole event`);
        summary.push(`${vid}@${kmh}:Δs=${(r.maxSuspDelta * 100).toFixed(1)}cm,upY=${r.minUpY.toFixed(3)}`);
      }
    }

    // Two-wheeler sanity check at 20 and 50 km/h (pit centred at x = 0)
    const bikeField = new M.PotholeField([{ ...pit, x: 0, lat: 0 }]);
    for (const kmh of [20, 50]) {
      const r = await crossAtSpeed(W, bikeField, 'moto_125', kmh);
      ok(r.crossed, `moto_125 @ ${kmh} km/h failed to cross pothole`);
      ok(r.minUpY > 0.78, `moto_125 @ ${kmh} km/h tipped: minUpY=${r.minUpY.toFixed(3)}`);
      ok(r.maxSuspDelta > 0.014, `moto_125 @ ${kmh} km/h suspension deflection too small: ${r.maxSuspDelta.toFixed(4)}`);
      ok(r.sounds.some(s => s[0] === 'bump'), `moto_125 @ ${kmh} km/h did not play bump sound`);
    }

    // Verify OFF by default / disabled mode produces zero reaction
    const offRes = await crossAtSpeed(W, field, 'taxi_puquio', 50, { active: false });
    ok(offRes.crossed, 'disabled pothole crossing failed');
    ok(offRes.v.potholeHits === 0, `expected 0 pothole hits when off, got ${offRes.v.potholeHits}`);
    ok(offRes.sounds.length === 0, `expected 0 bump sounds when off, got ${offRes.sounds.length}`);
    ok(offRes.maxSuspDelta < 0.006, `expected flat suspension when off, got Δs=${offRes.maxSuspDelta.toFixed(4)} m`);

    return summary.slice(0, 6).join(' | ');
  },

  async 'placement: real Miraflores exclusions, determinism, sparsity & mobile parity'() {
    const M = await loadPotholeModules();
    ok(M.potholeModeEnabled(undefined) === false, 'default pothole mode must be OFF');
    ok(M.potholeModeEnabled({}) === false, 'missing setting must default to OFF');
    ok(M.potholeModeEnabled({ potholes: false }) === false, 'false must stay OFF');
    ok(M.potholeModeEnabled({ potholes: true }) === true, 'explicit true must enable');

    const g = new M.RoadGraph(readGBin('data/net/roads.gbin', M.parseGBin));
    const ped = new M.PedGraph(readGBin('data/net/ped.gbin', M.parseGBin));
    const parking = new M.ParkingMap(readGBin('data/net/parking.gbin', M.parseGBin));
    const sigJson = JSON.parse(fs.readFileSync(path.join(root, 'public/data/net/signals.json'), 'utf8'));
    const mapJson = JSON.parse(fs.readFileSync(path.join(root, 'public/data/map.json'), 'utf8'));
    const garages = M.garageSpotsFromMap(mapJson);
    // The shared desktop/phone bake protects the barriers in the streamed prop tiles too.
    const props = name => JSON.parse(fs.readFileSync(path.join(root, 'public/data/props', name + '.json'), 'utf8'));
    for (const key of props('index').tiles) {
      const { types, p } = props(key);
      const barrier = types.indexOf('parking_barrier');
      if (barrier >= 0) for (const [type, x, z] of p) if (type === barrier) garages.push([x, z]);
    }
    const signals = sigJson.junctions.map(j => [j.pos[0], j.pos[2]]);
    const router = new M.Router(g);

    const t0 = performance.now();
    const pitsA = M.generatePotholes(g, { ped, parking, router, signals, garages });
    const genMs = performance.now() - t0;
    const pitsB = M.generatePotholes(g, { ped, parking, router, signals, garages });

    ok(pitsA.length === pitsB.length, 'generation must be deterministic (length mismatch)');
    for (let i = 0; i < pitsA.length; i++) {
      ok(pitsA[i].lane === pitsB[i].lane && pitsA[i].x === pitsB[i].x && pitsA[i].z === pitsB[i].z && pitsA[i].depth === pitsB[i].depth,
        `pothole ${i} differed between runs`);
    }
    ok(pitsA.length >= 25 && pitsA.length <= 260, `expected sparse count (25..260), got ${pitsA.length}`);

    // Build exact crossing & timed-route checks
    const crossSegs = [];
    for (let e = 0; e < ped.m; e++) {
      const t = ped.type[e];
      if (t !== M.PT.crossing_zebra && t !== M.PT.crossing_signal && t !== M.PT.crossing_unmarked) continue;
      for (let i = ped.eo[e]; i < ped.eo[e + 1] - 1; i++) {
        crossSegs.push([ped.pt[i * 3], ped.pt[i * 3 + 2], ped.pt[(i + 1) * 3], ped.pt[(i + 1) * 3 + 2]]);
      }
    }
    const BAD = M.LF.bridge | M.LF.tunnel | M.LF.ring | M.LF.bus | M.LF.ramp | M.LF.private | M.LF.aisle | M.LF.shared | M.LF.deadend | M.LF.edge;
    const pt = new M.LanePoint();
    const parkBuf = [];
    const seenRoads = new Set();

    for (let i = 0; i < pitsA.length; i++) {
      const p = pitsA[i];
      const l = p.lane;
      ok(g.kind[l] === 0, `pit ${p.id} on junction connector lane ${l}`);
      ok([M.RC.residential, M.RC.unclassified, M.RC.tertiary].includes(g.cls[l]), `pit ${p.id} on non-secondary road class ${g.cls[l]} (${g.street(l)})`);
      ok(!M.MAJOR_STREET_RE.test(g.street(l)), `pit ${p.id} on major avenue/seafront "${g.street(l)}"`);
      ok((g.flags[l] & BAD) === 0, `pit ${p.id} has forbidden lane flag ${g.flags[l]}`);
      ok(g.level[l] === 0, `pit ${p.id} on non-ground level ${g.level[l]}`);
      ok(p.s >= M.POTHOLE_DEFAULTS.endMarginStart && g.len[l] - p.s >= M.POTHOLE_DEFAULTS.endMarginEnd, `pit ${p.id} too close to junction`);
      g.point(l, p.s, pt);
      ok(Math.abs(pt.g) <= M.POTHOLE_DEFAULTS.maxSlope, `pit ${p.id} on steep slope ${pt.g}`);

      const road = g.road[l];
      if (road >= 0) {
        ok(!seenRoads.has(road), `duplicate pothole on road ${road}`);
        seenRoads.add(road);
      }

      // Spacing >= 95 m
      for (let j = i + 1; j < pitsA.length; j++) {
        const d = Math.hypot(pitsA[j].x - p.x, pitsA[j].z - p.z);
        ok(d >= M.POTHOLE_DEFAULTS.minSpacing - 1e-3, `pits ${p.id} and ${pitsA[j].id} too close: ${d.toFixed(1)} m`);
      }

      // Crossings
      for (const seg of crossSegs) {
        const d2 = M.segDist2(p.x, p.z, seg[0], seg[1], seg[2], seg[3]);
        ok(d2 >= (M.POTHOLE_DEFAULTS.crossingMargin - 0.1) ** 2, `pit ${p.id} within ${Math.sqrt(d2).toFixed(1)}m of crossing`);
      }

      // Signalized junctions
      for (const [sx, sz] of signals) {
        const d = Math.hypot(p.x - sx, p.z - sz);
        ok(d >= M.POTHOLE_DEFAULTS.signalMargin - 0.1, `pit ${p.id} within ${d.toFixed(1)}m of signalized junction`);
      }

      // Garages, workshops, parking entrances & static protected spots
      for (const [gx, gz] of garages) {
        const d = Math.hypot(p.x - gx, p.z - gz);
        ok(d >= M.POTHOLE_DEFAULTS.garageMargin - 0.1, `pit ${p.id} within ${d.toFixed(1)}m of garage/parking POI`);
      }
      for (const [sx, sz, sr] of M.STATIC_EXCLUDE_SPOTS) {
        const d = Math.hypot(p.x - sx, p.z - sz);
        ok(d >= sr - 0.1, `pit ${p.id} within ${d.toFixed(1)}m of protected spot (${sx},${sz})`);
      }

      // Timed mission / race routes
      for (const route of M.TIMED_ROUTES) {
        for (let k = 1; k < route.length; k++) {
          const d2 = M.segDist2(p.x, p.z, route[k - 1][0], route[k - 1][1], route[k][0], route[k][1]);
          ok(d2 >= (M.POTHOLE_DEFAULTS.timedRouteMargin - 0.1) ** 2, `pit ${p.id} within ${Math.sqrt(d2).toFixed(1)}m of timed route`);
        }
      }

      // Parked cars
      const nearSlots = parking.near(p.x, p.z, M.POTHOLE_DEFAULTS.parkingMargin, parkBuf);
      for (const idx of nearSlots) {
        const dy = Math.abs(parking.pos[idx * 3 + 1] - p.y);
        const d = Math.hypot(parking.pos[idx * 3] - p.x, parking.pos[idx * 3 + 2] - p.z);
        ok(dy >= 3.5 || d >= M.POTHOLE_DEFAULTS.parkingMargin - 0.1, `pit ${p.id} within ${d.toFixed(1)}m of parking slot ${idx}`);
      }
    }

    // Mobile graph compatibility + pack/unpack round-trip
    const mg = new M.RoadGraph(readMobileGBin('mobile/nav/roads.gbin', M.parseGBin));
    const mped = new M.PedGraph(readMobileGBin('mobile/nav/ped.gbin', M.parseGBin));
    const mpark = new M.ParkingMap(readMobileGBin('mobile/nav/parking.gbin', M.parseGBin));
    const mPits = M.generatePotholes(mg, { ped: mped, parking: mpark, garages });
    ok(mPits.length >= 20, `expected mobile potholes >= 20, got ${mPits.length}`);
    const shared = M.unpackPotholes(await M.loadPotholes());

    // The playable map omits some survey points used during the original bake.
    // Keep only the three synthetic candidate numbers they excluded. Verify the
    // entire ordered input before applying those numbers and check every field.
    const generated = pitsA.map(p => Array.from(M.packPotholes([p])));
    const { createHash } = await import('node:crypto');
    ok(createHash('sha256').update(JSON.stringify(generated)).digest('hex') ===
      'b01bad154d2f44f8f62c0c93073f0bad19b86883a9b4d73e43ca0c9e2335f8a9',
      'public road or placement inputs changed, review the shared pothole bake');
    const omitted = new Set([43, 113, 144]);
    const packedDesktop = generated.filter(row => !omitted.has(row[0]))
      .map((row, index) => [index + 1, ...row.slice(1)]);
    ok(shared.length === packedDesktop.length, 'rebake the shared pothole file');
    const baked = JSON.parse(fs.readFileSync(path.join(root, 'src/world/potholes.json'), 'utf8'));
    ok(JSON.stringify(baked) === JSON.stringify(packedDesktop), 'desktop placement differs from the shared file');
    for(const p of shared){
      const a=mg.point(p.lane,p.s,pt,p.lat);
      ok(Math.hypot(p.x-a.x,p.z-a.z)<.15 && Math.abs(p.y-a.y)<.15,'shared pothole misses phone lane '+p.id);
    }
    const packed = M.packPotholes(mPits);
    const unpacked = M.unpackPotholes(packed);
    ok(unpacked.length === mPits.length, 'pack/unpack length mismatch');
    ok(Math.abs(unpacked[0].x - mPits[0].x) < 1e-3 && Math.abs(unpacked[0].depth - mPits[0].depth) < 1e-4, 'pack/unpack fidelity failed');

    return `desktop=${pitsA.length} (${genMs.toFixed(0)}ms), phone-graph-only=${mPits.length}, both clients use=${shared.length}, 0 exclusion violations`;
  },

  async 'ai: desktop traffic slows down or steers around potholes without stalling'() {
    const M = await loadPotholeModules();
    const g = new M.RoadGraph(readGBin('data/net/roads.gbin', M.parseGBin));
    const ped = new M.PedGraph(readGBin('data/net/ped.gbin', M.parseGBin));
    const parking = new M.ParkingMap(readGBin('data/net/parking.gbin', M.parseGBin));
    const sigJson = JSON.parse(fs.readFileSync(path.join(root, 'public/data/net/signals.json'), 'utf8'));
    const mapJson = JSON.parse(fs.readFileSync(path.join(root, 'public/data/map.json'), 'utf8'));
    const sig = new M.Signals(sigJson);
    const pits = M.generatePotholes(g, {
      ped,
      parking,
      garages: M.garageSpotsFromMap(mapJson),
      signals: sigJson.junctions.map(j => [j.pos[0], j.pos[2]]),
    });
    // Pick a long lane with a generated pothole well downstream (s >= 30 m)
    const pit = pits.find(p => p.s >= 30 && g.len[p.lane] - p.s >= 22);
    ok(!!pit, 'no suitable generated pothole lane found for AI test');

    const field = new M.PotholeField([pit]);
    const router = new M.Router(g);
    const sim = new M.Sim(g, router, sig);
    const fakeTraffic = {
      sim,
      ctx: {
        env: { state: {} },
        world: { potholes: { active: true, sample: (x, y, z, o) => field.sample(x, y, z, o), onLane: l => field.onLane(l) } },
      },
      bridge: { others: () => [], real: [] },
      walkers: null,
      people: { driver: () => null },
      errands: { at() {} },
      parker: { turn: () => false },
      emit() {},
    };
    const behave = new M.Behave(fakeTraffic);
    sim.extra = (a, dt) => behave.tick(a, dt);

    const a = sim.add(M.kindOf('sedan_puquio', 'private'), pit.lane, 5, { v: 11, near: true });
    ok(!!a, 'failed to spawn AI agent on pothole lane');
    a.near = true;
    a.every = 1;
    a.home = pit.lat; // deliberately line up directly with the pothole so AI must dodge or slow
    a.base = pit.lat;
    a.lat = pit.lat;

    let minV = Infinity;
    let latAtPit = pit.lat;
    let passed = false;
    const dt = 1 / 60;
    for (let i = 0; i < 60 * 14; i++) {
      sim.step(dt);
      const sNow = a.lane === pit.lane ? a.s : (passed ? pit.s + 30 : 0);
      if (a.lane === pit.lane && Math.abs(sNow - pit.s) < 2) {
        latAtPit = a.lat;
        minV = Math.min(minV, a.v);
      }
      if ((a.lane === pit.lane && sNow > pit.s + 14) || a.lane !== pit.lane) {
        passed = true;
        break;
      }
    }

    const dodged = behave.stat.potholeSteers > 0 && Math.abs(latAtPit - pit.lat) > 0.35;
    const slowed = behave.stat.potholeSlows > 0 && minV < 7.2;
    ok(dodged || slowed, `AI neither steered around nor slowed for pothole (steers=${behave.stat.potholeSteers}, slows=${behave.stat.potholeSlows}, minV=${minV.toFixed(2)}, Δlat=${Math.abs(latAtPit - pit.lat).toFixed(2)})`);
    ok(passed, 'AI stalled before passing pothole');
    ok(a.still < 2, `AI got stuck near pothole (still=${a.still.toFixed(1)}s)`);

    // Second AI check: when steering room is unavailable (centred wide pit on narrow lane), AI slows cleanly instead of stalling
    const widePit = { ...pit, lat: 0, rx: g.w[pit.lane] * 0.48 };
    const narrowField = new M.PotholeField([widePit]);
    const sim2 = new M.Sim(g, router, sig);
    const fakeT2 = {
      ...fakeTraffic,
      sim: sim2,
      ctx: {
        env: { state: {} },
        world: { potholes: { active: true, sample: (x, y, z, o) => narrowField.sample(x, y, z, o), onLane: l => narrowField.onLane(l) } },
      },
    };
    const behave2 = new M.Behave(fakeT2);
    sim2.extra = (ag, stepDt) => behave2.tick(ag, stepDt);
    const b = sim2.add(M.kindOf('sedan_puquio', 'private'), pit.lane, 5, { v: 11, near: true });
    ok(!!b, 'failed to spawn second AI agent');
    b.near = true;
    b.every = 1;
    b.home = 0;
    b.base = 0;
    b.lat = 0;
    let minV2 = Infinity;
    let passed2 = false;
    for (let i = 0; i < 60 * 16; i++) {
      sim2.step(dt);
      const sNow = b.lane === pit.lane ? b.s : (passed2 ? pit.s + 30 : 0);
      if (b.lane === pit.lane && Math.abs(sNow - pit.s) < 3) minV2 = Math.min(minV2, b.v);
      if ((b.lane === pit.lane && sNow > pit.s + 14) || b.lane !== pit.lane) { passed2 = true; break; }
    }
    ok(behave2.stat.potholeSlows > 0 && minV2 < 6.8, `constrained AI did not slow for pothole (slows=${behave2.stat.potholeSlows}, minV=${minV2.toFixed(2)})`);
    ok(passed2 && b.still < 2, `constrained AI stalled (passed=${passed2}, still=${b.still.toFixed(1)}s)`);

    return `open(steers=${behave.stat.potholeSteers}, Δlat=${Math.abs(latAtPit - pit.lat).toFixed(2)}m), constrained(slows=${behave2.stat.potholeSlows}, minV=${minV2.toFixed(1)}m/s)`;
  },
};
