/** Listens to the city and turns what happens into HUD, phone and diary: money, danger, news, postcards, discoveries, the radio line. */
import type { Ui } from './index';
import type { Article, Postal } from '../game/types';
import { anim, bi, h, wait } from './core/dom';
import { l, num, type L } from './core/lang';
import { sfx } from './core/sound';
import { poster, toneFor } from './art/poster';
import { catOf } from './content/cats';
import { weight, type Poi } from './map/data';
export interface Entry { t: number; text: L; icon: string }
const DIED: [RegExp, L][] = [
  [/drown|water|sea|ahog/i, l('El mar no pregunta si sabes nadar.', 'The sea does not ask whether you can swim.')], [/fall|height|cliff|ca[ií]da/i, l('El acantilado era más alto de lo que parecía.', 'The cliff was higher than it looked.')], [/fire|burn|fuego|molotov/i, l('Te arrimaste demasiado a la candela.', 'You stood too close to the fire.')], [/explo|blast/i, l('Eso no era un cohetón de Año Nuevo.', 'That was no New Year’s firecracker.')],
  [/vehicle|crash|car|run ?over|atrop/i, l('En Lima el cruce peatonal es una sugerencia.', 'In Lima a zebra crossing is a suggestion.')], [/wing|glide|collapse/i, l('El ala se cerró. El cielo también.', 'The wing folded. So did the sky.')], [/shot|gun|bullet|bala|weapon/i, l('Alguien tenía mejor puntería.', 'Somebody had better aim.')], [/debris|rubble|collaps/i, l('La casa cayó primero. Luego tú.', 'The house came down first. Then you did.')], [/./, l('Despertarás en la clínica, con la cuenta en la mano.', 'You will wake up in the clinic with the bill in your hand.')],
];
const NAB = [l('A la comisaría, sin escalas.', 'Straight to the station, no stops.'), l('La capitana Tello ya puso a hervir el café.', 'Captain Tello has already put the coffee on.'), l('Todo lo que digas saldrá mañana en La Neblina.', 'Anything you say will be in La Neblina tomorrow.')];
export class Live {
  log: Entry[] = []; private t = 0; private stay = new Map<string, number>(); private rad = ''; private radT = 0; private near = 0; private n = 0; private savedAt = -99; private cards: Promise<void> = Promise.resolve(); private rooms = '';
  constructor(private ui: Ui) {
    const c = ui.c, E = c.events, on = (e: string, f: (d: any) => void) => E.on(e, (d: any) => { try { f(d); } catch (x) { console.error('[ui]', e, x); } });
    ui.map.onFound = id => { const q = ui.carto.sights.find(p => p.id === id); if (q) this.found(q); }; on('gameStart', () => { ui.play(); });
    on('wasted', d => void ui.hud_.cards.show({ kind: 'wasted', title: '', sub: DIED.find(q => q[0].test(String(d?.cause ?? '?')))![1] })); on('busted', () => void ui.hud_.cards.show({ kind: 'busted', title: '', sub: NAB[this.n++ % NAB.length] }));
    on('money', d => { if (!d) return; const n = d.delta ?? 0; if (n && d.account !== 'bank') ui.hud_.con.spent(n, d.why?.es ? d.why : null); if (Math.abs(n) >= 1 && !ui.layers.has('panel')) sfx(c, n < 0 ? 'cashOut' : 'cashIn'); /* the counter has its own till */ });
    on('postal', d => { const p: Postal = d?.postal; if (!p) return; this.note(l(`Postal nueva: ${p.name.es}`, `New postcard: ${p.name.en}`), 'star'); this.cards = this.cards.then(() => this.postcard(p)); });
    on('news', d => { const a: Article = d?.article; if (a?.yours) ui.phone.notify({ title: 'La Neblina', body: a.title, icon: 'news', app: 'news' }); });
    on('missionStart', d => d?.title && this.note(l(`Empezó «${d.title.es}»`, `“${d.title.en}” began`), 'mission')); on('missionPassed', d => d?.title && this.note(l(`Terminaste «${d.title.es}»`, `You finished “${d.title.en}”`), 'check'));
    on('saved', d => { if (d?.slot && !d?.auto) return; const now = performance.now() / 1000; if (now - this.savedAt < 20) return; this.savedAt = now; ui.toast(d?.slot ? 'Modo libre guardado' : 'Historia guardada', d?.slot ? 'Free roam saved' : 'Story saved', { icon: 'save', dur: 2 }); }); // tickets 1 to 5 are confirmed by the game
    on('photoMode', d => ui.photo_(!!d?.on));
    on('blackout', d => { if (d?.on) this.note(l('Apagón en el barrio', 'Blackout in the neighbourhood'), 'beam'); }); on('enterBuilding', d => this.entered(d?.bldg)); on('wanted', d => { if ((d?.level ?? 0) > (d?.prev ?? 0)) { sfx(c, 'tide'); ui.rumble(.5, .2, 220); } else if (!d?.level) sfx(c, 'ebb'); });
    on('hurt', d => { const e = c.player?.ent; if (!e || d?.victim !== e) return; const D = d.damage ?? {}; ui.rumble(Math.min(1, (D.amount ?? 10) / 50), .3, 140); if (D.point || D.by?.pos) ui.damageFrom(D.by?.pos ?? D.point, D.amount ?? 10); }); on('explosion', d => { const p = ui.hud_.s.p; if (d?.pos) { const r = Math.hypot(d.pos[0] - p[0], d.pos[2] - p[2]); if (r < 60) ui.rumble(Math.min(1, 14 / (r + 6)), .5, 380); } }); on('vehicleCrash', d => { if (d?.v && d.v === c.player?.vehicle) ui.rumble(Math.min(1, (d.speed ?? 4) / 14), .4, 200); });
  }
  /** one line in the agenda */
  note(text: L, icon = 'note') { const t = (this.ui.c.game as any)?.clock?.minutes ?? 0; this.log.push({ t, text, icon }); if (this.log.length > 60) this.log.splice(0, this.log.length - 60); }
  /** an achievement arrives by post */
  private async postcard(p: Postal) { const H = this.ui.hud_; while (this.ui.sheets.size || this.ui.layers.paused || H.cards.active || H.cards.letter || H.cards.dark) await wait(.4); const e = h('div.pcd', poster({ title: p.name, motif: p.id, tone: toneFor(p.id), ratio: 1.5 }), h('div', h('span', bi(l('Postal nueva', 'New postcard'))), h('b', bi(p.name)), h('p', bi(p.desc)))); this.ui.stage.append(e); H.prompt.cover(e, true); sfx(this.ui.c, 'postal'); await anim(e, [{ transform: 'translateX(120%) rotate(9deg)' }, { transform: 'none' }], .6); for (let k = 0; k < 23 && !H.cards.letter; k++) await wait(.2); await anim(e, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(60%) rotate(-3deg)', opacity: 0 }], .4, { easing: 'ease-in' }); H.prompt.cover(e, false); e.remove(); await wait(.2); }
  /** the name of the house or shop one has just walked into: a landmark first, else the shop whose door is nearest. A map older than the houses does not know their ids, then the outline decides */
  private entered(id?: string) {
    if (!id) return; const [x, , z] = this.ui.c.player?.pos ?? this.ui.hud_.s.p, M = this.ui.carto; let L = M.pois.filter(q => q.b === id && q.name); if (!L.length) { const f: number[][] | undefined = (this.ui.c.buildings as any)?.rec?.(id)?.poly; if (f) L = M.around(x, z, 120, q => !!q.name && within(f, q.x, q.z), 40); } const far = (q: Poi) => Math.hypot(q.x - x, q.z - z), big = (q: Poi) => weight(q) >= 5 ? 1 : 0; const p = L.sort((a, b) => big(b) - big(a) || far(a) - far(b))[0]; if (!p) return; const now = performance.now(); if (now - (this.stay.get(p.id) ?? -1e9) < 90000) return; this.stay.set(p.id, now); const c = catOf(p.cat); this.ui.hud_.placeCard(p.name, l(c[2], c[3])); }
  update(dt: number) {
    const u = this.ui, s = u.hud_.s; if ((this.t -= dt) > 0) return; this.t = .4;
    // walking into a named place for the first time
    const M = u.carto; if (M.ready && s.ready && u.started && u.hud_.calm > 1.2) { const S = M.sights, x = s.p[0], z = s.p[2]; for (let k = 0; k < Math.min(60, S.length); k++) { const q = S[this.near = (this.near + 1) % S.length]; const r = 26 + weight(q) * 3.2; if ((q.x - x) ** 2 + (q.z - z) ** 2 < r * r) u.map.discover(q.id); } }
    const R: any = (u.c.audio as any)?.radio, v = s.veh; if (R && v && R.station >= 0 && s.seat === 0) { const x = R.list?.[R.station], k = v.id + '/' + (x?.id ?? ''); if (k !== this.rad) { this.rad = k; if (x) u.hud_.talk.radio(`${x.name} ${x.freq}`, x.now?.title ? `${x.now.title}${x.now.artist ? ', ' + x.now.artist : ''}` : ''); } } else if (!v) this.rad = '';
  }
  private found(q: Poi) { const w = weight(q), n = this.ui.map.discovered.size, m = this.ui.carto.sights.length, c = catOf(q.cat), e = this.ui; this.note(l(`Conociste ${q.name}`, `You found ${q.name}`), c[0]); e.c.events.emit('discover', { id: q.id, name: q.name, cat: q.cat, pos: [q.x, 0, q.z], n }); if (w >= 5) { sfx(e.c, 'place'); e.hud_.placeCard(q.name, l(`${c[2]}. Lugar ${num(n)} de ${num(m)}`, `${c[3]}. Place ${num(n)} of ${num(m)}`)); } else e.toast(q.name, q.name, { icon: c[0], title: l('Lugar nuevo', 'New place'), dur: 3 }); }
  save() { return this.log; } load(d: any) { this.log = Array.isArray(d) ? d : []; }
}
const within = (f: number[][], x: number, z: number) => { let c = false; for (let i = 0, j = f.length - 1; i < f.length; j = i++) if (f[i][1] > z !== f[j][1] > z && x < (f[j][0] - f[i][0]) * (z - f[i][1]) / (f[j][1] - f[i][1]) + f[i][0]) c = !c; return c; };
