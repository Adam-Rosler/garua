// What the player has done (statistics) and the forty "postales": small honours that arrive like postcards.
import type { Game } from './game'; import type { L, Postal, StatDef } from './types'; import { T } from './util';
interface PostalDef { id: string; name: L; desc: L; stat: string; goal: number; hidden?: boolean }
const P = (id: string, stat: string, goal: number, es: string, en: string, de: string, dn: string, hidden = false): PostalDef => ({ id, stat, goal, name: T(es, en), desc: T(de, dn), hidden });
export const POSTALES: PostalDef[] = [
  P('amanece', 'm:m01', 1, 'Cuarenta sonrisas', 'Forty Smiles', 'Termina la última carrera de la noche.', 'Finish the last fare of the night.'),
  P('viento', 'm:m04', 1, 'Aire prestado', 'Borrowed Air', 'Aterriza con el gringo entero.', 'Land with the client in one piece.'),
  P('hostal', 'm:m06', 1, 'Huésped equivocado', 'The Wrong Guest', 'Sal del Hostel La Esquina con la libreta.', 'Leave the Hostel La Esquina with the notebook.'),
  P('adobe', 'm:m10', 1, 'Mil quinientos años', 'Fifteen Hundred Years', 'Encuentra a la ingeniera entre los adobes.', 'Find the engineer among the adobes.'),
  P('piso15', 'm:m13', 1, 'Vista al mar', 'Ocean View', 'Deja la torre por donde nadie baja.', 'Leave the tower the way nobody does.'),
  P('aire', 'm:m16', 1, 'Al aire', 'On the Air', 'Que toda Lima escuche.', 'Let all of Lima hear it.'),
  P('garua', 'm:m18', 1, 'La noche de la garúa', 'The Night of the Mist', 'Elige. Alguien tenía que hacerlo.', 'Choose. Somebody had to.'),
  P('amanecer', 'm:m19', 1, 'Amanecer', 'Daybreak', 'Llega al desayuno.', 'Make it to breakfast.'),
  P('jaloo5', 'taxi', 5, 'Cinco estrellas de noche', 'Five Stars by Night', 'Lleva a cinco pasajeros.', 'Drive five passengers.'),
  P('jaloo40', 'taxi', 40, 'Confesionario con ruedas', 'Confessional on Wheels', 'Lleva a cuarenta pasajeros.', 'Drive forty passengers.'),
  P('historias', 'taxiStories', 8, 'Me bajo en la esquina', 'Drop Me at the Corner', 'Escucha hasta el final ocho historias de taxi.', 'Hear eight taxi stories to the end.'),
  P('vuela10', 'deliveries', 10, 'Todavía humea', 'Still Steaming', 'Entrega diez pedidos.', 'Deliver ten orders.'),
  P('intacto', 'deliveriesPerfect', 5, 'Ni una gota', 'Not a Drop', 'Cinco entregas con la comida intacta.', 'Five deliveries without spilling anything.'),
  P('tandem', 'tours', 5, 'Novecientas y cinco', 'Nine Hundred and Five', 'Vuela con cinco turistas.', 'Fly with five tourists.'),
  P('nubes', 'glideBest', 600, 'Diez minutos sin suelo', 'Ten Minutes without Ground', 'Vuela diez minutos seguidos.', 'Stay airborne for ten minutes.'),
  P('circuitos', 'racesGold', 5, 'Dueña de la pista', 'Queen of the Road', 'Oro en los cinco circuitos.', 'Gold on all five circuits.'),
  P('ola', 'surfBest', 800, 'La de la Pampilla', 'The Pampilla One', 'Una ola de ocho puntos, según tres entrenadores.', 'An eight-point wave, according to three coaches.'),
  P('muelle', 'fishKinds', 8, 'El muelle provee', 'The Pier Provides', 'Pesca ocho especies distintas.', 'Catch eight different species.'),
  P('zapato', 'fishBoot', 1, 'Talla 42', 'Size 42', 'Pesca algo que no nada.', 'Catch something that does not swim.', true),
  P('pechito', 'juggleBest', 50, 'Cincuenta sin caer', 'Fifty Touches', 'Domina la pelota cincuenta veces.', 'Keep the ball up fifty times.'),
  P('penal', 'penaltyRun', 5, 'Desde los once pasos', 'From the Spot', 'Cinco penales seguidos.', 'Five penalties in a row.'),
  P('jaque', 'chessWins', 1, 'Bien jugado', 'Well Played', 'Gana una partida en el parque.', 'Win a game in the park.'),
  P('cabanillas', 'chessMaster', 1, 'La partida 2401', 'Game 2401', 'Vence al profesor Cabanillas en su mejor día.', 'Beat Professor Cabanillas on his best day.'),
  P('gimnasio', 'gym', 5, 'Lunes sí, martes también', 'Mondays and Tuesdays Too', 'Entrena cinco veces.', 'Train five times.'),
  P('carretilla', 'emoliente', 30, 'Con limón o sin limón', 'With Lime or Without', 'Sirve treinta emolientes a gusto del cliente.', 'Serve thirty emolientes the way they like them.'),
  P('michis', 'cats', 12, 'Doce apóstoles', 'Twelve Apostles', 'Devuelve los doce gatos al parque.', 'Bring the twelve cats back to the park.'),
  P('portada', 'pressPhotos', 8, 'Portada', 'Front Page', 'Completa los encargos de La Neblina.', 'Complete the assignments of La Neblina.'),
  P('cometas', 'kites', 24, 'Alguien la va a encontrar', 'Somebody Will Find It', 'Encuentra las veinticuatro cometas de los techos.', 'Find the twenty-four kites on the rooftops.'),
  P('mandados', 'errands', 8, 'La libreta de la señora', 'The Lady’s Notebook', 'Cumple ocho encargos de doña Elvira.', 'Run eight errands for Doña Elvira.'),
  P('fiado', 'debtPaid', 1, 'Cuenta saldada', 'Paid in Full', 'Paga todo lo que debes en la bodega.', 'Pay everything you owe at the corner shop.'),
  P('casero', 'properties', 3, 'Con partida registral', 'With a Title Deed', 'Compra tres propiedades.', 'Buy three properties.'),
  P('yapa', 'yapa', 10, 'La yapa', 'The Little Extra', 'Que te regalen algo diez veces en la calle.', 'Be given a little extra ten times.'),
  P('distritos', 'zones', 10, 'Vecina ilustre', 'Distinguished Neighbour', 'Pisa los diez barrios.', 'Set foot in all ten neighbourhoods.'),
  P('caminante', 'walked', 21000, 'Media maratón en zapatillas viejas', 'Half Marathon in Old Trainers', 'Camina veintiún kilómetros.', 'Walk twenty-one kilometres.'),
  P('kilometros', 'driven', 100000, 'Cien kilómetros sin salir de Lima', 'A Hundred Kilometres without Leaving Lima', 'Maneja cien kilómetros.', 'Drive a hundred kilometres.'),
  P('museo', 'yourNews', 10, 'Página policial', 'Crime Section', 'Aparece diez veces en las noticias.', 'Make the news ten times.', true),
  P('vidrios', 'glass', 100, 'Vidriería Central', 'Central Glassworks', 'Rompe cien vidrios. No era una sugerencia.', 'Break a hundred panes. It was not a suggestion.', true),
  P('edificio', 'collapsed', 1, 'Obra menor', 'Minor Works', 'Deja un edificio en el suelo.', 'Bring a building down.', true),
  P('escape', 'escaped', 5, 'No me suena', 'Never Heard of Them', 'Pierde a la policía cinco veces.', 'Lose the police five times.'),
  P('libros', 'books', 6, 'Lectora de combi', 'Minibus Reader', 'Lee seis libros enteros.', 'Read six books to the end.'),
];
const D = (id: string, es: string, en: string, group: StatDef['group'], unit: StatDef['unit'] = '', div = 1): [string, L, StatDef['group'], StatDef['unit'], number] => [id, T(es, en), group, unit, div];
const LIST = [
  D('playtime', 'Tiempo de juego', 'Time played', 'historia', 'min', 60), D('missions', 'Misiones terminadas', 'Missions finished', 'historia'), D('fails', 'Intentos fallidos', 'Failed attempts', 'historia'), D('wasted', 'Veces en la clínica', 'Trips to the clinic', 'historia'), D('busted', 'Noches en la comisaría', 'Nights at the station', 'historia'),
  D('walked', 'A pie', 'On foot', 'calle', 'km', 1000), D('driven', 'Al volante', 'At the wheel', 'calle', 'km', 1000), D('topSpeed', 'Velocidad máxima (km/h)', 'Top speed (km/h)', 'calle'), D('crashes', 'Choques', 'Crashes', 'calle'), D('carsWrecked', 'Vehículos destrozados', 'Vehicles wrecked', 'calle'), D('escaped', 'Persecuciones perdidas de vista', 'Chases shaken off', 'calle'), D('stars', 'Nivel de búsqueda más alto', 'Highest wanted level', 'calle'),
  D('earned', 'Ganado', 'Earned', 'trabajo', 'S/'), D('spent', 'Gastado', 'Spent', 'trabajo', 'S/'), D('taxi', 'Carreras de taxi', 'Taxi rides', 'trabajo'), D('deliveries', 'Pedidos entregados', 'Orders delivered', 'trabajo'), D('busPassengers', 'Pasajeros llevados en bus', 'Bus passengers carried', 'trabajo'), D('busStops', 'Paraderos atendidos', 'Bus stops served', 'trabajo'), D('busPerfect', 'Paradas perfectas', 'Perfect stops', 'trabajo'), D('emoliente', 'Emolientes servidos', 'Emolientes served', 'trabajo'), D('errands', 'Encargos de doña Elvira', 'Doña Elvira’s errands', 'trabajo'), D('pressPhotos', 'Fotos publicadas', 'Photos published', 'trabajo'),
  D('flown', 'Volado', 'Flown', 'aire', 'km', 1000), D('glideBest', 'Vuelo más largo', 'Longest flight', 'aire', 'min', 60), D('tours', 'Turistas volados', 'Tourists flown', 'aire'), D('kites', 'Cometas encontradas', 'Kites found', 'aire'),
  D('swum', 'Nadado', 'Swum', 'mar', 'm'), D('surfBest', 'Mejor ola (de 10)', 'Best wave (out of 10)', 'mar', '', 100), D('fish', 'Peces sacados', 'Fish caught', 'mar'), D('fishKinds', 'Especies distintas', 'Different species', 'mar'),
  D('cats', 'Gatos rescatados', 'Cats rescued', 'ciudad'), D('chessWins', 'Partidas de ajedrez ganadas', 'Chess games won', 'ciudad'), D('juggleBest', 'Récord de dominadas', 'Keepy-uppy record', 'ciudad'), D('books', 'Libros leídos', 'Books read', 'ciudad'), D('photos', 'Fotos tomadas', 'Photos taken', 'ciudad'), D('glass', 'Vidrios rotos', 'Panes broken', 'ciudad'), D('walls', 'Muros abiertos', 'Walls opened', 'ciudad'), D('collapsed', 'Edificios caídos', 'Buildings brought down', 'ciudad'), D('yourNews', 'Apariciones en las noticias', 'Appearances in the news', 'ciudad'),
];
export class Stats {
  v: Record<string, number> = {}; got: Record<string, number> = {}; zones: string[] = []; private last: number[] | null = null; private gl = 0; private lvl = 0; private dirty = new Set<string>(); private cache: Postal[] | null = null;
  constructor(private g: Game) { }
  reset() { this.v = {}; this.got = {}; this.zones = []; this.last = null; this.cache = null; }
  get(k: string) { return this.v[k] ?? 0; }
  add(k: string, n = 1) { this.v[k] = (this.v[k] ?? 0) + n; this.dirty.add(k); } max(k: string, n: number) { if (n > (this.v[k] ?? 0)) { this.v[k] = n; this.dirty.add(k); } } set(k: string, n: number) { this.v[k] = n; this.dirty.add(k); }
  private def(id: string) { return POSTALES.find(p => p.id === id)!; }
  progress(p: PostalDef) { return Math.min(p.goal, p.stat.startsWith('m:') ? (this.g.story.passed(p.stat.slice(2)) ? 1 : 0) : this.get(p.stat)); }
  list(): Postal[] { return this.cache ??= POSTALES.map(p => ({ id: p.id, name: p.name, desc: p.desc, hidden: p.hidden, got: p.id in this.got, t: this.got[p.id], progress: this.progress(p), goal: p.goal })); }
  rows(): StatDef[] { return LIST.map(([id, name, group, unit, div]) => ({ id, name, group, unit, value: Math.round(this.get(id) / div * 10) / 10 })); }
  /** called a few times per second: anything new? */
  check() {
    if (!this.dirty.size) return; const d = new Set(this.dirty); this.dirty.clear(); this.cache = null; for (const p of POSTALES) if (d.has(p.stat) && !(p.id in this.got) && this.progress(p) >= p.goal) { this.got[p.id] = this.g.clock.minutes; const x = this.list().find(q => q.id === p.id)!; this.g.ctx.events.emit('postal', { postal: x }); this.g.hud.toast(p.desc, { kind: 'good', icon: 'star', title: T(`Postal: ${p.name.es}`, `Postcard: ${p.name.en}`), dur: 6 }); this.g.ctx.audio?.play?.('ui_postal', { bus: 'ui' }); }
  }
  bind() {
    const E = this.g.ctx.events, me = (e: any) => e && (e === this.g.ctx.player?.ent || e.kind === 'player'); const on = (n: string, f: (e: any) => void) => this.g.off(E.on(n, (e: any) => { if (this.g.started) f(e ?? {}); }));
    on('wasted', () => this.add('wasted')); on('busted', () => this.add('busted')); on('vehicleCrash', e => { const v = this.g.ctx.player?.vehicle; if (v && e.v === v && (e.speed ?? 0) > 4) this.add('crashes'); }); on('vehicleDestroyed', e => { if (me(e.by) || (e.v && e.v === this.g.lastCar)) this.add('carsWrecked'); });
    on('glass', e => { if (this.g.near(e.pos, 60)) this.add('glass'); }); on('wallBroken', e => { if (this.g.near(e.pos, 90)) this.add('walls'); }); on('buildingCollapse', () => this.add('collapsed')); on('photo', e => { if (!e.auto) this.add('photos'); }); on('wanted', e => { const l = e.level ?? 0; this.max('stars', l); if (l === 0 && this.lvl >= 2 && !this.g.downReason) this.add('escaped'); this.lvl = l; });
    on('touchdown', () => { this.max('glideBest', Math.round(this.gl)); this.gl = 0; }); on('missionPassed', () => { for (const p of POSTALES) if (p.stat.startsWith('m:')) this.dirty.add(p.stat); });
  }
  tick(dt: number) {
    this.add('playtime', dt); const P = this.g.ctx.player; if (!P?.ent) return; const p = P.ent.pos; const l = this.last; if (l) { const d = Math.hypot(p[0] - l[0], p[2] - l[2]); if (d > 0 && d < 90 * Math.max(dt, .02) + .5) { const m = P.mode, k = m === 'vehicle' ? P.vehicle?.type === 'heli' ? 'flown' : 'driven' : m === 'glide' ? 'flown' : m === 'swim' ? 'swum' : m === 'foot' ? 'walked' : ''; if (k) this.v[k] = (this.v[k] ?? 0) + d; if (k === 'driven' && P.vehicle) { const s = Math.abs(P.vehicle.speed ?? 0) * 3.6; if (s < 400) this.max('topSpeed', Math.round(s)); } } l[0] = p[0]; l[1] = p[1]; l[2] = p[2]; } else this.last = [p[0], p[1], p[2]]; if (P.mode === 'glide') this.gl += dt;
  }
  slow() { for (const k of ['walked', 'driven', 'flown', 'swum', 'playtime']) this.dirty.add(k); const b = this.g.barrioAt(this.g.pos); if (!this.zones.includes(b)) { this.zones.push(b); this.set('zones', this.zones.length); } this.check(); }
  save() { return { v: this.v, got: this.got, zones: this.zones }; } load(d: any) { this.reset(); if (!d) return; this.v = { ...d.v }; this.got = { ...d.got }; this.zones = d.zones ?? []; }
}
