// node tests/game/run.mjs m14.replay.test.ts
import assert from 'node:assert/strict';
import { Flow } from '../../src/game/flow';
import { Scr } from '../../src/game/script';
import { mock } from './mock';

const { g, errors } = await mock({ quiet: true, nav: false });
const mark = g.places.anchor('puente_villena', 's7')!.p;
const off = [mark[0] + 4, mark[1], mark[2] + 8];
const first = new Scr(g, 'm14', new Flow('badges', null));
const captain = first.npc('tello', 'tello', off, 0, { tough: false });
const engineer = first.npc('noemi', 'noemi', mark);
const walking = captain.goTo([off[0] + 4, off[1], off[2] + 8], { straight: true });
first.cleanup(true);
first.f.end();

// The departing captain remains in view long enough to be reused by a
// replay, then the first SUV shot turns the camera away from both women.
g.time += 5;
const replay = new Scr(g, 'm14', new Flow('assault', null));
replay.st.resumed = true;
assert.equal(replay.npc('tello', 'tello', mark, 0, { tough: false }), captain);
assert.equal(captain.busy, false, 'Tello is still walking away on replay');
assert.equal(await walking, false);
assert.ok(Math.hypot(...mark.map((n, i) => n - captain.pos[i])) < .05, 'Tello missed the checkpoint');
g.inView = () => false;
g.cast.update(1 / 60);
assert.equal(captain.alive, true, 'The prior mission removed the new captain');
assert.equal(engineer.gone, true, 'Dismissed cast members outside the replay should leave');
replay.cleanup(true);
replay.f.end();
g.time += 5;
g.cast.update(1 / 60);
assert.equal(captain.gone, true, 'A reclaimed captain must still leave when the replay ends');
assert.deepEqual(errors, []);
console.log('M14 replay and cast cleanup passed');
