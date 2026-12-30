// "Tu personaje": the bodies, names and pasts a player can choose beside Maca and Teo. Data only, no DOM.
//
// An own character is a guise over one of the two lead records: a woman plays on Maca's record, a man on Teo's. `player.who` therefore stays
// 'maca' | 'teo' everywhere, and savegames, the phone client and rooms with an older client keep working. See docs/runtime/player.md §8.
import type { Who } from './leads';

interface Txt2 { es: string; en: string }
const T = (es: string, en: string): Txt2 => ({ es, en });
export type OwnOriginId = 'cobrador' | 'enfermera' | 'ambulante' | 'tablista' | 'retorno' | 'vigilante' | 'jardin' | 'cocina';
export type Sort = 'calle' | 'oficina' | 'trabajo' | 'deporte';
/** which parts of a body take another colour. Uniforms keep theirs: their stripes and badges are one picture with the cloth. Caps that the region map counts as hair (heads.py CROWN 'hat') would take the dye, so those men keep their hair */
export interface BodyDef { sort: Sort; years: number; hair: boolean; top: boolean; bottom: boolean; shoes: boolean }
const B = (sort: Sort, years: number, parts: string): BodyDef => ({ sort, years, hair: parts.includes('h'), top: parts.includes('t'), bottom: parts.includes('b'), shoes: parts.includes('s') });
/** Every body here was looked at from close by on Ultra (face, hands, whole body). Left out: police and serenazgo (nobody may pose as them in a room),
 *  helmets and masks that hide the face, swimwear, and those that look weak from near (a torn scalp, hair like shreds). The list with reasons is in docs/runtime/player.md §8 */
export const BODIES: Record<string, BodyDef> = {
  f_adult_01: B('calle', 27, 'htbs'), f_adult_02: B('calle', 39, 'htbs'), f_adult_03: B('calle', 26, 'htbs'), f_adult_04: B('calle', 29, 'htbs'), f_adult_05: B('calle', 36, 'htbs'), f_adult_07: B('calle', 33, 'htbs'), f_adult_08: B('calle', 24, 'htbs'), f_adult_09: B('calle', 47, 'htbs'), f_adult_11: B('calle', 31, 'hts'), f_adult_13: B('calle', 35, 'htbs'), f_adult_14: B('calle', 42, 'htbs'), f_adult_15: B('calle', 34, 'htbs'), f_adult_17: B('calle', 25, 'htbs'),
  f_party_02: B('calle', 25, 'htbs'), f_sport_02: B('deporte', 30, 'htbs'),
  f_business_01: B('oficina', 32, 'htbs'), f_business_02: B('oficina', 54, 'htbs'), f_business_03: B('oficina', 45, 'htbs'), f_business_04: B('oficina', 29, 'htbs'),
  f_medical_01: B('trabajo', 30, 'h'), f_medical_02: B('trabajo', 34, 'h'), f_medical_03: B('trabajo', 32, 'h'), f_chef_01: B('trabajo', 30, ''), f_construction_01: B('trabajo', 33, 'h'), f_pilot_01: B('trabajo', 36, 'h'), f_pilot_02: B('trabajo', 33, 'h'), f_security_01: B('trabajo', 30, 'h'),
  m_adult_01: B('calle', 26, 'htbs'), m_adult_02: B('calle', 34, 'htbs'), m_adult_03: B('calle', 66, 'htbs'), m_adult_04: B('calle', 25, 'htbs'), m_adult_05: B('calle', 55, 'htbs'), m_adult_06: B('calle', 28, 'htbs'), m_adult_07: B('calle', 33, 'htbs'), m_adult_08: B('calle', 30, 'htbs'), m_adult_09: B('calle', 28, 'htbs'), m_adult_10: B('calle', 24, 'htbs'), m_adult_11: B('calle', 25, 'htbs'), m_adult_12: B('calle', 30, 'htbs'), m_adult_13: B('calle', 48, 'htbs'), m_adult_14: B('calle', 52, 'htbs'), m_adult_16: B('calle', 23, 'htbs'), m_adult_17: B('calle', 27, 'tbs'), m_adult_18: B('calle', 21, 'tbs'), m_adult_20: B('calle', 29, 'htbs'),
  m_business_01: B('oficina', 31, 'htbs'), m_business_02: B('oficina', 35, 'htbs'), m_business_03: B('oficina', 33, 'htbs'), m_business_04: B('oficina', 44, 'tbs'), m_business_05: B('oficina', 37, 'htbs'), m_business_06: B('oficina', 41, 'htbs'), m_business_07: B('oficina', 58, 'tbs'),
  m_delivery_01: B('trabajo', 28, 'tbs'), m_gardener_01: B('trabajo', 57, 'htbs'), m_worker_01: B('trabajo', 36, 'tbs'), m_construction_02: B('trabajo', 50, 'h'), m_construction_03: B('trabajo', 29, 'h'), m_construction_04: B('trabajo', 34, 'hb'), m_construction_05: B('trabajo', 43, 'h'), m_construction_06: B('trabajo', 31, 'h'), m_construction_07: B('trabajo', 27, 'h'),
  m_medical_01: B('trabajo', 33, 'h'), m_medical_02: B('trabajo', 29, 'h'), m_medical_04: B('trabajo', 36, 'h'), m_pilot_01: B('trabajo', 35, ''), m_pilot_02: B('trabajo', 54, ''), m_pilot_03: B('trabajo', 45, ''),
  m_sport_02: B('deporte', 24, 'h'), m_sport_03: B('deporte', 26, 'h'), m_sport_04: B('deporte', 29, 'htbs'),
};
/** the order of the wall of faces: the first page and the first throws of the dice, then everybody else, then a few at the end. The portraits are laid out in the same order */
export const FIRST_FACES: readonly string[] = ['f_adult_11', 'm_adult_10', 'f_party_02', 'm_adult_17', 'f_medical_01', 'm_worker_01', 'f_business_01', 'm_business_05', 'f_adult_04', 'm_adult_12', 'f_adult_03', 'm_adult_14', 'f_chef_01', 'm_gardener_01', 'f_adult_02', 'm_adult_20', 'f_pilot_02', 'm_adult_04', 'f_adult_07', 'm_business_06', 'f_sport_02', 'm_adult_09', 'f_medical_02', 'm_sport_03', 'f_security_01', 'm_construction_02', 'f_construction_01', 'm_adult_18', 'f_business_04', 'm_sport_04', 'm_construction_03', 'm_delivery_01', 'm_business_02', 'm_adult_13'];
const LATER = ['f_business_03', 'f_adult_14', 'f_business_02', 'f_adult_17', 'm_adult_03', 'm_adult_05', 'm_adult_08', 'f_adult_15', 'f_adult_13', 'm_adult_16'];
export const bodyIds = [...FIRST_FACES, ...Object.keys(BODIES).filter(id => !FIRST_FACES.includes(id) && !LATER.includes(id)), ...LATER];
export const isBody = (id: unknown): id is string => typeof id === 'string' && Object.hasOwn(BODIES, id);
export const sexOf = (body: string): 'f' | 'm' => body[0] === 'f' ? 'f' : 'm';
/** the lead record an own character plays on */
export const leadOf = (body: string): Who => sexOf(body) === 'f' ? 'maca' : 'teo';
/** height: steps inside the range the model walks through the city with; build: thickness of trunk and limbs, the same range as the passers-by */
export const STEP = 2;
const RANGE = { f: [.93, 1.01], m: [.94, 1.03] } as const;
export const scaleOf = (body: string, size: number) => { const [a, b] = RANGE[sexOf(body)]; return a + (b - a) * (size + STEP) / (2 * STEP); };
export const buildOf = (build: number) => build / STEP * .9;

export interface OwnOrigin { title: Txt2; text: Txt2; /** what is still open in this life */ hook: Txt2; /** the talent of this life: calm at the wheel, or quick on foot */ skill: 'focus' | 'agile' }
export const OWN_ORIGINS: Record<OwnOriginId, OwnOrigin> = {
  cobrador: { skill: 'agile', title: T('Pie en el estribo', 'Foot on the step'),
    text: T('Años colgando de la puerta de una combi, cantando la ruta. Baja andando y sube corriendo.', 'Years hanging from the door of a combi, singing out the route. Off at a walk, on at a run.'),
    hook: T('Un pasajero paga siempre con el mismo billete marcado. Y siempre vuelve a tus manos.', 'One passenger always pays with the same marked note. And it always finds its way back to you.') },
  enfermera: { skill: 'focus', title: T('Guardia de noche', 'Night ward'),
    text: T('Doce horas de turno y dos micros para llegar a casa. Nada te tiembla antes del café.', 'Twelve hours on shift and two buses home. Nothing makes your hands shake before coffee.'),
    hook: T('La cama nueve está vacía desde marzo. El timbre suena todas las madrugadas.', 'Bed nine has been empty since March. Its bell rings every night.') },
  ambulante: { skill: 'agile', title: T('Mercadería fina', 'Fine merchandise'),
    text: T('Paraguas si garúa, lentes si sale el sol. En esta ciudad nunca te equivocas dos días seguidos.', 'Umbrellas when it drizzles, sunglasses when it clears. In this city you are never wrong two days running.'),
    hook: T('Te dejaron un paquete para guardar diez minutos. Ya van tres semanas.', 'Someone asked you to mind a parcel for ten minutes. That was three weeks ago.') },
  tablista: { skill: 'agile', title: T('Primera serie', 'First set'),
    text: T('Creciste en las piedras de la Costa Verde, con la tabla bajo el brazo y el agua a quince grados.', 'You grew up on the pebbles of the Costa Verde, board under your arm, the water at fifteen degrees.'),
    hook: T('El mar te devolvió tu tabla vieja. Alguien le escribió una fecha: es mañana.', 'The sea gave you back your old board. Someone wrote a date on it: tomorrow.') },
  retorno: { skill: 'focus', title: T('Vuelo de vuelta', 'The flight back'),
    text: T('Doce años afuera, mandando plata y pidiendo ají por encomienda. Volviste con dos maletas y otro acento.', 'Twelve years abroad, sending money home and asking for ají by post. You came back with two suitcases and another accent.'),
    hook: T('La llave de tu casa todavía abre. Adentro vive alguien que responde a tu nombre.', 'The key to your house still works. Someone living there answers to your name.') },
  vigilante: { skill: 'focus', title: T('Caseta doce', 'Booth twelve'),
    text: T('Cuidaste edificios ajenos con una radio y un termo. Conoces cada carro por el sonido.', 'You watched over other people’s buildings with a radio and a flask. You know every car by its sound.'),
    hook: T('En el cuaderno de visitas alguien entró hace dos años. Nunca firmó la salida.', 'Two years ago someone signed in to the visitors’ book. They never signed out.') },
  jardin: { skill: 'agile', title: T('Agua de madrugada', 'Water before dawn'),
    text: T('Regabas los parques antes de que saliera el primer micro. Lima es un desierto, y tú lo disimulas.', 'You watered the parks before the first bus went by. Lima is a desert, and you help it pretend.'),
    hook: T('Debajo de un olivo encontraste una caja de lata. Adentro hay un plano del parque, con otro árbol marcado.', 'Under an olive tree you found a tin box. Inside is a plan of the park, with another tree marked.') },
  cocina: { skill: 'focus', title: T('Menú de diez soles', 'Ten-sol lunch'),
    text: T('Sopa, segundo y refresco para ochenta personas, con una sola hornilla buena. La calma es una receta.', 'Soup, main and a drink for eighty people on one good burner. Staying calm is a recipe.'),
    hook: T('Tu abuela dejó un cuaderno con todas sus recetas. Al ají le falta un ingrediente, y lo tachó ella.', 'Your grandmother left a notebook with all her recipes. The ají is missing one ingredient, and she crossed it out herself.') },
};
export const ownOrigins = Object.keys(OWN_ORIGINS) as OwnOriginId[];
/** first names and chapas for the dice */
export const FIRST = {
  f: ['Rosa', 'Milagros', 'Yesenia', 'Flor', 'Carmen', 'Noemí', 'Lucero', 'Sonia', 'Katia', 'Delia', 'Maruja', 'Ángela', 'Ruth', 'Nélida', 'Jimena', 'Pilar', 'Shirley', 'Gladys'],
  m: ['Percy', 'Wilmer', 'Edson', 'Julio', 'Hugo', 'Rómulo', 'Álvaro', 'Nilton', 'Óscar', 'Gino', 'Raúl', 'Eloy', 'Marco', 'Félix', 'Jhonny', 'Rubén', 'Lucho', 'Iván'],
};
export const CHAPAS = ['Garúa', 'Paradero', 'Tamal', 'Neblina', 'Candela', 'Turrón', 'Vereda', 'Chifa', 'Cachito', 'Lúcuma', 'Marea', 'Cometa', 'Esquina', 'Chicha', 'Faro', 'Semáforo'];
