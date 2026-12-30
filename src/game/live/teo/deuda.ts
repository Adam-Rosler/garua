import type { Player } from '../../../player/player';
import type { Spot } from '../../acts';
import type { Scr } from '../../script';
import { T, ahead, yawTo } from '../../util';
import { bag, packet } from './bag';
import { actor, callback, decide, dialogue, onFoot, type Result } from './kit';
import { evidence } from './paper';
import { unpick } from './seam';

export async function deuda(s: Scr, at: Spot): Promise<Result> {
  const p = at.pos, y = -.82;
  const lia = actor(s, 'teo_lia', s.at(p, y, 1.72, .6), p);
  const bolo = actor(s, 'teo_bolo', s.at(p, y, 1.67, -1.05), p);
  const beach = s.p('evidence');
  const seam = s.at(beach, y, .6, .5);
  const snip = bag(s, seam, y + Math.PI, 'red');
  s.wing(s.at(beach, y, 6), y + Math.PI * .5);
  s.item('helmet', s.at(seam, y, .3, -.71), y, 0, .3);
  await s.scene('teo_deuda_compradores', async q => {
    q.faceMe(lia.pos);
    q.shot({ from: q.off(p, y, -1.4, 5.25, .64), to: q.off(p, y, -.6, 3.5, 1.35),
      look: q.off(p, y, .84, 0, 1.05), subjects: [q.me, lia.a, bolo.a], dur: 3.8, hand: .2, fov: 39 });
    await q.wait(1.85);
    await callback(q, [lia], 'teo_deuda');
    await dialogue(q, [lia, bolo], 'twice');
  });
  const here = s.at(seam, y, -1.03);
  const stand = [s.at(seam, y, 1.2, .65), s.at(seam, y, .9, -.98)];
  const people = [lia, bolo];
  people.forEach((v, i) => { v.gaze(null); void v.goTo(stand[i], { speed: 2, yaw: yawTo(stand[i], here) }); });
  await s.use(seam, T('Revisar la funda', 'Check the wing bag'), { hold: .38, r: 2.15,
    priority: 4, enabled: () => onFoot(s), goal: T('Busca la funda roja junto a la vela', 'Find the red bag by the wing') });
  s.goal(null);
  await s.scene('teo_deuda_funda', async q => {
    q.shot({ from: ahead(seam, y, -.65, .52, .4), look: ahead(seam, y, 0, 0, .29), fov: 34, hand: .19, aperture: .8 });
    await q.walkMe(here, y, 3);
    await q.wait(.4);
    await dialogue(q, people, 'open');
  }, { end: () => {
    for (let i = 0; i < people.length; i++) {
      people[i].stop();
      people[i].put(stand[i], yawTo(stand[i], here));
      people[i].gaze(s.me);
    }
  } });
  // A skipped walk must still leave the player on the near side of the bag.
  if (onFoot(s)) (s.ctx.player as Player).warp(here, y);
  const score = await unpick(s, seam, snip);
  const letter = s.at(seam, y, -.43, .08);
  letter[1] += .012;
  packet(s, letter, y);
  await s.scene('teo_deuda_sobre', async q => {
    q.shot({ from: ahead(letter, y, -.2, .51, .56), look: letter, fov: 36, fovTo: 28, dur: 1.75, hand: .15 });
    await q.wait(1.45);
    evidence(q, 'teo_deuda');
    await dialogue(q, people, 'inside', -1);
  });
  const choice = await decide(s, 'teo_deuda', lia, T('¿Cómo lo vas a arreglar?', 'How will you make it right?'),
    T('Grabar la verdad y trabajar por la seña', 'Record the truth and work off the deposit'),
    T('Declarar por escrito y ceder la vela de repuesto', 'Give a written statement and the spare wing'));
  const ending = choice ? 'surrender' : 'confess';
  await s.scene('teo_deuda_cuenta', async q => {
    await dialogue(q, people, ending);
    q.shot({ from: ahead(here, y, -3.2, 2.1, 1.43), to: ahead(here, y, -6, 4, 2.45),
      look: ahead(here, y, 1.35, 0, 1.06), subjects: [q.me, lia.a, bolo.a], dur: 3, fov: 42, hand: .13 });
    await q.wait(2.6);
  });
  return { ending, score };
}
