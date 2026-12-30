// Focused regression & gameplay tests for Chapter 9 (Luz de guardia) lighthouse photography,
// cliff-occlusion clearance, viewfinder guidance, recenter/rescue, adaptive assist and story progression.
import assert from 'node:assert/strict';
import { mock } from './mock';
import { frame } from '../../src/game/lens';
import {
  AdaptiveAssist,
  buildFramingGuidance,
  classifyMiss,
  computeDirectionCue,
  idealFovForTarget,
  pickFocusTarget,
  targetPos,
} from '../../src/game/lensGuide';
import { YARD } from '../../src/game/story/m09';
import { CATALOG } from '../../src/vehicles/catalog';
import { T, ahead, d2, yawTo } from '../../src/game/util';

// @ts-ignore
import * as geo from '../../tools/game/geo.mjs';

const M = await mock({ quiet: true });
const { g, ctx } = M;
g.begin();

// 1. Real baked terrain LOS regression test: every Chapter 9 target must clear the cliff lip from faro_top.
{
  const faroTop = g.places.at('faro_top');
  const lm = g.places.local('faro_marina', [0, 0, 0]);
  assert.ok(lm, 'faro_marina landmark anchor exists');
  const center = [lm.p[0], faroTop.p[1], lm.p[2]];
  const radius = Math.max(1.6, d2(lm.p, faroTop.p));
  const mid = [(YARD.truckA.x + YARD.pumps.x) * .5, geo.y(YARD.pumps.x, YARD.pumps.z), (YARD.truckA.z + YARD.pumps.z) * .5];
  const y = yawTo(center, mid);
  const me = ahead(center, y, radius + .05);
  const eye = [me[0], faroTop.p[1] + 1.62, me[2]];

  const plateBase = ahead([YARD.truckA.x, geo.y(YARD.truckA.x, YARD.truckA.z), YARD.truckA.z], YARD.truckA.yaw, -3.7);
  const checkPts: [string, number[]][] = [
    ['plate', [plateBase[0], plateBase[1] + 1.05, plateBase[2]]],
    ['manA', [YARD.manA.x, geo.y(YARD.manA.x, YARD.manA.z) + 1.1, YARD.manA.z]],
    ['manB', [YARD.manB.x, geo.y(YARD.manB.x, YARD.manB.z) + 1.1, YARD.manB.z]],
    ['pumps', [YARD.pumps.x, geo.y(YARD.pumps.x, YARD.pumps.z) + .6, YARD.pumps.z]],
  ];

  for (const [name, tgt] of checkPts) {
    let minClear = Infinity;
    for (let i = 2; i < 294; i++) {
      const t = i / 300;
      const x = eye[0] + (tgt[0] - eye[0]) * t;
      const ry = eye[1] + (tgt[1] - eye[1]) * t;
      const z = eye[2] + (tgt[2] - eye[2]) * t;
      const cl = ry - geo.y(x, z);
      if (cl < minClear) minClear = cl;
    }
    assert.ok(minClear > 1.5, `${name} must clear cliff terrain by >1.5 m (got ${minClear.toFixed(2)} m)`);
  }
  console.log('ok  terrain LOS clearance (>1.5 m for plate, manA, manB, pumps)');

  // The trucks hide what stands behind them as seen from the gallery. The test bot takes the photos without looking, so only this notices.
  const [wide, high, long] = CATALOG.truck_carguero.dims, trucks = [YARD.truckA, YARD.truckB].map(t => ({ p: [t.x, geo.y(t.x, t.z), t.z], yaw: t.yaw }));
  const behind = (to: number[]) => trucks.some(t => {
    const local = (q: number[]) => { const x = q[0] - t.p[0], z = q[2] - t.p[2], s = Math.sin(t.yaw), c = Math.cos(t.yaw); return [x * c - z * s, q[1] - t.p[1], x * s + z * c]; };
    const a = local(eye), b = local(to), lo = [-wide / 2, .2, -long / 2], hi = [wide / 2, high, long / 2]; let t0 = 0, t1 = 1;
    for (let i = 0; i < 3; i++) { const d = b[i] - a[i]; if (Math.abs(d) < 1e-9) { if (a[i] < lo[i] || a[i] > hi[i]) return false; continue; } const u = (lo[i] - a[i]) / d, v = (hi[i] - a[i]) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
    return t0 < t1 && t1 < .9999; // the plate lies on the truck itself
  });
  const foot = [YARD.pumps.x, geo.y(YARD.pumps.x, YARD.pumps.z), YARD.pumps.z];
  const pumps = [0, 1, 2, 3, 4, 5].map((i): [string, number[]] => { const q = ahead(foot, YARD.pumps.yaw, (i % 2) * 1.5, (Math.floor(i / 2) - 1) * 2); return ['pump ' + (i + 1), [q[0], q[1] + .6, q[2]]]; });
  for (const [name, tgt] of [...checkPts, ...pumps]) assert.ok(!behind(tgt), `${name} is hidden behind a truck`);
  console.log('ok  no photo target behind a truck');
}

// 2. Unit tests for framing guidance, direction cue, miss classification and adaptive assist.
{
  const fov = idealFovForTarget(273, 1.05, .045, 2.4, 24, 1.55);
  assert.ok(fov >= 2.4 && fov <= 6.5, `expected telephoto FOV for plate, got ${fov}`);

  const t = { id: 'p', pos: [10, 0, 20] as [number, number, number], size: 1, name: T('La placa', 'The plate'), min: .05 };
  const cueRight = computeDirectionCue(t, [0, 0, 0], [0, 0, 1], .2, 1.6);
  assert.equal(cueRight.onScreen, false, 'target far to the side should be off-screen');
  const cueBehind = computeDirectionCue({ ...t, pos: [2, 0, -20] }, [0, 0, 0], [0, 0, 1], .5, 1.6);
  assert.equal(cueBehind.onScreen, false, 'target behind camera should be off-screen');

  const darkTiming = { ready: false, progress: .4, left: 4.1, soon: false, label: T('Espera el haz', 'Wait for the beam') };
  const litTiming = { ready: true, progress: .8, left: 2.5, soon: false, label: T('¡Luz! Dispara', 'Light! Shoot') };
  const framedZoom = frame(g, { id: 'p', pos: [0, 0, 270], size: 1.05, name: T('La placa', 'The plate'), min: .045 }, [0, 0, 0], [0, 0, 1], 10.5 / 57.2958, 1.6);
  assert.equal(framedZoom.ok, false);
  assert.equal(classifyMiss([framedZoom], darkTiming).reason, 'dark');
  assert.equal(classifyMiss([framedZoom], litTiming).reason, 'zoom');
  const zoomGuide = buildFramingGuidance(framedZoom, litTiming, 0, true);
  assert.ok(zoomGuide?.text.es.includes('zoom') && zoomGuide?.text.en.includes('Zoom'), 'bilingual zoom guidance');

  const framedOk = frame(g, { id: 'p', pos: [0, 0, 270], size: 1.05, name: T('La placa', 'The plate'), min: .045 }, [0, 0, 0], [0, 0, 1], 3.5 / 57.2958, 1.6);
  assert.equal(framedOk.ok, true);
  const waitGuide = buildFramingGuidance(framedOk, darkTiming, 0, true);
  assert.equal(waitGuide?.tone, 'wait');
  const readyGuide = buildFramingGuidance(framedOk, litTiming, 0, true);
  assert.equal(readyGuide?.tone, 'ready');
  assert.ok(pickFocusTarget([framedZoom, framedOk]) === framedOk);

  const assist = new AdaptiveAssist();
  assert.equal(assist.tier, 0);
  assert.equal(assist.magnet(), 0);
  assist.recordMiss();
  assist.recordMiss();
  assert.equal(assist.tier, 1);
  assert.ok(assist.tolerances().minScale < 1 && assist.magnet() > 0);
  assist.observeBeam(true);
  assist.observeBeam(false);
  assist.observeBeam(true);
  assist.observeBeam(false);
  assert.equal(assist.tier, 2);
  assert.ok(assist.tolerances().beamGrace > .9 && assist.magnet() >= 2.5);
  assist.recordCapture();
  assert.ok(assist.tier >= 1, 'retains earned comfort after reaching Tier 2');
  console.log('ok  lensGuide helpers & AdaptiveAssist progression');
}

// 3. End-to-end Chapter 9 checkpoint `haz`: dark rejection, zoom rejection, assist escalation, R recenter,
//    sequential 3-photo capture, lens closure, flag update and progression into stage `bajar`.
{
  ctx.env.setTime(23);
  g.story.state.m08 = 'passed';
  g.story.refresh();
  const runPromise = g.story.start('m09', 'haz');

  // Wait until lens opens in stage `haz`
  for (let i = 0; i < 120 && !g.lens.on; i++) await M.tick(1, 1 / 30);
  assert.equal(g.lens.on, true, 'lens must open in stage haz');
  assert.equal(g.story.active?.stage, 2, 'started at haz checkpoint');
  assert.ok(g.lens.fov <= 12 && g.lens.fov >= 8, `initial telephoto fov should frame yard cleanly, got ${g.lens.fov}`);

  const guide = (g.lens as any).o.guide;
  assert.ok(guide?.checklist && guide?.timing && guide?.onRecenter, 'm09 lens must wire checklist, timing and recenter');
  assert.equal(guide.checklist().length, 3);
  assert.equal(guide.checklist().filter((x: any) => x.done).length, 0);

  // Advance a few frames while beam is still dark (startPhase = 7.8 -> dark for ~1.95s)
  await M.tick(10, 1 / 30);
  assert.equal(guide.timing().ready, false, 'beam starts dark briefly so player sees it arrive');
  g.lens.shoot();
  await M.tick(2, 1 / 30);
  assert.equal(guide.checklist().filter((x: any) => x.done).length, 0, 'shooting in darkness must not capture targets');

  // Wait until beam is lit
  for (let i = 0; i < 200 && !guide.timing().ready; i++) await M.tick(1, 1 / 30);
  assert.equal(guide.timing().ready, true, 'beam must become ready');

  // Shoot while still zoomed out (fov = 10.5) -> must reject and escalate assist to Tier 1 (2nd miss)
  await M.tick(20, 1 / 30); // wait past shutter cooldown
  g.lens.shoot();
  await M.tick(2, 1 / 30);
  assert.equal(guide.checklist().filter((x: any) => x.done).length, 0, 'shooting too wide must not capture');
  assert.ok(guide.assistTier() >= 1, `expected adaptive assist Tier >= 1 after 2 misses, got ${guide.assistTier()}`);

  // Press R (reload) to trigger rescue/recenter and verify smooth ease frames the target!
  let pressedOnce = true;
  const origPressed = ctx.input.pressed;
  ctx.input.pressed = (a: string) => {
    if (a === 'reload' && pressedOnce) { pressedOnce = false; return true; }
    return origPressed(a);
  };
  await M.tick(1, 1 / 30);
  ctx.input.pressed = origPressed;
  // Let easeTo finish
  await M.tick(20, 1 / 30);
  const afterRecenter = g.lens.survey();
  assert.ok(afterRecenter.some(f => f.ok), 'R recenter must frame a remaining target cleanly');

  // Capture all 3 targets sequentially (one per deliberate click while beam is lit)
  for (let expected = 1; expected <= 3; expected++) {
    for (let i = 0; i < 400 && !guide.timing().ready; i++) await M.tick(1, 1 / 30);
    const rem = g.lens.survey();
    assert.equal(rem.length, 4 - expected, `expected ${4 - expected} remaining before shot ${expected}`);
    const tgt = rem[0].t;
    g.lens.aimAt(targetPos(tgt));
    g.lens.fov = 3.4;
    await M.tick(16, 1 / 30); // clear shutter cooldown & update cine view
    if (!guide.timing().ready) {
      for (let i = 0; i < 400 && !guide.timing().ready; i++) await M.tick(1, 1 / 30);
    }
    g.lens.shoot();
    await M.tick(4, 1 / 30);
    assert.equal(guide.checklist().filter((x: any) => x.done).length, expected, `checklist should show ${expected}/3 done`);
  }

  // Verify lens closes, pumps flag sets, and story advances into stage `bajar` (index 3)
  for (let i = 0; i < 200 && (g.lens.on || g.story.active?.stage === 2); i++) await M.tick(1, 1 / 30);
  assert.equal(g.lens.on, false, 'lens must close once all 3 photos are captured');
  assert.equal(g.flags.pumps, true, 'pumps story flag must be set');
  assert.equal(g.story.active?.stage, 3, 'story must advance from haz (2) to bajar (3)');
  assert.equal(g.story.active?.def.stages[3].id, 'bajar');

  g.story.abandon();
  await M.tick(20, 1 / 30);
  await runPromise.catch(() => {});
  console.log('ok  m09 haz checkpoint, misses, assist, R recenter, 3-shot sequence & progression to bajar');
}

// 4. Full mission play-through via bot (guardian > arriba > haz > bajar)
{
  ctx.env.setTime(23);
  const res = await M.play('m09', {});
  assert.equal(res.ok, true, `full m09 must pass: ${JSON.stringify(res.errors)}`);
  assert.deepEqual(res.stages, ['guardian', 'arriba', 'haz', 'bajar']);
  assert.equal(g.flags.pumps, true);
  assert.equal(g.flags.riddle, true);
  assert.deepEqual(res.errors, []);
  assert.deepEqual(res.gameErrors, []);
  console.log('ok  full m09 story progression (guardian > arriba > haz > bajar)');
}

console.log('all m09 camera checks passed');
