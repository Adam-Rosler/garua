// Luna's point-boxing session by the park railing. Animation and scoring are
// local to the activity. No combat hit boxes, civilian targets or health loss.
import { damp } from '../../core/math';
import type { Actor } from '../../core/types';
import type { Player } from '../../player/player';
import { Cancelled } from '../flow';
import { Fail, type Scr } from '../script';
import { ahead, d3, floorAt, T } from '../util';
import type { ActDef, Spot } from './index';
import { award, MEDAL, medalOf } from './common';
import { scoreboard } from './kennedyHud';
import { gloves } from './kennedyGloves';
import { Sparring, TARGET, type Command } from './sparring';

const id = 'kennedy';
const title = T('Boxeo en el Kennedy', 'Kennedy Park boxing');

function boxer(s: Scr, at: Spot, a: Actor, side: Sparring['me'], facing: number) {
  const yaw = at.yaw - facing * Math.PI / 2;
  let last = '';
  a.stop(undefined, .12);
  a.gait.speed = a.gait.turn = a.gait.strafe = a.gait.crouch = 0;
  a.lookAt = null;
  return () => {
    const pose = side.pose;
    const step = pose === 'ready' && Math.abs(side.speed) > .32;
    const clip = step ? side.speed > 0 ? 'fight_walk_f' : 'fight_walk_b' : {
      jab: 'punch_l', hook: 'hook_r', hit: 'hit_body_f', guard: 'block_idle',
      parry: 'block_hit', ready: 'fight_idle',
    }[pose];
    if (clip !== last) {
      last = clip;
      const play = { clip, fade: step || pose === 'ready' ? .13 : .045, root: 'none',
        loop: pose === 'ready' || pose === 'guard', speed: pose === 'hook' ? 1.1 : pose === 'hit' ? 1.45 : 1 };
      a.play(play);
      if (pose === 'jab' || pose === 'hook') s.sfx('punch_whoosh', a.pos, { gain: .45 });
      if (pose === 'parry') s.sfx('block_hit', a.pos, { gain: .58 });
      if (pose === 'hit') s.sfx('punch', a.pos, { gain: .55 });
    }
    const extension = pose === 'jab' ? .2 : pose === 'hook' ? .33 : 0;
    const lunge = extension ? .1 * Math.sin(Math.PI / 2 * Math.min(2, side.age / extension)) : 0;
    const p = ahead(at.pos, at.yaw, 0, side.x + facing * lunge);
    p[1] = floorAt(s.ctx, p[0], p[2], at.pos[1]);
    a.yaw = yaw;
    a.quat[0] = a.quat[2] = 0;
    a.quat[1] = Math.sin(yaw / 2);
    a.quat[3] = Math.cos(yaw / 2);
    for (let i = 0; i < 3; i++) {
      a.pos[i] = p[i];
      if (a.vel) a.vel[i] = 0;
    }
    s.ctx.ents.moved(a);
  };
}

async function run(s: Scr, at: Spot) {
  const P = s.ctx.player as Player, c = s.ctx, g = s.g, I = c.input, me = s.me;
  if (P.mode !== 'foot' || P.vehicle || P.carrying || me.ragdoll || me.seat || d3(at.pos, me.pos) > 3.5)
    throw new Fail(T('Acércate a pie y con las manos libres.', 'Come on foot with your hands free.'));
  const luna = s.npc('luna', 'luna', s.at(at.pos, at.yaw, 0, .82), at.yaw + Math.PI / 2, {
    tough: true,
  });
  luna.a.name = 'Luna';
  const fight = new Sparring();
  // Make pedestrians walk around the sparring strip and its camera.
  s.f.defer(g.hush(ahead(at.pos, at.yaw, -1.4), 14));
  // The normal player controller stows the currently selected item while
  // puppet mode is active, then brings the same item back on release.
  P.lock(id);
  s.f.defer(() => P.unlock(id));
  P.puppet?.(true);
  s.f.defer(() => P.puppet?.(false));
  luna.puppet = true;
  s.f.defer(() => {
    luna.puppet = false;
    luna.a.stop(undefined, .2);
    me.stop(undefined, .18);
    // Both guard and punches share bindings with the equipped weapon.
    I.clear?.(k => k === 'fwd' || k === 'back' || k === 'left' || k === 'right');
    I.suppressPadUntilUp?.();
  });
  gloves(s, me, true);
  gloves(s, luna.a, false);
  const left = boxer(s, at, me, fight.me, 1), right = boxer(s, at, luna.a, fight.rival, -1);
  left();
  right();
  const display = scoreboard(s, fight);
  let middle = 0, dist = 3.45, angle = -.8;
  s.f.defer(s.cine.take());
  s.cine.shot({
    from: () => ahead(at.pos, at.yaw, -dist, middle + angle, 1.18),
    look: () => ahead(at.pos, at.yaw, 0, middle, .845),
    fov: 43, subjects: [me, luna.a], hand: .25, aperture: .45,
  });
  let countdown = 2.4, auto: Command | undefined;
  display(countdown);
  await s.f.step('kennedy', s.f.poll(dt => {
    if (dt <= 0 || g.hud.busy) return;
    if (I.pressed('enter')) throw new Cancelled('left the bout');
    if (!luna.alive || luna.a.ragdoll || me.ragdoll || me !== P.ent || g.downReason)
      throw new Cancelled('bout interrupted');
    if (countdown > 0) {
      const was = Math.ceil(countdown);
      countdown = Math.max(0, countdown - dt);
      if (Math.ceil(countdown) !== was) s.sfx('ui_count', undefined, { bus: 'ui', pitch: countdown ? 1 : 1.35, gain: .55 });
    } else {
      const input = auto ?? { walk: I.axis('left', 'right'), guard: I.held('jump') || I.held('aim'),
        punch: I.pressed('use') ? 'hook' : I.pressed('melee') || I.pressed('fire') ? 'jab' : undefined };
      auto = undefined;
      fight.step(dt, input);
    }
    left();
    right();
    display(countdown);
    middle = damp(middle, (fight.me.x + fight.rival.x) / 2, 5, dt);
    dist = damp(dist, 3.13 + Math.max(0, fight.gap - 1.1) * .59, 4, dt);
    angle = damp(angle, Math.sin(s.f.t * .58) * .44, 2, dt);
    return fight.over;
  }, 'boxing'), { do: 'script', tick: () => {
    auto = { walk: fight.gap > 1 ? 1 : 0, guard: fight.threat > 0 && fight.threat < .34,
      punch: fight.threat === 0 && fight.gap < 1.04 ? fight.bestHand : undefined };
  } });
  const a = fight.me.score, b = fight.rival.score;
  const rank = fight.won ? a === TARGET && b === 0 ? 3 : a - b >= 2 ? 2 : 1 : 0;
  s.sfx('cheer_small', at.pos, { gain: .57 });
  let finish = 0;
  await s.f.poll(dt => {
    if (dt <= 0 || g.hud.busy) return;
    if (finish < .48 && finish + dt >= .48) {
      me.play({ clip: fight.won ? 'cheer' : 'clap', fade: .23 });
      luna.a.play({ clip: b > a ? 'cheer' : 'clap', fade: .23 });
    }
    finish += dt;
    return finish >= 2.13 || I.pressed('enter');
  }, 'applause');
  if (rank) {
    const first = !medalOf(g, id);
    award(g, id, rank, [0, 0, 0], title);
    if (first) g.addRep('centro', 2, id);
    g.acts.record(id, a - b);
    g.hud.toast(T(`${MEDAL[rank].es} · ${a} a ${b}`, `${MEDAL[rank].en} · ${a} to ${b}`), { title, icon: 'gym', kind: 'good' });
  } else {
    g.hud.toast(T('Vuelve cuando quieras la revancha.', 'Come back for a rematch anytime.'), { title, icon: 'gym' });
  }
}

export const kennedy: ActDef = {
  id, title, kind: 'gym', icon: 'gym', label: T('Boxear con Luna', 'Box with Luna'),
  desc: T('Duelo amistoso a cinco puntos en el Parque Kennedy. Bloquea justo a tiempo y tu contraataque vale doble.',
          'Friendly boxing in Parque Kennedy. First to five. Time your guard to score double on the counter.'),
  mark: true, r: 2.35, total: 3,
  host: { id: 'luna', at: [.85, .85], turn: Math.PI * .8, clip: 'stretch' },
  spots: g => {
    const pos = ahead(g.places.p('kennedy'), 0, 9, 14);
    pos[1] = floorAt(g.ctx, pos[0], pos[2], pos[1]);
    return [{ id, pos, yaw: 2.71 }];
  },
  done: g => medalOf(g, id),
  best: g => {
    const m = medalOf(g, id);
    if (m) return T(`${MEDAL[m].es} · Ventaja de ${g.acts.best[id]}`, `${MEDAL[m].en} · Won by ${g.acts.best[id]}`);
  },
  run,
};
