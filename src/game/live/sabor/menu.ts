// What there is to eat, what it costs, and what people say about it. All names, brands and lines are ours.
import type { L } from '../../types';
import { T } from '../../util';
import type { SaborModel } from './models';
import type { Kind } from './kinds';
import { ENVY, VENDORS } from './vendors';

export { KINDS, type Kind, type KindSpec } from './kinds';
export interface Dish { /** item of the shop system: name, health, bag */ item: string; name: L; list: number; floor: number; plate: SaborModel | string; tool?: SaborModel | string; secs: number; hot?: boolean; /** small change: nobody haggles over it */ fixed?: boolean; /** taken from the box or the pot, nothing is cooked */ quick?: boolean; /** eaten out of the hand, without a plate */ hand?: boolean }
export const DISH: Record<string, Dish> = {
  anticuchos: { item: 'anticuchos', name: T('Anticuchos con papa y choclo', 'Beef-heart skewers, potato and corn'), list: 22, floor: 15, plate: 'plate_anticucho', tool: 'skewer_done', secs: 9, hot: true },
  picarones: { item: 'picarones', name: T('Picarones con miel', 'Picarones with cane syrup'), list: 14, floor: 10, plate: 'picarones_plate', tool: 'fork', secs: 8, hot: true },
  ceviche: { item: 'ceviche', name: T('Ceviche con choclo y camote', 'Ceviche with corn and sweet potato'), list: 40, floor: 29, plate: 'plate_ceviche', tool: 'fork', secs: 10 },
  chicha: { item: 'chicha', name: T('Chicha morada', 'Purple corn punch'), list: 5, floor: 4, plate: 'cup', secs: 5, fixed: true, quick: true, hand: true },
  lomo: { item: 'lomo', name: T('Lomo saltado con papas y arroz', 'Lomo saltado with fries and rice'), list: 26, floor: 19, plate: 'plate_lomo', tool: 'fork', secs: 11, hot: true },
  chaufa: { item: 'chaufa', name: T('Arroz chaufa con pollo', 'Chaufa fried rice with chicken'), list: 20, floor: 14, plate: 'plate_chaufa', tool: 'fork', secs: 10, hot: true },
  salchipapa: { item: 'salchipapa', name: T('Salchipapa con todas las cremas', 'Salchipapa with every sauce'), list: 14, floor: 10, plate: 'plate_papas', tool: 'fork', secs: 8, hot: true },
  hamburguesa: { item: 'hamburguesa', name: T('Hamburguesa con huevo y papitas', 'Burger with egg and shoestring potatoes'), list: 16, floor: 12, plate: 'hand_burger', secs: 8, hot: true, hand: true },
  emoliente: { item: 'emoliente', name: T('Emoliente', 'Emoliente'), list: 4, floor: 3, plate: 'cup', secs: 6, hot: true, fixed: true, quick: true, hand: true },
  pan_palta: { item: 'pan_palta', name: T('Pan con palta', 'Roll with avocado'), list: 5, floor: 4, plate: 'hand_roll', secs: 6, fixed: true, quick: true, hand: true },
  butifarra: { item: 'butifarra', name: T('Butifarra con sarsa criolla', 'Butifarra with onion relish'), list: 14, floor: 10, plate: 'hand_roll', secs: 8, hand: true },
  chicharron: { item: 'chicharron', name: T('Pan con chicharrón y camote', 'Pork belly roll with sweet potato'), list: 16, floor: 12, plate: 'hand_roll', secs: 8, hot: true, hand: true },
  triple: { item: 'triple', name: T('Triple de palta, tomate y huevo', 'Triple: avocado, tomato and egg'), list: 10, floor: 7, plate: 'hand_roll', secs: 7, hand: true },
  jugo: { item: 'jugo', name: T('Jugo surtido', 'Mixed fruit juice'), list: 8, floor: 6, plate: 'cup', secs: 5, fixed: true, quick: true, hand: true },
  helado: { item: 'helado', name: T('Barquillo de lúcuma', 'Lúcuma ice cream cone'), list: 7, floor: 6, plate: 'hand_cone', secs: 7, fixed: true, quick: true, hand: true },
  marciano: { item: 'marciano', name: T('Marciano de maracuyá', 'Passion fruit ice pop'), list: 3, floor: 2, plate: 'hand_pop', secs: 6, fixed: true, quick: true, hand: true },
  pan_bolsa: { item: 'pan_bolsa', name: T('Bolsita de pan francés', 'Small bag of French rolls'), list: 3, floor: 2, plate: 'hand_bread', secs: 6, hot: true, fixed: true, quick: true, hand: true },
  chancay: { item: 'chancay', name: T('Pan chancay con queso', 'Chancay bun with cheese'), list: 4, floor: 3, plate: 'hand_bread', secs: 6, hot: true, fixed: true, quick: true, hand: true },
  pescado_frito: { item: 'pescado_frito', name: T('Pescado frito con yuca', 'Fried fish with cassava'), list: 15, floor: 11, plate: 'plate_frito', tool: 'fork', secs: 9, fixed: true, quick: true },
  papa_verde: { item: 'papa_verde', name: T('Papa rellena con crema de huacatay', 'Stuffed potato with green huacatay sauce'), list: 7, floor: 6, plate: 'plate_papa_verde', tool: 'fork', secs: 8, hot: true, fixed: true },
  papa_amarilla: { item: 'papa_amarilla', name: T('Papa rellena con crema de ají amarillo', 'Stuffed potato with yellow chilli sauce'), list: 7, floor: 6, plate: 'plate_papa_amarilla', tool: 'fork', secs: 8, hot: true, fixed: true },
  papa_roja: { item: 'papa_roja', name: T('Papa rellena con crema de rocoto', 'Stuffed potato with red rocoto sauce'), list: 7, floor: 6, plate: 'plate_papa_roja', tool: 'fork', secs: 8, hot: true, fixed: true },
  papa_morada: { item: 'papa_morada', name: T('Papa rellena con crema de aceituna', 'Stuffed potato with purple olive sauce'), list: 7, floor: 6, plate: 'plate_papa_morada', tool: 'fork', secs: 8, hot: true, fixed: true },
  papa_rellena: { item: 'papa_rellena', name: T('Papa rellena con las cuatro cremas', 'Stuffed potato with all four sauces'), list: 9, floor: 8, plate: 'plate_papa_todas', tool: 'fork', secs: 9, hot: true, fixed: true },
};
/** what somebody holds while eating `id`: also for food that came by motorbike */
export const serving = (id: string, drink = false): Pick<Dish, 'plate' | 'tool' | 'hand'> => DISH[id] ?? (drink ? { plate: 'cup', hand: true } : { plate: 'plate_anticucho', tool: 'fork' });
export interface Lines { hello: L[]; counter: L[]; last: L[]; insult: L[]; deal: L[]; yapaYes: L; yapaNo: L; back: L[]; bye: L; broke: L; serve: L[]; cry: L[]; late?: L }
export interface Look { model: string; sex: 'm' | 'f'; age?: string; seed: number; palette?: any }
export interface StallDef { id: string; kind: Kind; name: string; sign: string; menu: string[]; pos: [number, number]; yaw: number; hours: [number, number]; /** a second time of the day */ also?: [number, number]; /** from this hour on the seller would rather go home */ late?: number; vendor: Look; /** nobody behind it: the player's own cart without a helper */ alone?: boolean; /** the player's own: other things to press */ mine?: boolean; /** a stand built round the cart */ roof?: boolean; /** colours the player chose */ coat?: { id: string; paper: string; ink: string; edge: string }; /** prices other than the usual ones */ prices?: Record<string, number>; guests: (Look & { at: [number, number]; sit?: boolean })[]; lines: Lines }

const POCHA: Lines = {
  hello: [T('Dime, casero. Corazón de res, macerado desde anoche. ¿Cuántos palitos?', 'Tell me, dear. Beef heart, marinated since last night. How many skewers?'), T('Pásale, pásale, que la brasa no espera a nadie.', 'Come in, come in. The coals wait for nobody.'), T('Volviste. Eso es el olor: agarra de la nariz.', 'You’re back. That’s the smell: it takes you by the nose.')],
  counter: [T('¿A cuánto? Ay, no. Solo el carbón ya me sale eso.', 'How much? Oh no. The charcoal alone costs me that.'), T('Sube un poquito, no seas así. Con papa y choclo va.', 'Come up a little, don’t be like that. Potato and corn included.'), T('Mira ese corazón. ¿Le vas a romper el corazón al corazón?', 'Look at that heart. Would you break a heart’s heart?')],
  last: [T('Último precio, y porque me caíste bien.', 'Last price, and only because I like you.'), T('Ahí me planto. Más abajo ya es donación.', 'I stand here. Any lower is a donation.')],
  insult: [T('Con eso te vendo el humo, mi amor. Y poquito.', 'For that I’ll sell you the smoke, my love. And not much of it.')],
  deal: [T('Ya, trato hecho. ¡Sale con ají!', 'All right, deal. Coming up with chilli!'), T('Hecho. Regateas como mi suegra, que en paz descanse.', 'Done. You haggle like my mother-in-law, may she rest in peace.')],
  yapaYes: T('Tu yapa: un palito más, para el camino.', 'Your little extra: one more skewer, for the road.'), yapaNo: T('¿Rebaja y yapa? Una de las dos, pues.', 'A discount and an extra? Pick one.'),
  back: [T('¡Ya, ya, ven! No te vayas con hambre, que me da pena.', 'All right, all right, come back! Don’t leave hungry, I can’t bear it.')], bye: T('Anda nomás. El humo te va a seguir hasta tu casa.', 'Go on, then. The smoke will follow you home.'), broke: T('Te falta sencillo, casero. Junta y vuelves.', 'You’re short of cash, dear. Save up and come back.'),
  serve: [T('Quema, ¿ah? Sopla primero.', 'It’s hot, mind. Blow on it first.'), T('Cómelo parado, que así sabe más.', 'Eat it standing up, it tastes better that way.')],
  cry: [T('¡Anticuchos, anticuchos! ¡De la brasa a la boca!', 'Anticuchos, anticuchos! From the coals to your mouth!'), T('¡Lleve su palito, que ya no hay mañana!', 'Get your skewer, there’s no tomorrow!')],
};
const NICO: Lines = {
  hello: [T('Buenas. Cortado al momento, limón exprimido con la mano, no con cólera. ¿Le sirvo?', 'Afternoon. Cut to order, limes squeezed by hand, not in anger. Shall I?'), T('Fresco, fresco. Este pescado todavía cree que está nadando.', 'Fresh, fresh. This fish still thinks it’s swimming.'), T('Otra vez por acá. El limón hace familia.', 'Here again. Lime makes a family of us.')],
  counter: [T('No, pues. El lenguado no se pescó con buenas intenciones.', 'Come on. The sole wasn’t caught with good intentions.'), T('Suba algo. El limón está por las nubes y yo con los pies en la vereda.', 'Go up a bit. Limes are in the clouds and I’m on the pavement.'), T('A ese precio le pongo el choclo y la foto del pescado.', 'At that price you get the corn and a photo of the fish.')],
  last: [T('Mi última palabra. Después viene el silencio, y el silencio no se come.', 'My final word. After that comes silence, and you can’t eat silence.'), T('Hasta ahí llega el mar, mi estimado.', 'That’s as far as the sea goes, my friend.')],
  insult: [T('¿Eso es una oferta o un vuelto?', 'Is that an offer or somebody’s change?')],
  deal: [T('Cerrado. Marchando, con su leche de tigre.', 'Closed. On its way, with its tiger’s milk.'), T('Ya está. Usted regatea con cariño, así da gusto.', 'There you go. You haggle kindly, that’s a pleasure.')],
  yapaYes: T('La yapa de la casa: más canchita y un chorrito de leche de tigre.', 'The extra’s on the house: more toasted corn and a splash of tiger’s milk.'), yapaNo: T('Yapa hay cuando no hay regateo. Es ley de carretilla.', 'There’s an extra when there’s no haggling. Law of the cart.'),
  back: [T('Oiga, oiga. Venga, no me deje el pescado hablando solo.', 'Hey, hey. Come back, don’t leave the fish talking to itself.')], bye: T('Vaya con Dios. Y con hambre, por lo visto.', 'Go with God. And hungry, it seems.'), broke: T('No le alcanza, mi estimado. El mar no fía.', 'You’re short, my friend. The sea gives no credit.'),
  serve: [T('Primero la cuchara, después el celular.', 'Spoon first, phone later.'), T('Si llora, es el ají. Si no llora, le pongo más.', 'If you cry, it’s the chilli. If you don’t, I’ll add more.')],
  cry: [T('¡Ceviche, ceviche! ¡Antes de las cuatro, como manda el mar!', 'Ceviche, ceviche! Before four, as the sea commands!'), T('¡Con su leche de tigre, que levanta al más caído!', 'With its tiger’s milk, it raises the fallen!')],
  late: T('Ya pasaron las cuatro: el hielo se rinde y yo también. Hoy se conversa.', 'It’s gone four: the ice is giving up and so am I. Today we can talk.'),
};
export const within = (h: number, [a, b]: [number, number]) => a < b ? h >= a && h < b : h >= a || h < b;
export const openAt = (d: Pick<StallDef, 'hours' | 'also'>, h: number) => within(h, d.hours) || !!d.also && within(h, d.also);
/** «6:00–11:00 y 17:00–23:30» */
export const hoursOf = (d: Pick<StallDef, 'hours' | 'also'>): L => { const c = (h: number) => Math.floor(h) + ':' + String(Math.round(h % 1 * 60)).padStart(2, '0'), s = [d.hours, ...(d.also ? [d.also] : [])].map(([a, b]) => c(a) + '–' + c(b)); return T(s.join(' y '), s.join(' and ')); };
export const STALLS: StallDef[] = [
  { id: 'pocha', kind: 'anticucho', name: 'Tía Pocha', sign: 'Anticuchos Tía Pocha', menu: ['anticuchos', 'picarones', 'chicha'], pos: [-106, -4.5], yaw: -2.12, hours: [15, 1], late: 23, vendor: { model: 'f_adult_14', sex: 'f', age: 'adult', seed: 9301, palette: { upper: 'burgundy', lower: 'charcoal', build: .7, scale: .93 } }, lines: POCHA,
    guests: [{ model: 'm_adult_12', sex: 'm', seed: 9311, palette: { upper: 'teal', lower: 'black_denim' }, at: [-.95, 1.5] }, { model: 'f_adult_03', sex: 'f', seed: 9312, palette: { upper: 'yellow', lower: 'mid_denim' }, at: [-1.85, 1.1] }, { model: 'm_business_03', sex: 'm', seed: 9313, palette: { upper: 'sky', lower: 'charcoal' }, at: [2.05, 1.55], sit: true }] },
  { id: 'nico', kind: 'ceviche', name: 'Don Nico', sign: 'Don Nico · del mar a la vereda', menu: ['ceviche', 'chicha'], pos: [-114.5, -.5], yaw: -2.12, hours: [10, 17.5], late: 16, vendor: { model: 'm_adult_08', sex: 'm', age: 'adult', seed: 9302, palette: { upper: 'white', lower: 'navy', build: .6 } }, lines: NICO,
    guests: [{ model: 'f_adult_08', sex: 'f', seed: 9321, palette: { upper: 'coral', lower: 'light_denim' }, at: [-1.05, 1.5] }, { model: 'm_adult_10', sex: 'm', seed: 9322, palette: { upper: 'mustard', lower: 'indigo_denim' }, at: [-1.95, 1.2] }, { model: 'f_adult_11', sex: 'f', seed: 9323, palette: { upper: 'lilac', lower: 'navy' }, at: [2.1, 1.5], sit: true }] },
  { id: 'flor', kind: 'ceviche', name: 'Doña Flor', sign: 'Doña Flor · frente al mar', menu: ['ceviche', 'chicha'], pos: [-960, 478.5], yaw: 2.72, hours: [10, 18], late: 16, vendor: { model: 'f_adult_02', sex: 'f', age: 'adult', seed: 9303, palette: { upper: 'mint', lower: 'navy', build: .5, scale: .93 } }, lines: NICO,
    guests: [{ model: 'm_adult_17', sex: 'm', seed: 9331, palette: { upper: 'royal', lower: 'khaki' }, at: [-1.05, 1.5] }, { model: 'f_adult_15', sex: 'f', seed: 9332, palette: { upper: 'cream', lower: 'olive' }, at: [-1.95, 1.2] }, { model: 'm_adult_05', sex: 'm', seed: 9333, palette: { upper: 'olive', lower: 'charcoal' }, at: [2.1, 1.5], sit: true }] },
  ...VENDORS,
];
/** said by the people who are eating, when you are close enough to envy them */
export const YUM: Record<Kind, L[]> = {
  anticucho: [T('¡Qué rico, por Dios! Así ni duele el lunes.', 'My God, that’s good! Mondays don’t even hurt like this.'), T('Otro palito. No, dos. No me mires así.', 'One more skewer. No, two. Don’t look at me like that.'), T('El humo se me pegó a la camisa. No la lavo.', 'The smoke got into my shirt. I’m not washing it.')],
  ceviche: [T('Está bravo el ají… ¡échale más!', 'That chilli bites… add some more!'), T('Esta leche de tigre resucita a un notario.', 'This tiger’s milk would revive a notary.'), T('El camote es para los valientes que se arrepienten.', 'The sweet potato is for the brave who have regrets.')],
  ...ENVY,
};
/** the courier's menu: item ids of the shop system */
export const CARTA: { id: string; tab: 'plato' | 'antojo' }[] = [{ id: 'ceviche', tab: 'plato' }, { id: 'anticuchos', tab: 'plato' }, { id: 'lomo', tab: 'plato' }, { id: 'chaufa', tab: 'plato' }, { id: 'causa', tab: 'plato' }, { id: 'papa_rellena', tab: 'antojo' }, { id: 'picarones', tab: 'antojo' }, { id: 'chicha', tab: 'antojo' }, { id: 'gaseosa', tab: 'antojo' }];
export const FEE = 6, MAX_UNITS = 6;
export const total = (cart: Map<string, number>, price: (id: string) => number) => { let n = 0; for (const [id, k] of cart) n += price(id) * k; return n ? n + FEE : 0; };
