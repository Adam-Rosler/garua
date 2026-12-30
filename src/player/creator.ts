// The rules of the character creator that the computer and the phone share: who is in the list, what the dice throw, what another body keeps,
// which skins and heights a body has, and the one place on this device where both of them keep the last character. No DOM.
import { CLOTH, CREATOR_KEY, HAIR, SKIN, cleanProfile, plainOwn, type Own, type Profile } from './identity';
import { BODIES, CHAPAS, FIRST, FIRST_FACES, STEP, bodyIds, ownOrigins, scaleOf, sexOf } from './own';

export type Filter = 'todos' | 'f' | 'm' | 'joven' | 'mayor' | 'trabajo';
export const FILTERS: Record<Filter, { t: { es: string; en: string }; f(id: string): boolean }> = {
  todos: { t: { es: 'Todos', en: 'Everyone' }, f: () => true }, f: { t: { es: 'Mujeres', en: 'Women' }, f: id => sexOf(id) === 'f' }, m: { t: { es: 'Hombres', en: 'Men' }, f: id => sexOf(id) === 'm' },
  joven: { t: { es: 'Hasta 30', en: 'Up to 30' }, f: id => BODIES[id].years <= 30 }, mayor: { t: { es: 'Desde 42', en: 'From 42' }, f: id => BODIES[id].years >= 42 }, trabajo: { t: { es: 'De uniforme', en: 'In uniform' }, f: id => BODIES[id].sort === 'trabajo' },
};
export const BUILDS = [{ es: 'Fina', en: 'Slim' }, { es: 'Delgada', en: 'Lean' }, { es: 'Media', en: 'Medium' }, { es: 'Gruesa', en: 'Solid' }, { es: 'Ancha', en: 'Broad' }];
export const FIVE = [...Array(2 * STEP + 1).keys()].map(i => i - STEP);
export const dice = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
/** the picture with all faces: ten in a row, in the order of bodyIds */ export const ROW = 10;
export function facePlace(body: string) { const i = Math.max(0, bodyIds.indexOf(body)), rows = Math.ceil(bodyIds.length / ROW); return { size: `${ROW * 100}% ${rows * 100}%`, at: `${i % ROW / (ROW - 1) * 100}% ${rows > 1 ? Math.floor(i / ROW) / (rows - 1) * 100 : 0}%` }; }

/** [height in millimetres, brightness of the face * 1000] as measured in public/chars/manifest.json (tests/player/creator.test.mjs compares) */
const MEASURED: Record<string, readonly [number, number]> = {
  f_adult_01: [1739, 224], f_adult_02: [1731, 177], f_adult_03: [1739, 236], f_adult_04: [1762, 236], f_adult_05: [1736, 246], f_adult_07: [1722, 231], f_adult_08: [1735, 180],
  f_adult_09: [1735, 199], f_adult_11: [1736, 159], f_adult_13: [1751, 295], f_adult_14: [1739, 218], f_adult_15: [1739, 252], f_adult_17: [1751, 304], f_business_01: [1740, 181],
  f_business_02: [1729, 280], f_business_03: [1743, 196], f_business_04: [1730, 294], f_chef_01: [1733, 88], f_construction_01: [1772, 192], f_medical_01: [1736, 160], f_medical_02: [1730, 206],
  f_medical_03: [1735, 180], f_party_02: [1788, 174], f_pilot_01: [1775, 265], f_pilot_02: [1773, 181], f_security_01: [1738, 167], f_sport_02: [1733, 299], m_adult_01: [1823, 244],
  m_adult_02: [1822, 239], m_adult_03: [1806, 250], m_adult_04: [1868, 116], m_adult_05: [1812, 233], m_adult_06: [1831, 236], m_adult_07: [1820, 204], m_adult_08: [1825, 228],
  m_adult_09: [1821, 309], m_adult_10: [1829, 171], m_adult_11: [1802, 319], m_adult_12: [1806, 57], m_adult_13: [1805, 177], m_adult_14: [1795, 155], m_adult_16: [1809, 370],
  m_adult_17: [1812, 97], m_adult_18: [1813, 48], m_adult_20: [1805, 140], m_business_01: [1806, 240], m_business_02: [1822, 338], m_business_03: [1818, 343], m_business_04: [1800, 203],
  m_business_05: [1801, 176], m_business_06: [1809, 207], m_business_07: [1795, 287], m_construction_02: [1841, 143], m_construction_03: [1847, 52], m_construction_04: [1846, 177], m_construction_05: [1842, 131],
  m_construction_06: [1851, 169], m_construction_07: [1838, 154], m_delivery_01: [1815, 175], m_gardener_01: [1812, 175], m_medical_01: [1806, 256], m_medical_02: [1831, 234], m_medical_04: [1817, 251],
  m_pilot_01: [1836, 233], m_pilot_02: [1836, 232], m_pilot_03: [1854, 224], m_sport_02: [1805, 207], m_sport_03: [1826, 192], m_sport_04: [1807, 268], m_worker_01: [1813, 121],
};
export const heightOf = (body: string, size: number) => `${((MEASURED[body]?.[0] ?? (sexOf(body) === 'f' ? 1740 : 1820)) / 1000 * scaleOf(body, size)).toFixed(2)} m`;
/** tones that still look like skin on this face: a dark one is not made darker than the darkest people of the city */
export function skinsOf(body: string): string[] { const y = (MEASURED[body]?.[1] ?? 190) / 1000; return Object.keys(SKIN).filter(k => k === 'propio' || (y * SKIN[k].mul[1] > .055 && y * SKIN[k].mul[1] < .36)); }

/** the dice: `list` = who the filter shows, `throws` = how often they were thrown. The first throws come from the first page, later ones from everybody */
export function randomOwn(list: readonly string[], not: string | undefined, throws: number): Own {
  const all = list.filter(id => id !== not), front = all.filter(id => FIRST_FACES.includes(id)), L = throws < 8 && front.length ? front : all, body = dice(L.length ? L : bodyIds), b = BODIES[body], some = (c: readonly string[]) => Math.random() < .3 ? dice(c) : '';
  return { ...plainOwn(body), name: dice(FIRST[sexOf(body)]), nick: Math.random() < .5 ? dice(CHAPAS) : '', origin: dice(ownOrigins), size: dice([-1, 0, 0, 1, 2, -2]), build: dice([-1, 0, 0, 1, 2, -2]), hair: b.hair && Math.random() < .35 ? dice(Object.keys(HAIR)) : 'propio', top: b.top ? some(CLOTH.top) : '', bottom: b.bottom ? some(CLOTH.bottom) : '', shoes: b.shoes ? some(CLOTH.shoes) : '' };
}
/** another body keeps name, past and every colour it can show. `thrown`: the colours came from the dice and go with the person, not with the next one; so does a name the dice gave */
export function otherBody(own: Own, body: string, thrown: boolean): Own {
  const b = BODIES[body], o: Own = thrown ? { ...own, hair: 'propio', top: '', bottom: '', shoes: '' } : own, was = sexOf(o.body), sex = sexOf(body), name = was !== sex && (FIRST[was] as readonly string[]).includes(o.name) ? dice(FIRST[sex]) : o.name;
  return { ...o, body, name, hair: b.hair ? o.hair : 'propio', skin: skinsOf(body).includes(o.skin) ? o.skin : 'propio', top: b.top ? o.top : '', bottom: b.bottom ? o.bottom : '', shoes: b.shoes ? o.shoes : '' };
}
/** new colours for what this body can change */
export function mixed(body: string): Pick<Own, 'top' | 'bottom' | 'shoes' | 'hair'> { const b = BODIES[body]; return { top: b.top ? dice(CLOTH.top) : '', bottom: b.bottom ? dice(CLOTH.bottom) : '', shoes: b.shoes ? dice(CLOTH.shoes) : '', hair: b.hair ? dice(Object.keys(HAIR)) : 'propio' }; }
export const suggested = (o: Own) => ({ name: dice(FIRST[sexOf(o.body)].filter(x => x !== o.name)), nick: dice(CHAPAS.filter(x => x !== o.nick)) });

/** the last character stays on this device, also when no game was started with it. Computer and phone read and write the same record */
export const draft = {
  read(): Profile { try { return cleanProfile(JSON.parse(localStorage.getItem(CREATOR_KEY) ?? 'null')); } catch { return cleanProfile(null); } },
  write(p: unknown) { try { localStorage.setItem(CREATOR_KEY, JSON.stringify(p)); } catch { /* private window: it lives until the page closes */ } },
};
