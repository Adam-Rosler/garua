import { W, D, turn, type Design } from './mesh';
import { residentOf, settle } from './residents';

const back = Math.PI;
function table(b: Design, x: number, z: number, food: boolean) {
  const h = b.prop('table_restaurant_2',x,z);
  b.prop('chair_restaurant',x,z-.66);
  b.prop('chair_restaurant',x,z+.66,back);
  if (food) {
    b.prop('anticucho_plate',x-.02,z+.104,0,h);
    b.prop('coffee_cup',x+.14,z-.16,0,h);
  } else {
    b.prop('plant_pot_c',x,z,0,h);
    b.prop('coffee_cup',x+.21,z-.12,0,h);
  }
}

function apartment(b: Design) {
  const hotel = b.style.kind === 'hotel', resident = residentOf(b.style);
  // A timber screen divides the sleeping alcove without closing the central aisle.
  b.wall(-2.62,1.42,-5.85,3.66,2.29,.17,0x5c3722);
  for(let i=0;i<19;i++) b.wall(-4.26+i*.184,1.42,-5.75,.145,2.25,.058,b.style.wood);
  b.print(3,-2.59,1.81,-5.65,1.94,.91);
  b.prop('bed_double',-2.6,-4.5,0,0,1.1);
  b.action('rest',-2.60,-3.25,'Descansar','Rest',1.52);
  for (const x of [-3.88,-1.34]) {
    const top = b.prop('nightstand_a',x,-5.22);
    b.prop(x < -2 ? 'books_stack' : 'plant_pot_c',x,-5.22,0,top);
    b.pendant(x,-5.19,1.51);
  }
  b.prop('wardrobe',-4.35,-3.89,turn);
  b.prop('dresser',-4.34,-2.48,turn);
  for(let i=0;i<10;i++) {
    const x = -.45+i*.105;
    b.wall(x,1.76,-4.97,.065,3.52,.11,b.style.wood);
  }
  b.block(.02,-4.97,1.03,.11);
  b.prop(resident?.sofa ?? (b.style.seed&1 ? 'sofa_a' : 'sofa_c'),-3.74,1.23,turn);
  b.prop('pillow_a',-3.75,.73,turn+.11,.321,.74);
  b.prop('pillow_b',-3.75,1.73,turn-.18,.321,.79);
  const top = b.prop('coffee_table_a',-2.49,1.25,turn);
  b.prop(resident?.table ?? 'books_stack',-2.52,1.01,.12,top);
  b.prop('coffee_cup',-2.49,1.58,0,top);
  b.prop('armchair_a',-2.23,-.39,-.45);
  b.prop('plant_pot_a',-3.99,-.54);
  b.prop('bookshelf_b',-2.21,D-.25,back);

  if (hotel) {
    b.print(0,2.41,2.83,-D+.088,3.16,.95);
    b.prop('luggage_cart',3.43,-4.55);
    b.prop('wardrobe',1.47,-5.45);
    b.prop('armchair_b',2.78,-1.48,-.62);
    b.prop('plant_pot_a',4.04,-2.21);
  } else {
    // Continuous worktop with metric kitchen modules and a breakfast peninsula.
    let x = 1.08;
    b.print(7,3.05,1.29,-D+.054,3.12,.71);
    b.prop('fridge',x,-5.5);
    x+=.72;
    b.prop('kitchen_counter',x,-5.57);
    b.prop('kettle',x,-5.48,0,.9);
    b.prop('kitchen_counter_sink',x+.9,-5.57);
    b.prop('stove_gas',x+1.8,-5.57);
    b.prop('range_hood',x+1.8,-5.6,0,1.61);
    b.prop('kitchen_counter',x+2.4,-5.57);
    b.prop('microwave',x+2.4,-5.55,0,.9);
    for(let i=0;i<3;i++) b.prop('kitchen_wall_cabinet',x+i*.6,-5.69,0,1.69);
    b.wall(2.86,.47,-3.22,2.78,.94,.66,b.style.wood);
    b.wall(2.86,.99,-3.22,2.94,.09,.84,0xead9b8);
    b.block(2.86,-3.22,2.94,.84);
    b.prop('fruit_bowl',2.44,-3.22,0,1.04);
    b.prop('bread_basket',3.44,-3.24,0,1.04);
    b.prop('bar_stool',2.06,-2.54,back);
    b.prop('bar_stool',3.48,-2.54,back);
  }
  b.wall(3.59,.30,1.38,.59,.60,2.38,b.style.wood);
  b.block(3.59,1.38,.59,2.38);
  b.prop('tv_flat',3.50,1.4,-turn,.60);
  b.prop('cat_figure',3.59,.50,-turn,.60);
  b.prop('plant_pot_c',3.61,2.25,0,.60);
  b.inspect(3.02,1.41,'Ver el partido','Watch the match',
    '¡Gol de Miraflores!  2 – 1  ·  Minuto 86','Miraflores scores!  2 – 1  ·  86th minute',1.38);
  if (resident) settle(b,resident); else b.prop('bookshelf_a',4.37,3.70,-turn);
  b.prop('plant_pot_d',4.11,-.43,0,0,.84);
}

function dining(b: Design) {
  const { category } = b.style;
  const cafe = /cafe|icecream|bakery|juice|breakfast/.test(category);
  b.print(0,0,2.87,-D+.073,3.86,1.06);
  for (const side of [-1,1]) {
    b.prop('bar_shelf',side*.96,-5.62);
    b.prop('bar_counter',side,-3.39);
    b.print(7,side,.61,-3.025,1.86,.65,0,0x66402e);
    table(b,side*2.57,.13,side<0);
    table(b,side*2.57,3.13,side>0);
  }
  b.prop('cash_register',1.37,-3.43,0,1.1,.90);
  b.prop('coffee_machine',-1.30,-3.36,0,1.1);
  b.prop('coffee_grinder',-.65,-3.41,0,1.1);
  b.prop('coffee_togo',.34,-3.19,0,1.1);
  b.prop('plant_pot_c',.76,-3.39,0,1.1);
  b.prop('bakery_case',-2.79,-3.34);
  b.prop(category==='pollo' ? 'chicken_rotisserie' : 'fridge_display',-3.12,-5.49);
  b.prop('fridge_display',3.18,-5.49);
  b.print(4,W-.06,2,-2.56,2.71,1.52,-turn);
  b.glow.solid(0,2.34,-5.81,3.8,.021,.05,0xffce7a);
  b.prop('plant_pot_a',3.91,-2.29);
  if (category === 'bar') {
    for(const x of [-1.44,1.44]) b.prop('bar_stool',x,-2.56,back);
  }
  b.action('food',0,-2.95,cafe ? 'Pedir algo rico' : 'Ver la carta',
    cafe ? 'Order something nice' : 'See the menu',2.09,cafe ? 'cafe' : 'mesa');
}

function store(b: Design) {
  const cat = b.style.category;
  const fashion = /clothes|sports|shoes|jewelry/.test(cat);
  const pharmacy = cat === 'pharmacy';
  const books = /books|stationery|homeware/.test(cat);
  const grocery = /convenience|supermarket|market|greengrocer|butcher/.test(cat);
  b.print(0,0,2.91,-D+.074,4.53,1.07);
  for (const side of [-1,1]) {
    b.prop('counter_shop',side*.76,-3.42);
    for (let i=0; i<3; i++) {
      const model = fashion ? 'clothes_rack' : books ? 'bookshelf_a' : pharmacy ? 'medical_cabinet' : 'fridge_display';
      b.prop(model,side*(.78+i*1.49),-5.45);
    }
    for(let row=0;row<2;row++) {
      const x = side*(1.88 + (b.style.seed%2)*.31);
      const z = -.28+row*3.15;
      if (fashion || books) {
        b.prop(books ? 'book_display' : row ? 'clothes_table' : 'clothes_rack',x,z,side<0 ? turn : -turn);
      } else {
        for (let i=0;i<2;i++) {
          const model = pharmacy ? 'shelf_gondola_pharmacy' :
            side>0 ? 'shelf_gondola_drinks' : 'shelf_gondola_food';
          b.prop(model,x,z+i-.5,side<0 ? turn : -turn);
        }
      }
    }
  }
  b.prop('cash_register',-.68,-3.41,0,1.087);
  b.prop('pos_terminal',.86,-3.20,0,1.087);
  b.prop(grocery ? 'bread_basket' : 'plant_pot_c',1.21,-3.51,0,1.087);
  b.print(3,W-.078,2.02,-2.22,2.52,1.42,-turn);
  b.action('shop',0,-3.03,'Comprar · S/ 15','Shop · S/ 15',1.9);
  if (grocery) {
    b.prop('bakery_case',3.16,-2.74);
    b.action('food',3.14,-2.28,'Comprar comida','Buy food',1.55,'bodega');
  }
}

function reception(b: Design) {
  const cat = b.style.category;
  const bank = cat === 'bank' || cat === 'exchange';
  const med = b.style.kind === 'clinic';
  b.print(0,0,2.65,-D+.082,4.25,1.22);
  if (bank) {
    for(const x of [-1.65,0,1.65]) b.prop('teller_counter',x,-3.08);
    b.prop('atm',-3.78,-3.23);
    b.inspect(-3.75,-2.7,'Ver servicios','View services',
      'Cajero · Retiros en soles y dólares','ATM · Soles and US dollars',1.26);
  } else {
    b.prop('reception_desk',0,-3.37);
    b.prop('office_chair',0,-4.24);
    b.prop('plant_pot_a',1.79,-3.38);
  }
  b.prop('filing_cabinet',-2.87,-5.46);
  b.prop('filing_cabinet',-3.36,-5.46);
  b.prop('printer',-1.66,-5.49);
  b.prop('water_cooler',3.95,-5.45);
  b.prop('waiting_chairs',-3.99,.13,turn);
  b.prop('waiting_chairs',-3.99,2.19,turn);
  b.prop('plant_pot_a',-3.95,-1.47);
  const { hoursText, address } = b.style;
  b.inspect(0,-2.83,'Leer el aviso','Read the notice',
    hoursText ? 'Atención · '+hoursText : address, hoursText ? 'Open · '+hoursText : address,1.84);
  if (med) {
    b.prop('medical_cabinet',4.44,-1.37,-turn);
    b.prop('medical_cabinet',4.44,-.45,-turn);
    b.prop(cat==='dentist' ? 'dentist_chair' : 'exam_table',2.41,-.16);
    b.prop('armchair_a',3.63,3.52,-turn);
    b.action('rest',2.36,1.09,'Descansar','Rest');
  } else {
    for (const z of [-.04,2.57]) {
      b.prop('desk_office',2.4,z,-turn);
      b.prop('office_chair',3.11,z,-turn);
    }
    b.prop('bookshelf_a',4.35,-1.54,-turn);
  }
}

function hall(b: Design) {
  const church = b.style.category === 'church';
  b.print(church ? 6 : 0,0,2.68,-D+.095,3.86,1.25);
  if(church) {
    b.prop('altar',0,-4.18);
    for(const x of [-2.35,2.35]) for(let i=0;i<4;i++) b.prop('pew',x,-1.67+i*1.47,back);
    b.inspect(0,-3.46,'Leer la placa','Read the plaque',
      'Por quienes salieron al mar y no volvieron','For those who went to sea and never returned');
  } else {
    b.print(3,W-.074,2,-2.66,2.75,1.43,-turn);
    for(const x of [-2.27,2.27]) for (const z of [-2.26,1.86]) {
      b.wall(x,.48,z,1.2,.96,1.02,0xe9e1ca);
      b.block(x,z,1.2,1.02);
      const [model,size,es,en] = z<0 ? (x<0 ?
        ['statue_ray',1.22,'La raya del Pacífico · Bronce','Pacific ray · Bronze'] as const :
        ['statue_whale',.78,'La ballena · Bronce','The whale · Bronze'] as const) : (x<0 ?
        ['vase_ceramic_c',2.8,'Cántaro de la costa · Cerámica','Coastal vessel · Ceramic'] as const :
        ['vase_ceramic_a',1.98,'Jarrón de Lima · Cerámica','Lima vase · Ceramic'] as const);
      b.prop(model,x,z,x>0 ? -.3 : .3,.96,size);
      b.inspect(x,z+.51,'Ver la obra','View artwork',es,en,1.31);
    }
    b.prop('art_easel',-3.44,-4.37,.46);
  }
}

function leisure(b: Design) {
  const kind=b.style.kind;
  if (kind === 'workshop') b.print(0,1.64,2.76,-D+.086,3.62,1.15);
  else if (kind === 'school') b.print(0,0,2.91,-D+.086,4.16,.94);
  else b.print(0,0,2.72,-D+.086,4.18,1.32);
  b.print(3,W-.074,2,-2.56,2.62,1.36,-turn);
  if (kind === 'gym') {
    for (let i=0; i<5; i++) b.prop('locker_row',(i-2)*1.29,-5.53);
    for (let i=0; i<3; i++) b.prop('spin_bike',-3.76,-2.41+i*1.61,turn);
    b.prop('bench_press',2.44,1.56);
    b.prop('dumbbell_rack',2.43,-2.12);
    for(const x of [-2.71,-1.44]) b.prop('treadmill',x,3.39);
    b.inspect(-.72,3.42,'Leer la rutina','Check the routine',
      'Circuito de hoy · Bicicleta y caminadora','Today’s circuit · Bike and treadmill');
  } else if (kind === 'salon') {
    for(const x of [-2.68,0,2.68]) {
      b.prop('salon_mirror',x,-5.51);
      b.prop('barber_chair',x,-3.76,back);
      b.action('shop',x,-2.69,'Servicio · S/ 15','Service · S/ 15');
    }
    b.prop('sofa_a',-3.77,1.17,turn);
    b.prop('coffee_table_a',-2.72,1.22,turn);
    b.prop('counter_shop',2.77,1.07);
    b.prop('cash_register',2.77,1.07,0,1.087);
  } else if (kind === 'arcade') {
    for (let i=0; i<5; i++) b.prop('arcade_cabinet',(i-2)*1.08,-5.34);
    b.prop('pool_table',-1.78,-.71,turn);
    b.prop('sofa_c',3.85,1.39,-turn);
    table(b,2.15,1.38,false);
    b.inspect(0,-4.56,'Ver récord','View high score',
      'Récord de la sala · 12 400 puntos','House record · 12,400 points',2);
  } else if (kind === 'school') {
    b.prop('chalkboard',.53,-5.90,0,.99);
    b.prop('desk_office',-2.31,-4.07);
    b.prop('office_chair',-2.31,-4.79);
    b.prop('bookshelf_a',3.44,-5.43);
    for (const x of [-2.96,-1.39,1.39,2.96]) for (const z of [-1.55,.23,2.01]) {
      b.prop('school_desk',x,z,back);
      b.prop('school_chair',x,z+.505,back);
    }
    b.inspect(-1.66,-3.47,'Leer apuntes','Read notes',
      'Salida de campo · Huaca Pucllana, 9 a. m.','Field trip · Huaca Pucllana, 9 am');
  } else {
    b.prop('car_lift',-1.69,-2.70,0,0,.9);
    b.prop('locker_row',-3.08,-5.43);
    b.prop('locker_row',-1.81,-5.43);
    for(const x of [1.9,3.25]) for(const z of [-3.95,-2.84]) b.prop('pallet_boxes',x,z);
    b.prop('pallet_boxes',-3.51,2.13);
    b.prop('desk_office',2.52,1.89);
    b.prop('office_chair',2.52,1.1);
    b.inspect(2.48,2.51,'Consultar pedidos','Check orders',
      'Tres cajas listas para recojo','Three boxes ready for collection');
  }
}

export function furnishLayout(b: Design) {
  switch(b.style.kind) {
    case 'home': case 'hotel': return apartment(b);
    case 'dining': return dining(b);
    case 'store': return store(b);
    case 'office': case 'clinic': return reception(b);
    case 'hall': return hall(b);
    default: return leisure(b);
  }
}
