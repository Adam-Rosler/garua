import type { Service as Actors } from '../../../actors';
import type { Spot } from '../../acts';
import { own } from '../../dressing';
import { standingMark, type Scr } from '../../script';
import { hold } from '../../story/stagecraft';
import { T, ahead, d2, yawTo } from '../../util';
import { bag } from './bag';
import { actor, callback, decide, dialogue, onFoot, say, type Result } from './kit';
import { evidence } from './paper';

export async function norte(s: Scr, at: Spot): Promise<Result> {
  // Milo enters on a close-up immediately after the last tag. Stream his
  // model during Fina's introduction so the first frame can show his face.
  const cast = (s.ctx.actors as Actors | undefined)?.cast;
  if (cast) {
    const model = cast.by.get('m_adult_02');
    if (model) cast.need(model);
  }
  const p = at.pos, y = -.78;
  const fina = actor(s, 'teo_fina', s.at(p, y, 1.9, .78), p);
  const cases = [
    { pos: s.at(p, y, 4, -5), id: 'wave', name: T('Mochila azul', 'Blue bag') },
    { pos: s.at(p, y, 10, .5), id: 'bird', name: T('Mochila verde', 'Green bag') },
    { pos: s.at(p, y, 6, 6), id: 'sun', name: T('Mochila naranja', 'Orange bag') },
  ] as const;
  for (const c of cases) bag(s, c.pos, yawTo(c.pos, p), c.id);
  await s.scene('teo_norte_palma', async q => {
    q.faceMe(fina.pos);
    q.shot({ from: q.off(p, y, -10, -4, .86), to: q.off(p, y, -3.9, -2.5, 1.32),
      look: q.off(p, y, .84, .3, 4.25), lookTo: q.off(p, y, .84, .3, 1.23),
      subjects: [fina.a, q.me], dur: 4.2, fov: 53, fovTo: 32, hand: .18 });
    await q.wait(4.15);
    await callback(q, [fina], 'teo_norte');
    await dialogue(q, [fina], 'palm');
    await dialogue(q, [fina], 'claim');
  });
  let inspected = 0;
  const proof = () => s.goal('Compara los números de las tres etiquetas · ' + inspected + '/3',
    'Compare the numbers on all three tags · ' + inspected + '/3');
  proof();
  // Inspect in any order. The little sun really is on the orange pocket.
  const order = await s.collect(cases.map(c => ({
    id: c.id, pos: c.pos, label: c.name, hold: .42, r: 2.1, enabled: () => onFoot(s),
  })), async (id, q) => {
    const c = cases.find(k => k.id === id)!;
    await q.scene('teo_norte_' + c.id, async look => {
      const face = yawTo(c.pos, p);
      look.faceMe(c.pos);
      look.crouch();
      look.shot({ from: ahead(c.pos, face, .82, .3, .4), to: ahead(c.pos, face, .57, .09, .21),
        look: ahead(c.pos, face, .155, 0, .147), fov: 30, fovTo: 25, dur: 2, hand: .12, aperture: .45 });
      look.sfx('ui_checkpoint', undefined, { bus: 'ui', pitch: c.id === 'sun' ? 1.35 : .82, gain: .46 });
      await say(look, c.id);
    });
    inspected++;
    proof();
  });
  s.goal(null);
  const intercept = s.at(p, y, 8, 5);
  const milo = actor(s, 'teo_milo', intercept, s.pos);
  hold(s, milo, own(s.g, 'envelope'), { bone: 'grip_l', scale: .82 });
  await s.scene('teo_norte_talon', async q => {
    q.faceMe(milo.pos);
    q.shot(q.cine.single(milo.a, q.me, { close: false, dur: 3.6 }));
    await say(q, 'snatch');
  });
  milo.gaze(null);
  // Follow the promenade north to the bend, then west along the park path.
  const run = [[-1212.6,234.7], [-1205,224], [-1193,207], [-1209,195], [-1226,181]]
    .map(([x,z]) => s.at(p, 0, z-p[2], p[0]-x));
  // A short head start keeps the chase playable even if the last examined
  // bag was the one at Milo's feet. He waits at the far end.
  await s.scene('teo_norte_arranca', async q => {
    q.shot({ from: q.off(intercept, y, -4, 9, .69), look: milo.a, fov: 35, hand: .6 });
    void milo.goTo(run[0], { speed: 5.35 });
    await q.wait(2.5);
  }, { end: () => { milo.put(run[0], yawTo(run[0], run[1])); } });
  await s.pursue(milo, run.slice(1), { tire: 7, grab: 3,
    goal: T('Alcanza a Milo y recupera el talón', 'Catch up with Milo and recover the stub'),
    lost: T('Perdiste a Milo entre los árboles.', 'You lost Milo among the trees.') });
  await s.talk(milo, T('Pedir el talón', 'Ask for the stub'), { r: 3.2,
    enabled: () => onFoot(s), goal: T('Habla con Milo a pie', 'Speak to Milo on foot') });
  s.goal(null);
  await s.scene('teo_norte_hora', async q => {
    milo.stop();
    // A running catch can leave the two actors on the same paving stone.
    // Only separate them if the natural end of the chase is too close.
    const gap = d2(q.pos, milo.pos);
    const heading = gap > .18 ? yawTo(q.pos, milo.pos) : q.me.yaw ?? y;
    const mark = gap < .88 ? standingMark(q.ctx, q.at(q.pos, heading, 1.38)) : milo.pos;
    milo.put(mark, yawTo(mark, q.pos));
    q.faceMe(milo.pos);
    evidence(q, 'teo_norte');
    await dialogue(q, [milo], 'caught');
  });
  const choice = await decide(s, 'teo_norte', milo, T('¿Y a los que siguen llegando?', 'What about the next arrivals?'),
    T('Avisar a los del norte', 'Warn the people up north'), T('Acompañar a Milo a declarar', 'Go with Milo to give evidence'));
  const ending = choice ? 'speak' : 'warn';
  await s.scene('teo_norte_llamada', async q => {
    await dialogue(q, [milo], ending);
    if (!choice) {
      milo.a.play({ clip: 'm_cell_phone_talk_01', loop: true, upper: true, fade: .28 });
      q.shot(q.cine.single(q.me, milo.a, { close: true, dur: 2.1 }));
      await q.wait(1.6);
    }
  });
  return { ending, score: 3 - order.indexOf('sun') };
}
