/** Pause: the clock of the city stands still on the cliff; today's job hangs beside it as a street poster. */
import type { Ui } from '../index';
import { ROAM_SLOT } from '../../game/save';
import type { MissionInfo, SaveInfo } from '../../game/types';
import { anim, bi, h } from '../core/dom';
import { dist, hhmm, l, num, soles, weekday, type L } from '../core/lang';
import { weatherName } from '../content/weather';
import { poster, toneFor } from '../art/poster';
import { cliff, Dialog, Fly, Sheet } from './kit';
import { SavesSheet } from './saves';
import { NotebookSheet } from './notebook';
import { StoriesSheet, storiesName } from './stories';
import { chapterLine } from '../../game/ahora/chapters';
export class PauseSheet extends Sheet {
  private rock = cliff(); private fly = new Fly(); private paper = h('div.cartel');
  constructor(ui: Ui) {
    super(ui, 'pause', 'pause'); const c = this.c, G: any = c.game, s = ui.hud_.s, e: any = c.env, F = this.fly; const day = G?.clock ? G.clock.weekday : (e.day ?? 1) % 7, wd = l(['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][day], ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][day]), w = weatherName(e.weather); void weekday;
    const top = h('div.now', h('div.clk', hhmm(e.tod ?? 12)), h('p', bi(l(`${wd.es}, ${w.es.toLowerCase()}, ${Math.round(s.temp)}°`, `${wd.en}, ${w.en!.toLowerCase()}, ${Math.round(s.temp)}°`))), h('p.wh', [s.street, s.zone].filter(Boolean).join(', ') || 'Miraflores'));
    F.add(l('Seguir', 'Carry on'), () => this.close(), { first: true }); if (G?.ahora?.ready) F.add(l('¿Qué hago ahora?', 'What do I do now?'), () => { this.close(); G.ahora.ask(); }); F.add(l('Guardar', 'Save'), () => new SavesSheet(ui, 'save').open(), { off: G?.canSave === false || !G?.save }); F.add(l('Mapa', 'Map'), () => void ui.map.open()); if (G?.acts?.def && G?.live?.setPace) F.add(storiesName, () => new StoriesSheet(ui).open()); if (G?.online) F.add(l(G.online.active?'Tu sala · U':'En línea · U', G.online.active?'Your room · U':'Play online · U'), () => { this.close(); G.openOnline(); }); F.add(l('Libreta', 'Notebook'), () => new NotebookSheet(ui).open()); F.add(l('Cargar', 'Load'), () => new SavesSheet(ui, 'load').open(), { off: !G?.saves }); F.add(l('Ajustes', 'Settings'), () => ui.settings()); F.add(l('Modo foto', 'Photo mode'), () => { this.close(); ui.photoMode(true); }, { off: !(c as any).camera?.photo }); F.add(l('Salir al inicio', 'Leave to title'), () => void this.quit());
    const status = h('p.save-info');
    top.append(status);
    const explain = G?.story?.active || G?.missions?.some((m: MissionInfo) => m.state === 'active') ? l('Autoguardado por etapa', 'Autosave at checkpoints') :
      l('Autoguardado de ubicación y dinero', 'Position and money autosaved');
    if (G?.visiting || G?.temporaryRoom) status.append(bi(l('Sin autoguardado', 'Autosave off')));
    else {
      status.append(bi(explain));
      void Promise.resolve(G?.saves?.() ?? []).then((rows: SaveInfo[]) => {
        const row = rows.find(r => r.slot === (G.roaming ? ROAM_SLOT : 0));
        if (!row) status.append(bi(l(' · Aún sin guardar', ' · No save yet')));
        else if (row.temporary) status.replaceChildren(bi(l('Solo en esta pestaña · Se pierde al cerrar', 'Tab only · Lost on close')));
        else status.append(bi(l(' · Último ', ' · Last ')), new Date(row.when).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',hour12:false}));
      }).catch(() => status.replaceChildren(bi(l('No se pudo leer el guardado', 'Could not read save'))));
    }
    this.el.append(h('div.dusk'), this.rock.el, top, this.fly.el, this.paper); this.hang(); this.hints([['ok', l('Elegir', 'Select')], ['back', l('Seguir', 'Carry on'), () => this.close()]]);
  }
  open() { super.open(); void anim(this.rock.el, [{ transform: 'translateX(-30%)', opacity: 0 }, { transform: 'none', opacity: 1 }], .42); void anim(this.paper, [{ opacity: 0, transform: 'translateY(5rem)' }, { opacity: 1, transform: 'none' }], .5, { delay: 90 }); }
  /** the running mission, else what the city offers next */
  private hang() {
    const G: any = this.c.game, ms: MissionInfo[] = G?.missions ?? [], p = this.ui.hud_.s.p; const act = ms.find(m => m.state === 'active'), near = (m: MissionInfo) => m.pos ? Math.hypot(m.pos[0] - p[0], m.pos[2] - p[2]) : 1e9; const next = act ?? ms.filter(m => m.state === 'available').sort((a, b) => near(a) - near(b))[0]; const s = this.ui.hud_.s; const P = this.paper;
    if (next) { const goal: L | null = act ? G.goal : null, d = near(next); P.append(poster({ title: next.title, sup: act ? l('Hoy', 'Today') : next.when ?? l('Muy pronto', 'Coming up'), side: next.who === 'teo' ? 'Teo' : 'Maca', foot: act ? l(`Acto ${next.act}`, `Act ${next.act}`) : l(d < 1e8 ? `A ${dist(d)}` : 'En la ciudad', d < 1e8 ? `${dist(d)} away` : 'Around town'), motif: next.id, tone: toneFor(next.id) })); P.append(h('p', bi(goal ?? next.brief))); const bs = h('div.pb'); if (act) { bs.append(h('button', { 'data-nav': '', onclick: () => { this.close(); G.retryMission?.(); } }, bi(l('Repetir este tramo', 'Redo this part'))), h('button', { 'data-nav': '', onclick: () => void this.leave(G) }, bi(l('Dejar la misión', 'Leave the mission')))); } else if (next.pos) bs.append(h('button', { 'data-nav': '', onclick: () => { this.ui.map.setWaypoint([next.pos![0], next.pos![2]]); this.close(); } }, bi(l('Marcar el camino', 'Mark the way')))); P.append(bs); }
    else P.append(poster({ title: s.zone || 'Miraflores', sup: l('Hoy', 'Today'), side: hhmm((this.c.env as any).tod ?? 12), foot: l('Entrada libre', 'Free entry'), motif: 'sol', tone: 'aji' }), h('p', bi(l('No tienes pendientes. La ciudad sí: camina, pregunta, mira el mapa.', 'Nothing is waiting for you. The city is: walk, ask, look at the map.'))));
    const pr = G?.progress?.() ?? 0, known = h('b', String(this.ui.map.discovered.size)); this.ui.carto.onReady(() => { known.textContent = `${this.ui.map.discovered.size}/${this.ui.carto.sights.length}`; }); const done = ms.filter(m => m.state === 'passed').length, now = act?.n ?? Math.min(done + 1, ms.length), ch = chapterLine(now); void pr; P.append(h('div.sum', h('span', bi(l('Historia', 'Story')), h('b', ms.length ? done === ms.length ? '✓' : bi(l(ch.es, ch.en)) : `${num(pr * 100)} %`)), h('span', bi(l('Efectivo', 'Cash')), h('b', soles(s.money))), h('span', bi(l('Lugares', 'Places')), known)));
  }
  private async leave(G: any) { if (await new Dialog(this.ui, l('¿Dejar la misión?', 'Leave the mission?'), [{ t: l('Dejarla', 'Leave it'), danger: true }, { t: l('Seguir en ella', 'Stay on it') }], l('Podrás empezarla otra vez cuando quieras.', 'You can start it again whenever you like.')).ask() !== 0) return; this.close(); G.abandonMission?.(); }
  private async quit() {
    const G: any = this.c.game, can = !G?.visiting && G?.canSave !== false && !!G?.save;
    const confirm = (note: ReturnType<typeof l>) => new Dialog(this.ui,
      l('¿Salir al inicio?', 'Leave to the title screen?'),
      [{ t: l('Salir', 'Leave') }, { t: l('Quedarme', 'Stay') }], note).ask();
    if (await confirm(G?.visiting
      ? l('Esta visita no se guarda automáticamente. Usa un boleto manual para conservarla.', 'Visits have autosave off. Use a manual ticket to keep this visit.')
      : can
      ? l('Guardaremos tu progreso antes de salir.', 'Your progress will be saved before you leave.')
      : l('Ahora no se puede guardar. Volverás al último guardado.', 'Saving is unavailable. You will return to your last save.')) !== 0) return;
    if (can) {
      const saved = await (G.writeSave ? G.writeSave(0) : Promise.resolve(G.save(0)).then(() => true)).catch(() => false);
      if (!saved && await confirm(l('No se pudo guardar en el dispositivo. Si sales, perderás los últimos cambios.',
        'Could not save on this device. Leaving will lose your latest changes.')) !== 0) return;
    }
    await this.ui.fade(1, .5);
    location.href = location.pathname;
  }
  key(e: KeyboardEvent) { if (e.code === 'KeyP' && !e.repeat) { this.close(); return true; } } pad(b: number) { if (b === 9) { this.close(); return true; } }
  back() { this.close(); }
  update(dt: number) { super.update(dt); this.rock.step(this.t); this.fly.update(dt, this.t); }
}
