import { ORIGINS } from '../../../player/identity';
import type { ActDef, Spot } from '../../acts';
import type { Scr } from '../../script';
import { ahead, floorAt, T } from '../../util';
import type { BarrioModule } from '../barrio';
import { conclude, conclusions, memory, setup, type Arc, type Result } from './kit';
import { learn } from './lines';
import { termica } from './termica';
import { norte } from './norte';
import { deuda } from './deuda';

type Run = (s: Scr, spot: Spot) => Promise<Result>;
function chapter(id: Arc, start: string, icon: string, run: Run): ActDef {
  const role = ORIGINS[id];
  return {
    id, title: role.title, desc: role.hook, label: role.title, icon, who: 'teo',
    kind: 'errand', r: 2.6, mark: true, exclusive: true, total: 1,
    spots(g) {
      // Keep the lighthouse door and malecón entrance available to the
      // main story. Meet Ada one path segment closer to the runway.
      const pos = g.places.p(start);
      const yaw = g.places.yaw(start);
      if (id === 'teo_termica') {
        const walk = g.places.anchor('parapuerto', 'walk');
        return [{ id, pos: walk?.p ?? ahead(pos, yaw, 7, 1.5), yaw }];
      }
      if (id === 'teo_norte') {
        pos[0] += 13.3;
        pos[2] -= 14.37;
        pos[1] = floorAt(g.ctx, pos[0], pos[2], pos[1] + .6);
      }
      return [{ id, pos, yaw }];
    },
    done: g => memory(g)[id] ? 1 : 0,
    best(g) {
      const b = memory(g)[id], text = b && conclusions[b.current];
      if (text) return T(text.es + ' · ' + b.seen.length + '/2', text.en + ' · ' + b.seen.length + '/2');
    },
    async run(s, at) {
      await setup(s, at);
      await conclude(s, id, await run(s, at));
    },
  };
}
export const teo: BarrioModule = {
  activities() {
    learn();
    return [
      chapter('teo_termica', 'para_walk', 'paraglider', termica),
      chapter('teo_norte', 'faro_door', 'photo', norte),
      chapter('teo_deuda', 'boards', 'paraglider', deuda),
    ];
  },
};
