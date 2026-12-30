// Business rooms: picks the template of the trade and adds what every shop has (sign, notices, cooling, cameras).
import type { Fit } from './place'; import { Shop } from './shopkit'; import { RETAIL } from './fshopa'; import { FOOD } from './fshopb'; import { SERVICE } from './fshopc'; import { ROOMS } from './fwork'; import { base } from './rooms';
type Tpl = (s: Shop) => void; const ALL: Record<string, Tpl> = { ...RETAIL, ...FOOD, ...SERVICE };
const NOSIGN = new Set(['market', 'mall', 'supermarket', 'gallery', 'antiques', 'clothes', 'phone', 'crafts', 'florist', 'surf', 'furniture', 'chifa', 'bar', 'nightclub', 'fastfood', 'icecream']);
export const shopTemplates = () => Object.keys(ALL);
export function shopRoom(f: Fit, type: string) { const k = type.replace(/^shop:/, ''); const s = new Shop(f, k); (ALL[k] ?? ALL.bodega)(s); if (!s.signed && !NOSIGN.has(k) && s.clerks[0]) s.sign(s.clerks[0]); s.notices(); s.plant(); }
/** rooms of buildings that are neither home nor sales room */
export function workRoom(f: Fit, type: string) { const t = base(type); const T = ROOMS[t]; if (T) T(new Shop(f, t)); }
export const workTemplates = () => Object.keys(ROOMS);
