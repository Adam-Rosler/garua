// Caracola 5 phone app: "Juegos" — filterable directory of all city minigames, sports, tours and activities with distance and best result.
import { ACT_FILTERS, formatHours, listActivities, type ActFilter, type CatalogEntry } from '../../game/vicio/catalog';
import type { Game } from '../../game/game';
import { add, bi, clear, cls, h } from '../core/dom';
import { icon } from '../core/icons';
import { dist, getLang, l } from '../core/lang';
import { sfx } from '../core/sound';
import { App, btn, cap, item, note, type Page } from './app';

export class VicioApp extends App {
  id = 'vicio';
  name = l('Juegos', 'Games');
  icon = 'games';
  color: [string, string] = ['#f2a900', '#0b1d20'];
  private filter: ActFilter = 'all';

  home(): Page {
    const p = this.page(this.name);
    let sig = '';

    const draw = () => {
      const g = this.G as Game | undefined;
      const list = g?.acts ? listActivities(g, this.filter) : [];
      const key = [
        this.filter,
        getLang(),
        Math.round((this.ui.hud_.s.p[0] ?? 0) / 10),
        Math.round((this.ui.hud_.s.p[2] ?? 0) / 10),
        Math.floor(g?.clock?.hour ?? 0),
        list.map(a => `${a.id}:${a.done}:${a.openNow ? 1 : 0}:${a.best?.es ?? ''}`).join(','),
      ].join('|');
      if (key === sig) return;
      sig = key;
      clear(p.body);

      // Compact filter tabs (matches Caracola 5 .seg style)
      const seg = h('div.seg', ACT_FILTERS.slice(0, 4).map(f => {
        const b = h('button', {
          'data-nav': '',
          onclick: () => {
            if (this.filter === f.id) return;
            this.filter = f.id;
            sig = '';
            sfx(this.c, 'tab');
            draw();
          },
        }, bi(l(f.es, f.en)));
        cls(b, 'on', this.filter === f.id);
        return b;
      }));
      p.body.append(seg);

      if (!list.length) {
        p.body.append(note(l('No hay actividades en esta categoría todavía.', 'No activities in this category yet.'), 'games'));
        this.phone.refocus();
        return;
      }

      const openCount = list.filter(a => a.openNow).length;
      p.body.append(cap(l(
        `${list.length} en Miraflores · ${openCount} abiertas ahora`,
        `${list.length} in Miraflores · ${openCount} open now`,
      )));

      for (const a of list) {
        const sub = a.best
          ? l(
              `${a.best.es}${!a.openNow && a.hours ? ' · Abre ' + g!.clock.hhmm(a.hours[0]) : ''}`,
              `${a.best.en}${!a.openNow && a.hours ? ' · Opens ' + g!.clock.hhmm(a.hours[0]) : ''}`,
            )
          : !a.openNow && a.hours
            ? l(`Abre a las ${g!.clock.hhmm(a.hours[0])} · Sin récord`, `Opens at ${g!.clock.hhmm(a.hours[0])} · No record yet`)
            : a.total > 1 && a.done > 0
              ? l(`${a.done} de ${a.total} · ${a.desc.es}`, `${a.done} of ${a.total} · ${a.desc.en}`)
              : a.desc;
        const badge = a.openNow
          ? dist(a.dist)
          : h('span', dist(a.dist), h('br'), h('time', bi(l('Cerrado', 'Closed'))));
        p.body.append(item({
          pic: icon(a.icon || a.kind),
          t: a.title,
          s: sub,
          r: badge,
          run: () => this.push(this.detail(a)),
          cl: 'pl' + (a.done >= a.total && a.total > 0 ? '.sel' : ''),
        }));
      }
      this.phone.refocus();
    };

    draw();
    p.tick = draw;
    p.every = 1.2;
    p.draw = () => { sig = ''; draw(); };
    return p;
  }

  private detail(a: CatalogEntry): Page {
    const g = this.G as Game;
    const p = this.page(a.title);
    const hrs = formatHours(g, a.hours);
    const bestText = a.best ?? (a.done > 0 ? l(`${a.done} de ${a.total}`, `${a.done} of ${a.total}`) : l('Sin récord aún', 'No record yet'));

    add(
      p.body,
      h('div.gol',
        h('small', bi(a.openNow ? l('Disponible ahora', 'Open now') : l('Fuera de horario', 'Closed right now'))),
        h('b', bi(a.title)),
      ),
      h('p.tx_', bi(a.desc)),
      h('p.leg', icon('waypoint'), bi(l(`A ${dist(a.dist)} de aquí`, `${dist(a.dist)} from here`))),
      h('p.leg', icon('star'), bi(l(`Mejor marca: ${bestText.es}`, `Best result: ${bestText.en}`))),
      hrs ? h('p.leg', icon('clock'), bi(l(`Horario: ${hrs.es}`, `Hours: ${hrs.en}`))) : null,
    );

    if (a.playable) {
      const denied = g.acts.def(a.id) ? g.acts.blocked(g.acts.def(a.id)!) : null;
      const playLabel = a.openNow ? l('Viajar y jugar', 'Travel and play') : l('Esperar y jugar', 'Wait and play');
      const goBtn = btn(playLabel, () => {
        if (denied) {
          this.ui.toast(denied.es, denied.en, { icon: 'info' });
          sfx(this.c, 'back');
          return;
        }
        this.phone.close();
        sfx(this.c, 'ok');
        void g.acts.visit(a.id);
      }, denied ? 'plain' : 'go', a.icon || 'play');
      p.body.append(goBtn);
      if (denied) p.body.append(h('p.tx_', bi(denied)));
    }

    p.body.append(
      btn(l('Marcar ruta', 'Set route'), () => {
        this.ui.map.setWaypoint([a.pos[0], a.pos[2]]);
        sfx(this.c, 'pin');
        this.ui.toast(`Ruta marcada: ${a.title.es}`, `Route set: ${a.title.en}`, { icon: 'waypoint' });
      }, '', 'waypoint'),
      btn(l('Ver en el mapa', 'Show on map'), () => {
        this.phone.close();
        sfx(this.c, 'map');
        void this.ui.map.open({ focus: [a.pos[0], a.pos[2]] });
      }, 'plain', 'compass'),
    );

    return p;
  }
}
