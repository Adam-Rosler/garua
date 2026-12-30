/** Weather words and signs shared by HUD, phone and menus. */
import { l, type L } from '../core/lang';
const W: Record<string, [string, string, string]> = { clear: ['sun', 'Despejado', 'Clear'], haze: ['haze', 'Bruma', 'Haze'], cloudy: ['cloud', 'Nublado', 'Cloudy'], overcast: ['cloud', 'Cielo gris', 'Grey sky'], garua: ['garua', 'Garúa', 'Garúa'], fog: ['fog', 'Neblina', 'Fog'], sunset: ['dusk', 'Brillo solar', 'Sunset glow'], storm: ['storm', 'Tormenta', 'Storm'] };
export const weatherName = (k: string): L => { const w = W[k] ?? W.cloudy; return l(w[1], w[2]); };
export const weatherIcon = (k: string, tod = 12) => { const w = W[k] ?? W.cloudy; return w[0] === 'sun' && (tod < 6 || tod > 18.4) ? 'moon' : w[0]; };
