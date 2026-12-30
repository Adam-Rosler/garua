import type { ActDef, Spot } from '../../acts/index';
import type { Game } from '../../game';
import type { Scr } from '../../script';
import type { L, P3 } from '../../types';
import { T, ahead, d2, floorAt } from '../../util';
import { discoverAllSpots } from './discover';
import { ACTIVITY_COPY } from './lines';
import { isNightHours } from './validate';

/**
 * Easy-to-find guided neighbourhood tour ActDef so players can discover each
 * street-life corner (traffic-light clown, flower seller, spare-change corner,
 * stray dog crossing, and Avenida Arequipa at night).
 */
export function esquinaActivities(_g: Game): ActDef[] {
  return [
    {
      id: 'esquina_ronda',
      kind: 'tour',
      title: ACTIVITY_COPY.title,
      desc: ACTIVITY_COPY.desc,
      icon: 'tour',
      label: ACTIVITY_COPY.label,
      exclusive: false,
      mark: true,
      total: 1,
      r: 2.4,
      spots(g: Game): Spot[] {
        const k = g.places.at('kennedy');
        const p = ahead(k.p, k.yaw, 2.2, 1.5) as P3;
        p[1] = floorAt(g.ctx, p[0], p[2], k.p[1] + 0.8);
        return [{ id: 'kennedy_esquina', pos: p, yaw: k.yaw, mark: true }];
      },
      done(g: Game) {
        return g.acts.times.esquina_ronda ? 1 : 0;
      },
      async run(s: Scr) {
        const g = s.g;
        const discovered = discoverAllSpots(g);
        const me = g.pos;
        const stops: { pos: P3; goal: L }[] = [];

        const nearest = <X>(list: X[], getP: (x: X) => P3): X | null => {
          let best: X | null = null;
          let bd = Infinity;
          for (const x of list) {
            const d = d2(getP(x), me);
            if (d < bd) { bd = d; best = x; }
          }
          return best;
        };

        const clown = nearest(discovered.clowns, x => x.stagePos);
        if (clown) stops.push({ pos: clown.stagePos, goal: ACTIVITY_COPY.goalClown });

        const flower = nearest(discovered.flowers, x => x.pos);
        if (flower) stops.push({ pos: flower.pos, goal: ACTIVITY_COPY.goalFlower });

        const change = nearest(discovered.change, x => x.pos);
        if (change) stops.push({ pos: change.pos, goal: ACTIVITY_COPY.goalChange });

        const dog = nearest(discovered.dogs, x => x.midPos);
        if (dog) stops.push({ pos: dog.curbA, goal: ACTIVITY_COPY.goalDog });

        if (isNightHours(g.clock.hour)) {
          const night = nearest(discovered.arequipaNight, x => x.pos);
          if (night) stops.push({ pos: night.pos, goal: ACTIVITY_COPY.goalNight });
        }

        for (const stop of stops) {
          await s.goTo(stop.pos, {
            r: 6.5,
            by: 'any',
            goal: stop.goal,
            icon: 'tour',
            label: stop.goal,
            route: true,
          });
          await s.wait(0.8);
        }

        g.setGoal(null);
        g.hud.card({
          title: ACTIVITY_COPY.doneTitle,
          sub: ACTIVITY_COPY.doneSub,
          dur: 4,
          kind: 'activity',
        });
        g.addRep('centro', 2, 'esquina_ronda');
      },
    },
  ];
}
