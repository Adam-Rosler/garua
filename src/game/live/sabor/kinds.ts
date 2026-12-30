// The ten sorts of cart: what stands on the pavement and how its seller works. Numbers only, shared with the phone edition.
export type Kind = 'anticucho' | 'ceviche' | 'emoliente' | 'sanguche' | 'wok' | 'veneno' | 'helado' | 'pan' | 'pescado' | 'papa';
export interface KindSpec {
  /** model of the cart; `prop` when it is one of the city's own street props */ cart: string; prop?: boolean; /** its panes, drawn after everything solid */ glass?: string;
  /** where the seller stands, x along the cart, z towards the guests */ cook: [x: number, z: number];
  /** gestures while working, and what the hand holds */ work: 'cook_stir' | 'cook_chop' | 'none'; tool: string;
  /** light under the awning at night */ light: [number, number, number];
  /** flames and the sound of frying: where, x and height */ fire?: [x: number, y: number]; steam?: [x: number, z: number, y: number];
  /** the chalkboard stands beside it */ board: boolean;
  /** lettering on the front: words, height of its middle, distance from the middle of the cart, size */ band?: { title: string; y: number; z: number; w: number; h: number; ink: string; edge: string; paper: string };
  /** where to look while the food is made */ look: [x: number, z: number, y: number];
  /** half length and half depth that nobody walks through */ half: [number, number];
  /** a horn or whistle that carries further than the voice; seconds between two of them */ horn?: { sound: string; every: number };
  /** a colour for the phone's chalk */ chalk?: { title: string; sub: string; tone: 'rose' | 'blue' | 'gold' | 'green' };
}
const front = (title: string, ink: string, edge: string, paper: string) => ({ title, y: .66, z: .3425, w: 1.4, h: .315, ink, edge, paper });
export const KINDS: Record<Kind, KindSpec> = {
  anticucho: { cart: 'cart_anticucho', prop: true, cook: [-.2, -.86], work: 'cook_stir', tool: 'ph:spoon_wood', light: [95, 58, 26], fire: [-.28, 1], board: true, look: [-.28, -.12, 1.04], half: [.92, .43] },
  ceviche: { cart: 'cart_ceviche', glass: 'cart_ceviche_glass', cook: [.28, -.74], work: 'cook_chop', tool: 'ph:knife_fish', light: [80, 66, 44], board: true, band: front('CEVICHE', '#0a4d63', '#d0321c', '#efe6cb'), look: [.3, -.12, 1.04], half: [.92, .43] },
  emoliente: { cart: 'cart_emoliente', prop: true, cook: [.05, -.82], work: 'cook_stir', tool: 'ph:spoon_wood', light: [92, 66, 34], steam: [-.2, .02, 1.25], board: true, look: [0, -.1, 1.1], half: [.92, .43], chalk: { title: 'EMOLIENTE', sub: '¡Calientito, con limón!', tone: 'gold' } },
  sanguche: { cart: 'cart_sanguche', cook: [.2, -.76], work: 'cook_chop', tool: 'ph:knife_fish', light: [92, 74, 46], board: true, band: front('SÁNGUCHES', '#6b1f10', '#f0a51e', '#f7ecd0'), look: [.2, -.05, 1.02], half: [.92, .43], chalk: { title: 'SÁNGUCHES', sub: '¡Con su sarsa criolla!', tone: 'gold' } },
  wok: { cart: 'cart_wok', cook: [-.25, -.8], work: 'cook_stir', tool: 'ph:spoon_wood', light: [100, 64, 30], fire: [-.42, 1.08], steam: [-.42, .02, 1.2], board: true, band: front('LOMO SALTADO', '#8d1410', '#f3b52b', '#fbf0d2'), look: [-.42, -.05, 1.05], half: [.92, .43], chalk: { title: 'AL WOK', sub: '¡Con fuego y papas fritas!', tone: 'rose' } },
  veneno: { cart: 'cart_veneno', cook: [-.25, -.8], work: 'cook_stir', tool: 'ph:spoon_wood', light: [104, 88, 46], fire: [-.42, 1.08], steam: [-.42, .02, 1.2], board: true, band: front('TÍA VENENO', '#c8f23c', '#1a0f24', '#3a1450'), look: [-.42, -.05, 1.05], half: [.92, .43], chalk: { title: 'TÍA VENENO', sub: 'Solo mata el hambre', tone: 'green' } },
  helado: { cart: 'trike_helado', cook: [-.1, -.78], work: 'none', tool: '', light: [60, 60, 60], board: false, band: { title: 'HELADOS', y: .72, z: .345, w: .92, h: .3, ink: '#c22b6a', edge: '#ffffff', paper: '#d9f1f2' }, look: [.35, 0, .95], half: [1.02, .4], horn: { sound: 'whistle_heladero', every: 17 } },
  pan: { cart: 'trike_pan', cook: [-.1, -.78], work: 'none', tool: '', light: [70, 54, 32], board: false, band: { title: 'PAN CALIENTE', y: .66, z: .345, w: .92, h: .26, ink: '#5b2d0c', edge: '#f7e6bd', paper: '#e9cf97' }, look: [.35, 0, .98], half: [1.02, .4], horn: { sound: 'horn_panadero', every: 14 } },
  pescado: { cart: 'cart_pescado', cook: [-.1, -.78], work: 'none', tool: '', light: [84, 74, 50], board: false, band: { title: 'SE VENDE PESCADO FRITO', y: 2.72, z: .02, w: 1.9, h: .52, ink: '#0b3f8a', edge: '#ffe14a', paper: '#fff8dc' }, look: [-.2, 0, 1], half: [.92, .43] },
  papa: { cart: 'cart_papa', glass: 'cart_papa_glass', cook: [.1, -.78], work: 'cook_stir', tool: 'ph:spoon_wood', light: [96, 74, 44], steam: [-.42, .1, 1.3], board: true, band: front('PAPA RELLENA', '#8a0f4f', '#f2b211', '#fff3d2'), look: [.3, .26, .98], half: [.92, .43], chalk: { title: 'PAPA RELLENA', sub: '¡Elija su crema!', tone: 'rose' } },
};
/** the city's emoliente cart: its own colours, for the name of whoever really stands there (plate.ts) */
export const EMOLIENTE = { title: 'EMOLIENTE', ink: '#7a1712', edge: '#ffe39a', paper: '#f1b51c' };
/** over the front panel inside its frame, and over the little signs under the roof: [turned, height, out, width, tall] */
export const PANEL = [0, .64, .336, 1.24, .48], EAVES = [[0, 1.85, .4655, .46, .14], [Math.PI, 1.85, .4655, .46, .14]];
