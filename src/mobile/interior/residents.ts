import * as T from 'three';
import { cylinder, turn, type Design } from './mesh';
import type { Model } from './furniture';
import { randomSource, type Style } from './style';

// Who lives behind this door. Every address keeps the same plan, the same free
// central aisle and the same actions; its resident fills two places with the
// things of one occupation or pastime: the open floor right of the aisle, seen
// from the door, and the wall beside the television. Only models of the pack and simple solids.

const lathe = (...p: [number, number][]) => new T.LatheGeometry(p.map(([r,y]) => new T.Vector2(r,y-.5)), 12);
const POTS = [
  lathe([0,0],[.3,0],[.48,.3],[.5,.5],[.34,.8],[.22,.9],[.27,1],[.2,.93]),
  lathe([0,0],[.3,0],[.37,.12],[.49,.7],[.5,1],[.44,.97],[.3,.3]),
  lathe([0,0],[.26,0],[.5,.22],[.42,.55],[.17,.74],[.15,.94],[.2,1],[.12,.9]),
];
const TORSO = lathe([.3,0],[.36,.14],[.27,.36],[.36,.7],[.36,.88],[.13,.96],[.11,1],[0,1]);
const SKIRT = lathe([.5,0],[.42,.45],[.36,.75],[.24,1]);
const LEAF = lathe([0,0],[.2,.1],[.5,.55],[.36,.85],[0,1]);
const BALL = new T.SphereGeometry(.5,12,8);
const GLAZE = [0xe6dcc6,0x6f9a9b,0x2f5f73,0xb5623d,0x7d8a62,0x30343a,0xd8a95a];

/** Local frame of a place at a wall: x along the wall, z out into the room. */
class Nook {
  readonly rand: () => number;
  constructor(readonly b: Design, readonly ox: number, readonly oz: number, readonly yaw: number) {
    this.rand = randomSource(b.style.seed + Math.round(oz*100));
  }
  private at(x: number, z: number): [number, number] {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [this.ox + x*c + z*s, this.oz + z*c - x*s];
  }
  solid(x: number, y: number, z: number, w: number, h: number, d: number, color: number, shape?: T.BufferGeometry) {
    const [u,v] = this.at(x,z), { side } = this.b;
    this.b.solids.solid(side*u,y,v,w,h,d,color,side*this.yaw,shape);
  }
  prop(id: Model, x: number, z: number, yaw = 0, y = 0, scale = 1) {
    const [u,v] = this.at(x,z);
    return this.b.prop(id,u,v,this.yaw+yaw,y,scale);
  }
  block(x: number, z: number, w: number, d: number) {
    const [u,v] = this.at(x,z);
    this.b.block(u,v,d,w);
  }
  print(tile: number, x: number, y: number, w: number, h: number) {
    const [u,v] = this.at(x,.05);
    this.b.print(tile,u,y,v,w,h,this.yaw);
  }
  look(x: number, z: number, es: string, en: string, infoES: string, infoEN: string) {
    const [u,v] = this.at(x,z);
    this.b.inspect(u,v,es,en,infoES,infoEN,1.45);
  }
  pick<A>(list: readonly A[]) { return list[Math.floor(this.rand()*list.length)]; }

  table(x: number, z: number, w: number, d: number, h: number, color = this.b.style.wood) {
    this.solid(x,h-.02,z,w,.04,d,color);
    for (const i of [-1,1]) for (const j of [-1,1]) this.solid(x+i*(w/2-.05),(h-.04)/2,z+j*(d/2-.05),.045,h-.04,.045,0x33383a);
    this.block(x,z,w,d);
    return h;
  }
  shelf(w: number, d: number, h: number, rows: number, fill: (y: number, room: number, row: number) => void) {
    for (const i of [-1,1]) for (const z of [.025,d-.025]) this.solid(i*(w/2-.02),h/2,z,.04,h,.04,0x33383a);
    for (let k=0; k<rows; k++) {
      const y = .14+k*(h-.2)/(rows-.35);
      this.solid(0,y-.014,d/2,w,.028,d,this.b.style.wood);
      fill(y,(h-.2)/(rows-.35)-.05,k);
    }
    this.block(0,d/2,w,d);
  }
  pot(x: number, y: number, z: number, r: number, h: number, color = this.pick(GLAZE)) {
    this.solid(x,y+h/2,z,r*2,h,r*2,color,this.pick(POTS));
  }
  plant(x: number, y: number, z: number, h: number) {
    this.solid(x,y+.055,z,.12,.11,.12,0xb0684a,cylinder);
    const green = this.pick([0x3f6b3a,0x5b8a45,0x76a05a,0x2f5a44]);
    for (let i=0; i<5; i++) {
      const a = i*2.4, k = i ? .045 : 0;
      this.solid(x+Math.sin(a)*k,y+.1+h*(i ? .36 : .5),z+Math.cos(a)*k,.085,h*(i ? .72 : 1),.03+.05*(i%2),green,LEAF);
    }
  }
  /** row of thin backs: records, sketchbooks */
  spines(x0: number, x1: number, y: number, z: number, h: number, d: number) {
    for (let x=x0; x<x1-.02;) {
      const w = .014+this.rand()*.02;
      this.solid(x+w/2,y+h/2,z,w*.9,h,d-this.rand()*.02,this.pick([0x23262a,0xd9d0ba,0x8a2f2f,0x2f5d7c,0xc99a34,0x3f6b4e,0xb8694a,0xe9e5da]));
      x += w;
    }
  }
}

export interface Resident {
  id: string;
  /** poster of tile 4: big word, line below */ poster: [string, string];
  /** handwritten sheet of tile 0, in the language of the house */ note: [string, string, string];
  look: [es: string, en: string, infoES: string, infoEN: string];
  sofa: Model;
  /** on the coffee table */ table: Model;
  corner(n: Nook): void;
  wall(n: Nook): void;
}

export const RESIDENTS: Resident[] = [
  {
    id: 'costura', poster: ['AGUJA E HILO','Taller de costura'], note: ['Entregas','falda azul: viernes','terno: segunda prueba'],
    look: ['Ver los encargos','See the orders','Falda azul para el viernes · Falta la basta','Blue skirt for Friday · Hem still to do'],
    sofa: 'sofa_c', table: 'books_stack',
    corner(n) {
      const h = n.table(.22,.34,1.24,.56,.76), x = .1;
      // sewing machine: bed, column, arm, head, wheel
      n.solid(x,h+.03,.28,.42,.06,.18,0xe9e4d6); n.solid(x+.15,h+.16,.28,.11,.24,.12,0xe9e4d6);
      n.solid(x,h+.29,.28,.42,.1,.11,0xe9e4d6); n.solid(x-.17,h+.2,.28,.08,.12,.09,0xe9e4d6);
      n.solid(x+.02,h+.29,.338,.22,.022,.004,0x2f5d7c); n.solid(x-.17,h+.1,.28,.008,.1,.008,0xb9bdbf);
      // skirt under the needle, falling over the edge
      n.solid(x-.14,h+.066,.42,.4,.01,.38,0x2f5d7c); n.solid(x-.14,h-.17,.628,.44,.46,.014,0x2f5d7c);
      [0xb8442c,0xe0b24a,0x4f7a5a,0xeee8da,0x7a3f56].forEach((c,i) => n.solid(.62+(i%3)*.06,h+.03,.2+Math.floor(i/3)*.07,.042,.06,.042,c,cylinder));
      n.prop('bar_stool',.2,.98,0,0,.72);
      n.solid(-.78,.45,.42,.03,.9,.03,0x4c3525); n.solid(-.78,.02,.42,.34,.04,.34,0x4c3525,cylinder);
      n.solid(-.78,1.14,.42,.44,.74,.32,0xe4d8bf,TORSO); n.solid(-.78,.72,.42,.6,.66,.5,0x2f5d7c,SKIRT);
      n.solid(-.78,1.55,.42,.06,.08,.06,0x4c3525,cylinder);
      n.block(-.78,.42,.5,.44);
    },
    wall(n) { n.prop('clothes_rack',0,.4); },
  },
  {
    id: 'ceramica', poster: ['BARRO','Cerámica a mano'], note: ['Horno','esmalte: 1220 grados','abrir recién mañana'],
    look: ['Ver el torno','See the wheel','La pieza sigue húmeda · Mañana entra al horno','The piece is still damp · Into the kiln tomorrow'],
    sofa: 'sofa_a', table: 'vase_ceramic_a',
    corner(n) {
      n.solid(.2,.4,.44,.62,.5,.62,0x4f7480); n.solid(.2,.68,.44,.6,.1,.6,0xd9d6cc,cylinder);
      n.solid(.2,.745,.44,.34,.03,.34,0xaab0b2,cylinder); n.solid(.2,.86,.44,.2,.2,.2,0xb06a48,POTS[1]);
      n.block(.2,.44,.62,.62);
      n.prop('bar_stool',.2,1.05,0,0,.68);
      const h = n.table(-.66,.32,.7,.5,.74);
      for (let i=0; i<5; i++) n.pot(-.9+i*.13,h,.2+(i%2)*.2,.05+.014*(i%3),.12+.05*(i%3),0xb06a48);
    },
    wall(n) {
      n.shelf(1.3,.34,1.95,5,(y,room) => { for (let x=-.52; x<.56; x+=.2) n.pot(x,y,.17,.07+n.rand()*.02,Math.min(room,.13+n.rand()*.17)); });
    },
  },
  {
    id: 'pintura', poster: ['ÓLEOS','Muestra de barrio'], note: ['Falta','blanco de titanio','pintar el malecón'],
    look: ['Ver la pintura','See the painting','Aún huele a óleo · El mar va al final','Still smells of oil paint · The sea comes last'],
    sofa: 'sofa_a', table: 'fruit_bowl',
    corner(n) {
      n.prop('art_easel',.26,.52,-.35);
      const h = n.table(-.62,.34,.66,.46,.72);
      [0xc4302a,0x2f74c0,0xf2c21a,0x3f7a5a,0xeee8da].forEach((c,i) => n.solid(-.84+i*.1,h+.045,.26,.058,.09,.058,c,cylinder));
      n.solid(-.6,h+.01,.42,.34,.018,.2,0xc99e6c); [0xc4302a,0xf2c21a,0x2f74c0,0xeee8da].forEach((c,i) => n.solid(-.71+i*.07,h+.022,.41+(i%2)*.05,.045,.008,.045,c,cylinder));
      n.solid(-.42,h+.1,.2,.09,.2,.09,0x8aa0a4,cylinder); for (let i=0; i<4; i++) n.solid(-.445+i*.017,h+.25,.2,.008,.2,.008,0xc99e6c);
    },
    wall(n) {
      // canvases stacked against the wall, one shown above them
      const art = [[0xe9b44c,0xb8442c,0x24405e],[0x9cc4c9,0x2f6f83,0xe6d3a8],[0xe8e0cf,0x4f7a5a,0xd98a4a]];
      art.forEach((c,k) => { const w = .74-k*.12, h = .98-k*.2, x = -.3+k*.34, z = .1+k*.07;
        n.solid(x,h/2+.01,z,w,h,.03,0xf2ede0); c.forEach((q,i) => n.solid(x,h*(.83-i*.3)+.01,z+.017,w-.06,h*(i ? .3 : .27),.004,q));
        n.solid(x+w*.2,h*.74,z+.021,w*.2,w*.2,.003,0xf6e3b0); });
      n.block(0,.16,1.3,.32);
      n.prop('plant_pot_b',.86,.36,0,0,.8);
    },
  },
  {
    id: 'plantas', poster: ['VERDE','Intercambio de esquejes'], note: ['Riego','calatea: lunes','helecho: a diario'],
    look: ['Ver los esquejes','See the cuttings','Seis ya tienen raíz · Llévate uno la próxima','Six have roots already · Take one next time'],
    sofa: 'sofa_a', table: 'plant_pot_c',
    corner(n) {
      const h = n.table(0,.32,1.7,.5,.62); n.solid(0,.2,.32,1.6,.03,.42,n.b.style.wood);
      for (let i=0; i<8; i++) n.plant(-.72+i*.2,h,.2+(i%2)*.22,.2+n.rand()*.12);
      for (let i=0; i<5; i++) n.plant(-.64+i*.32,.215,.32,.2);
      n.solid(.98,.13,.62,.2,.26,.2,0x2f6f83,cylinder); n.solid(1.1,.2,.62,.16,.03,.03,0x2f6f83);
    },
    wall(n) { n.shelf(1.2,.34,1.8,4,(y) => { for (let x=-.46; x<.5; x+=.23) n.plant(x,y,.17,.17+n.rand()*.1); }); },
  },
  {
    id: 'cafe', poster: ['TOSTADO','Café de altura'], note: ['Cata','Cusco: panela','Jaén: cacao'],
    look: ['Oler el café','Smell the coffee','Recién molido · Notas de cacao y naranja','Freshly ground · Notes of cocoa and orange'],
    sofa: 'sofa_c', table: 'coffee_cup',
    corner(n) {
      n.solid(0,.44,.34,1.7,.82,.54,0x33463f); n.solid(0,.87,.34,1.76,.045,.6,n.b.style.wood); n.solid(0,.05,.36,1.6,.1,.46,0x25292a);
      for (const x of [-.57,0,.57]) { n.solid(x,.46,.615,.52,.7,.012,0x3f564d); n.solid(x+.2,.6,.63,.02,.12,.02,0xcd995b); }
      n.block(0,.34,1.76,.6);
      n.prop('coffee_machine',-.34,.32,0,.893); n.prop('coffee_grinder',.3,.3,0,.893);
      n.prop('coffee_cup',.58,.46,0,.893); n.prop('coffee_cup',.76,.4,1,.893); n.prop('picarones_plate',.62,.2,0,.893);
    },
    wall(n) {
      n.shelf(1.2,.32,1.8,4,(y,_room,k) => { for (let x=-.47; x<.52; x+=.157) {
        if (k%2) { n.solid(x,y+.09,.16,.11,.18,.11,n.pick([0x4a2512,0x5f3319,0x34190c]),cylinder); n.solid(x,y+.195,.16,.115,.03,.115,0xd9bf94,cylinder); n.solid(x,y+.09,.217,.06,.06,.004,0xf0e6cc); }
        else n.solid(x,y+.04,.16,.085,.08,.085,n.pick([0xe8e2d2,0x3f6b6e,0xc0673f,0xd9a441]),POTS[1]);
      } });
    },
  },
  {
    id: 'deporte', poster: ['10 K','Carrera del malecón'], note: ['Rutina','bici: 30 minutos','pesas: 3 de 12'],
    look: ['Leer la rutina','Read the routine','Bicicleta 30 min · Domingo: diez kilómetros','Bike 30 min · Sunday: ten kilometres'],
    sofa: 'sofa_a', table: 'bread_basket',
    corner(n) {
      n.prop('spin_bike',-.52,.72);
      n.solid(.55,.008,.92,.62,.016,1.72,0x4f7a5a); n.solid(.55,.055,.12,.62,.11,.11,0x35507d,cylinder);
      n.solid(.98,.14,.2,.27,.27,.27,0xb8442c,BALL);
    },
    wall(n) { n.prop('dumbbell_rack',0,.4,0,0,.92); },
  },
  {
    id: 'discos', poster: ['LADO B','Feria de vinilos'], note: ['Domingo','lado A: criollos','lado B: boleros'],
    look: ['Ver el disco','See the record','Suena un vals · Lado A','A waltz is playing · Side A'],
    sofa: 'sofa_c', table: 'books_stack',
    corner(n) {
      const w = 1.62; for (const y of [.09,.4,.72]) n.solid(0,y,.3,w,.03,.42,n.b.style.wood);
      for (let i=0; i<=4; i++) n.solid(-w/2+.012+i*(w-.024)/4,.4,.3,.024,.66,.42,n.b.style.wood);
      n.solid(0,.4,.1,w,.64,.012,0x4c3525); n.block(0,.3,w,.42);
      for (let i=0; i<4; i++) for (const y of [.105,.415]) n.spines(-w/2+.03+i*(w-.024)/4,-w/2+(i+1)*(w-.024)/4,y,.31,.275,.33);
      n.solid(-.3,.775,.3,.46,.07,.36,0x5c3722); n.solid(-.35,.818,.3,.31,.016,.31,0x17181a,cylinder); n.solid(-.35,.828,.3,.1,.006,.1,0xc4412e,cylinder); n.solid(-.13,.835,.26,.02,.05,.2,0xb9bdbf);
      for (const x of [-.7,.7]) { n.solid(x,.9,.28,.2,.33,.24,0x4c3525); n.solid(x,.86,.404,.15,.15,.006,0x1b1d1f); n.solid(x,.99,.404,.07,.07,.006,0x1b1d1f); }
      n.solid(.24,.9,.2,.31,.31,.01,0xe0a83c); n.solid(.24,.9,.207,.16,.16,.006,0xb8442c);
    },
    wall(n) {
      const c = [[0xb8442c,0xf0dcb0],[0x2f6f83,0xe9b44c],[0x23262a,0xc4412e],[0xe9b44c,0x24405e],[0x4f7a5a,0xf0e6cc],[0xf0e6cc,0xb8442c],[0x7a3f56,0xe9b44c],[0x24405e,0x9cc4c9],[0xd98a4a,0x23262a]];
      c.forEach(([a,q],i) => { const x = (i%3-1)*.4, y = 1.42+Math.floor(i/3)*.4; n.solid(x,y,.07,.34,.34,.02,0x24282a); n.solid(x,y,.082,.31,.31,.006,a);
        if (i%3===0) n.solid(x,y-.05,.086,.31,.09,.004,q); else if (i%3===1) n.solid(x+.05,y+.04,.086,.13,.13,.004,q); else for (let k=0;k<3;k++) n.solid(x,y-.09+k*.08,.086,.31,.03,.004,q); });
      n.prop('armchair_b',0,.56);
    },
  },
  {
    id: 'maquetas', poster: ['PLANTA 1:50','Vivienda y mar'], note: ['Entrega','corte A-A','maqueta 1:200'],
    look: ['Ver la maqueta','See the model','Ocho casas frente al mar · Escala 1:200','Eight houses facing the sea · Scale 1:200'],
    sofa: 'sofa_a', table: 'books_stack',
    corner(n) {
      const h = n.table(0,.42,1.62,.72,.76,0xe7dfcc);
      n.solid(-.3,h+.02,.42,.92,.04,.6,0xc79a68); n.solid(-.3,h+.03,.66,.92,.03,.12,0x6f9aa8);
      for (let i=0; i<8; i++) { const q = .06+n.rand()*.16; n.solid(-.66+(i%4)*.24,h+.04+q/2,.24+Math.floor(i/4)*.19,.16,q,.12,i===5 ? 0xb8442c : 0xf4f0e6); }
      for (let i=0; i<7; i++) { n.solid(-.7+i*.13,h+.065,.555,.006,.05,.006,0x7a5a3a); n.solid(-.7+i*.13,h+.1,.555,.045,.05,.045,0x6d8a58,LEAF); }
      n.solid(.46,h+.004,.44,.5,.004,.42,0xf8f5ec); for (const [x,z,w,d] of [[.3,.44,.01,.3],[.62,.44,.01,.3],[.46,.29,.33,.01],[.46,.59,.33,.01],[.42,.47,.01,.24],[.52,.45,.2,.01]]) n.solid(x,h+.008,z,w,.003,d,0x1d2a36);
      n.prop('office_chair',.35,1.12,Math.PI-.3);
      for (let i=0; i<4; i++) n.solid(.92+(i%2)*.06,.34+i*.03,.2+Math.floor(i/2)*.07,.045,.68+i*.06,.045,i===1 ? 0x2f5d7c : 0xf4f1e6,cylinder);
    },
    wall(n) { n.prop('bookshelf_a',0,.34); },
  },
  {
    id: 'juegos', poster: ['¿OTRA?','Viernes de juegos'], note: ['Viernes','hielo y canchita','pierde: lava platos'],
    look: ['Ver el marcador','See the score','Visitas 12 · Casa 13 · Falta la revancha','Guests 12 · Home 13 · Rematch pending'],
    sofa: 'sofa_c', table: 'bread_basket',
    corner(n) {
      const h = n.prop('table_restaurant_2',0,.62); n.prop('chair_restaurant',-.68,.62,turn); n.prop('chair_restaurant',.68,.62,-turn);
      for (let i=0; i<6; i++) n.solid(-.15+i*.052,h+.006,.6,.047,.012,.024,0xf4efe2); n.solid(.137,h+.006,.655,.024,.012,.047,0xf4efe2);
      [0xf8f5ec,0xb8442c,0xf8f5ec].forEach((c,i) => n.solid(-.2+i*.035,h+.004+i*.002,.8,.06,.002,.09,c)); n.prop('coffee_cup',.24,.44,0,h);
    },
    wall(n) { n.prop('arcade_cabinet',-.28,.48); n.prop('bar_stool',.42,.42,0,0,.9); },
  },
];

export const residentOf = (s: Style): Resident | null => s.kind === 'home' ? RESIDENTS[(s.seed >>> 11) % RESIDENTS.length] : null;

export function settle(b: Design, r: Resident) {
  const corner = new Nook(b,1.70,-.42,0), wall = new Nook(b,4.7,3.72,-turn);
  r.corner(corner);
  r.wall(wall);
  // The room's own poster and a note, both printed in the shared sign sheet.
  wall.print(0,.98,1.74,.56,.28);
  b.print(4,1.02,1.86,5.885,.98,.49,Math.PI);
  corner.look(-.2,1.3,...r.look);
}
