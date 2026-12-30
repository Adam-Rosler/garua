// Everything that fits in a pocket: what it is called, what it costs, what it does. Amounts live in player.inventory; prices are 2026 soles.
import type { ItemDef, ItemKind, L } from './types'; import { T } from './util'; import { BOOKS } from './books';
export const ITEMS: Record<string, ItemDef> = {};
type Extra = Partial<Omit<ItemDef, 'id' | 'name' | 'desc' | 'kind' | 'price'>>;
const def = (id: string, kind: ItemKind, price: number, name: L, desc: L, x: Extra = {}) => { ITEMS[id] = { id, kind, price, name, desc, ...x }; };
const food = (id: string, price: number, hp: number, es: string, en: string, de: string, dn: string, model = 'ph:plate', stamina = 0) => def(id, 'food', price, T(es, en), T(de, dn), { hp, stamina: stamina || undefined, model });
const drink = (id: string, price: number, hp: number, stamina: number, es: string, en: string, de: string, dn: string, model = 'cup') => def(id, 'drink', price, T(es, en), T(de, dn), { hp, stamina, model });
const thing = (id: string, kind: ItemKind, price: number, es: string, en: string, de: string, dn: string, x: Extra = {}) => def(id, kind, price, T(es, en), T(de, dn), x);

// ------------------------------------------------------------ to drink
drink('agua', 2.5, 4, .5, 'Agua sin gas', 'Still water', 'Medio litro de no quejarse.', 'Half a litre of not complaining.', 'bottle_a');
drink('gaseosa', 4, 6, .7, 'Gaseosa amarilla', 'Yellow soda', 'Sabe a cumpleaños de 1994.', 'Tastes like a birthday party in 1994.', 'bottle_b');
drink('chicha', 5, 9, .6, 'Chicha morada', 'Purple corn punch', 'Maíz morado, piña, canela y una mancha en la camisa.', 'Purple corn, pineapple, cinnamon and a stain on your shirt.', 'cup');
drink('emoliente', 3, 14, 1, 'Emoliente', 'Emoliente', 'Cebada, linaza, cola de caballo. Cura todo menos el tráfico.', 'Barley, flax, horsetail. Cures everything except traffic.', 'cup');
drink('cafe', 8, 5, 1, 'Café pasado', 'Drip coffee', 'De Chanchamayo. Oscuro y puntual.', 'From Chanchamayo. Dark and on time.', 'coffee_cup');
drink('jugo', 10, 16, .8, 'Jugo surtido', 'Mixed fruit juice', 'Papaya, piña, beterraga, zanahoria. El alcalde lo desayuna.', 'Papaya, pineapple, beetroot, carrot. The mayor has it for breakfast.', 'cup');
drink('limonada', 8, 7, .7, 'Limonada frozen', 'Frozen lemonade', 'Más hielo que limón, más limón que azúcar.', 'More ice than lime, more lime than sugar.', 'cup');
drink('inca_te', 6, 6, .8, 'Mate de coca', 'Coca tea', 'Para la altura. Aquí estamos a ochenta metros, pero uno nunca sabe.', 'For the altitude. We are at eighty metres, but you never know.', 'cup');
drink('chilcano', 22, 3, .3, 'Chilcano de pisco', 'Pisco chilcano', 'Pisco, ginger ale y la promesa de uno nomás.', 'Pisco, ginger ale and the promise of just one.', 'cup');
drink('cerveza', 9, 2, .2, 'Chela helada', 'Ice-cold beer', 'Se comparte con un solo vaso, según la tradición y contra la ciencia.', 'Shared from a single glass, by tradition and against science.', 'bottle_glass');
drink('suero', 7, 8, 1, 'Suero de naranja', 'Orange rehydration drink', 'Lo que toman los deportistas y los lunes.', 'What athletes drink, and Mondays.', 'bottle_a');
// ------------------------------------------------------------ to eat
food('pan', .5, 8, 'Pan francés', 'French roll', 'De la primera horneada. Cruje hasta de lejos.', 'From the first batch. You can hear it crunch from across the street.', 'ph:bun_a');
food('butifarra', 14, 35, 'Butifarra', 'Butifarra sandwich', 'Jamón del país, sarsa criolla y pan francés de verdad.', 'Country ham, onion relish and a proper French roll.', 'ph:bun_a');
food('chicharron', 16, 40, 'Pan con chicharrón', 'Pork belly roll', 'Con camote. Sin culpa hasta el mediodía.', 'With sweet potato. Guilt-free until noon.', 'ph:bun_b');
food('empanada', 8, 20, 'Empanada de carne', 'Beef empanada', 'Con limón encima, que es la mitad del secreto.', 'With lime on top, which is half the secret.', 'ph:croissant');
food('triple', 10, 22, 'Triple', 'Triple sandwich', 'Palta, tomate y huevo. Cuatro panes, tres argumentos.', 'Avocado, tomato and egg. Four slices, three arguments.', 'ph:bun_a');
food('tamal', 8, 24, 'Tamal criollo', 'Creole tamale', 'El único regalo que se desenvuelve con cuchara.', 'The only present you unwrap with a spoon.');
food('picarones', 12, 25, 'Picarones', 'Picarones', 'Zapallo, camote y miel de chancaca hasta los codos.', 'Squash, sweet potato and cane syrup down to your elbows.', 'ph:plate', .4);
food('anticuchos', 18, 38, 'Anticuchos', 'Beef heart skewers', 'Dos palitos, una papa y humo para toda la semana.', 'Two skewers, one potato and smoke for the whole week.');
food('ceviche', 38, 55, 'Ceviche del día', 'Ceviche of the day', 'De lenguado, con canchita. Nunca después de las cuatro.', 'Sole, with toasted corn. Never after four in the afternoon.', 'ph:plate', .3);
food('chaufa', 24, 50, 'Arroz chaufa', 'Chaufa fried rice', 'Una fuente. Dice «personal». Miente.', 'A platter. It says "for one". It lies.');
food('lomo', 34, 60, 'Lomo saltado', 'Lomo saltado', 'Carne, cebolla, tomate, papas fritas y arroz: dos guarniciones y ningún remordimiento.', 'Beef, onion, tomato, fries and rice: two sides and no remorse.');
food('aji_gallina', 28, 55, 'Ají de gallina', 'Ají de gallina', 'Amarillo, tibio, de domingo aunque sea martes.', 'Yellow, warm, Sunday food even on a Tuesday.');
food('causa', 16, 28, 'Causa limeña', 'Causa', 'Papa amarilla en su mejor momento.', 'Yellow potato at the height of its career.');
food('brasa', 22, 55, 'Cuarto de pollo a la brasa', 'Quarter roast chicken', 'Con papas, ensalada decorativa y todas las cremas.', 'With fries, a decorative salad and every sauce.');
food('papa_rellena', 9, 25, 'Papa rellena', 'Stuffed potato', 'Una papa que se comió otra comida.', 'A potato that swallowed another meal.');
food('papa_verde', 7, 21, 'Papa rellena con huacatay', 'Stuffed potato with huacatay', 'Verde fosforescente. Es la hierba, no la pila.', 'Fluorescent green. It’s the herb, not a battery.');
food('papa_amarilla', 7, 21, 'Papa rellena con ají amarillo', 'Stuffed potato with yellow chilli', 'Pica poquito, dijo alguien que ya no siente la lengua.', 'Only a little hot, said somebody who can’t feel their tongue.');
food('papa_roja', 7, 21, 'Papa rellena con rocoto', 'Stuffed potato with rocoto', 'Roja como semáforo, y nadie frena.', 'Red as a traffic light, and nobody brakes.');
food('papa_morada', 7, 21, 'Papa rellena con aceituna', 'Stuffed potato with purple olive', 'Crema de aceituna. Mancha la camisa con elegancia.', 'Olive cream. Stains your shirt with elegance.');
food('salchipapa', 14, 28, 'Salchipapa', 'Salchipapa', 'Obra maestra de dos ingredientes.', 'A two-ingredient masterpiece.');
food('hamburguesa', 20, 38, 'Hamburguesa de esquina', 'Corner burger', 'Con huevo, papitas al hilo y destino.', 'With egg, shoestring potatoes and destiny.', 'ph:bun_b');
food('pizza', 18, 32, 'Porción de pizza', 'Pizza slice', 'Con orégano y ají, como manda el barrio.', 'With oregano and chilli, as the neighbourhood demands.');
food('makis', 36, 45, 'Makis acevichados', 'Acevichado rolls', 'Japón pasó por Lima y se quedó a almorzar.', 'Japan passed through Lima and stayed for lunch.');
food('ensalada', 19, 26, 'Ensalada de quinua', 'Quinoa salad', 'Cinco mil años de historia y un aderezo de maracuyá.', 'Five thousand years of history and a passion fruit dressing.', 'ph:bowl_wood', .3);
food('galletas', 3, 7, 'Galletas de vainilla', 'Vanilla biscuits', 'Seis unidades. Siempre hay una rota.', 'Six in a pack. One is always broken.', 'ph:can_milk');
food('chifles', 5, 9, 'Chifles', 'Plantain chips', 'De Piura, saladitos, peligrosos en grupo.', 'From Piura, salty, dangerous in groups.', 'ph:can_milk');
food('churro', 4, 10, 'Churro con manjar', 'Churro with caramel', 'Azúcar en la casaca por tres días.', 'Sugar on your jacket for three days.', 'ph:bun_a', .2);
food('helado', 9, 12, 'Helado de lúcuma', 'Lúcuma ice cream', 'Explicarle la lúcuma a un turista toma una tarde.', 'Explaining lúcuma to a tourist takes an afternoon.', 'cup', .3);
food('alfajor', 5, 9, 'Alfajor', 'Alfajor', 'Polvo, manjar y silencio.', 'Powder, caramel and silence.', 'ph:cake_carrot');
food('suspiro', 12, 14, 'Suspiro a la limeña', 'Suspiro', 'Tan dulce que hay que sentarse.', 'So sweet you have to sit down.', 'cup');
food('keke', 6, 14, 'Tajada de keke', 'Slice of cake', 'De naranja, de la abuela de alguien.', 'Orange cake, by somebody’s grandmother.', 'ph:cake_carrot');
food('platano', 1, 6, 'Plátano de seda', 'Banana', 'Viene con su propio empaque.', 'Comes with its own packaging.', 'ph:banana', .1);
food('mango', 4, 10, 'Mango', 'Mango', 'Se come sobre el lavadero.', 'To be eaten over the sink.', 'ph:kiwi');
food('pan_palta', 5, 18, 'Pan con palta', 'Roll with avocado', 'Con su sal y su limón. El desayuno más peleado de la esquina.', 'With salt and lime. The most fought-over breakfast on the corner.', 'ph:bun_a', .2);
food('marciano', 3, 6, 'Marciano de maracuyá', 'Passion fruit ice pop', 'Hielo de fruta en bolsita. No vino de Marte, vino de la refri.', 'Fruit ice in a little bag. Not from Mars, from the freezer.', 'cup', .4);
food('pan_bolsa', 3, 14, 'Bolsita de pan francés', 'Small bag of French rolls', 'Cuatro panes. A la casa llegan tres.', 'Four rolls. Three make it home.', 'ph:bun_a');
food('chancay', 4, 16, 'Pan chancay con queso', 'Chancay bun with cheese', 'Dulce por fuera, salado por dentro: como mi tía.', 'Sweet outside, salty inside: like my aunt.', 'ph:bun_b');
food('pescado_frito', 15, 45, 'Pescado frito', 'Fried fish', 'Frito. No friendo. Hay una diferencia y te la van a gritar.', 'Fried. Not frying. There is a difference and it will be shouted at you.');
food('palta', 3, 9, 'Palta fuerte', 'Fuerte avocado', 'No la aprietes. La casera te está mirando.', 'Do not squeeze it. The stallholder is watching.', 'ph:avocado');
// ------------------------------------------------------------ medicine and protection
thing('venditas', 'med', 6, 'Venditas', 'Plasters', 'Con dibujos de llamas. Curan igual.', 'With llamas on them. They work all the same.', { hp: 18, model: 'ph:medical_tape' });
thing('pastilla', 'med', 9, 'Neblinol antigripal', 'Neblinol cold tablets', 'Para la garúa que se mete al pecho.', 'For the drizzle that settles in your chest.', { hp: 12, stamina: .3, model: 'ph:medical_tape' });
thing('botiquin', 'med', 45, 'Botiquín', 'First-aid kit', 'Gasa, alcohol, esparadrapo y paciencia.', 'Gauze, alcohol, tape and patience.', { hp: 100, model: 'ph:medical_box' });
thing('chaleco', 'armor', 480, 'Chaleco reforzado', 'Reinforced vest', 'Pesa como una mala decisión y evita varias.', 'Weighs as much as a bad decision and prevents a few.', { armor: 100 });
// ------------------------------------------------------------ useful things
thing('linterna', 'tool', 35, 'Linterna', 'Torch', 'Para apagones, túneles y buscar llaves.', 'For blackouts, tunnels and lost keys.', { model: 'flashlight', stack: 1 });
thing('kit_auto', 'tool', 60, 'Kit de auxilio', 'Roadside kit', 'Parches, cinta y alambre: media mecánica nacional. Repara el vehículo a medias.', 'Patches, tape and wire: half of national engineering. Partly repairs your vehicle.', { model: 'ph:toolbox' });
thing('spray', 'tool', 18, 'Lata de pintura', 'Spray can', 'Amarillo ají. Úsala sobre algo tuyo.', 'Chilli yellow. Use it on something you own.', { model: 'spray_can' });
thing('cizalla', 'tool', 90, 'Cizalla', 'Bolt cutter', 'Abre candados y malos entendidos.', 'Opens padlocks and misunderstandings.', { model: 'ph:bolt_cutter', stack: 1 });
thing('caña', 'sport', 180, 'Caña de pescar', 'Fishing rod', 'De segunda mano. La primera mano pescó un paraguas.', 'Second-hand. The first hand caught an umbrella.', { stack: 1 });
thing('carnada', 'bait', 6, 'Muy muy (carnada)', 'Mole crabs (bait)', 'Una docena de bichos de orilla. Al pejerrey le encantan.', 'A dozen critters from the shoreline. Silversides love them.');
thing('carnada_fina', 'bait', 16, 'Carnada de lorna', 'Croaker strips (bait)', 'Para peces con pretensiones.', 'For fish with pretensions.');
thing('pelota', 'sport', 45, 'Pelota de fútbol', 'Football', 'Trae partido incluido: siempre aparece gente.', 'Match included: people always turn up.', { model: 'football', stack: 1 });
thing('cometa', 'sport', 20, 'Cometa de papel', 'Paper kite', 'Caña, papel e hilo pabilo. El viento va por tu cuenta.', 'Cane, paper and twine. Wind not included.', { stack: 1 });
thing('anchovetas', 'misc', 4, 'Lata de anchovetas', 'Tin of anchovies', 'Olor a mar, abrefácil y mala reputación.', 'Smells of the sea, ring-pull, bad reputation.', { model: 'ph:can_sardines' });
thing('atun', 'misc', 5.5, 'Lata de atún', 'Tin of tuna', 'Un gato te está mirando ahora mismo.', 'A cat is looking at you right now.', { model: 'ph:can_tuna' });
thing('croquetas', 'misc', 12, 'Croquetas para gato', 'Cat biscuits', 'Sabor pescado. Los gatos lo discuten.', 'Fish flavour. Cats dispute this.', { model: 'ph:can_sardines' });
thing('vela', 'misc', 2, 'Vela misionera', 'Household candle', 'Para apagones y promesas.', 'For blackouts and promises.', { model: 'ph:candle_single' });
thing('recuerdo', 'gift', 15, 'Llavero de cometa', 'Kite keyring', 'Hecho en Miraflores por alguien que vive en Comas.', 'Made in Miraflores by someone who lives in Comas.');
thing('retablo', 'gift', 85, 'Retablo pequeño', 'Small retablo', 'Un parque entero en una caja: gatos, heladero y pareja discutiendo.', 'A whole park in a box: cats, ice cream man and a couple arguing.');
thing('postal_huaca', 'gift', 4, 'Postal de la huaca', 'Postcard of the huaca', 'Mil quinientos años sin remodelar.', 'Fifteen hundred years without a refurbishment.', { model: 'ph:postcards' });
thing('flores', 'gift', 22, 'Ramo de cartuchos', 'Bunch of calla lilies', 'Para pedir perdón antes de saber por qué.', 'To apologise before you know what for.', { model: 'ph:vase_ceramic_a' });
thing('ajedrez_libro', 'misc', 28, 'Libreta de partidas', 'Chess notebook', 'Alguien anotó aquí 212 derrotas y una tabla.', 'Someone recorded 212 defeats and one draw in here.', { model: 'ph:notebook_closed', stack: 1 });
// things that only the story hands out
const quest = (id: string, es: string, en: string, de: string, dn: string, model?: string) => thing(id, 'quest', 0, es, en, de, dn, { model, stack: 1 });
quest('tarjeta_303', 'Tarjeta 303', 'Card 303', 'La tarjeta de la habitación equivocada. O la correcta.', 'The card of the wrong room. Or the right one.');
quest('foto_beto', 'Foto de Beto', 'Photo of Beto', 'Sonríe como si debiera plata. Debe plata.', 'He smiles like a man who owes money. He owes money.', 'ph:postcards');
quest('planos', 'Copia de los planos', 'Copy of the plans', 'El acantilado, rebanado como un pan de molde.', 'The cliff, sliced like a loaf of bread.', 'ph:papers_loose');
quest('dentadura', 'Dentadura ajena', 'Somebody’s dentures', 'Estaba en objetos perdidos, entre tres paraguas. El del cine insistió.', 'It was in lost property, between three umbrellas. The man at the cinema insisted.');
quest('llaves_faro', 'Llaves del faro', 'Lighthouse keys', 'Pesan. Todo lo que cuida un faro pesa.', 'Heavy. Everything that looks after a lighthouse is heavy.');
for (const b of BOOKS) def('libro_' + b.id, 'book', b.price, b.title, T(`${b.by}. ${b.pages} páginas.`, `${b.by}. ${b.pages} pages.`), { model: 'ph:notebook_closed', text: b.text, stack: 1 });

/** what each kind of shop has on the counter */
export const STOCK: Record<string, string[]> = {
  ceviche: ['ceviche', 'causa', 'chicha', 'cerveza', 'limonada'], chifa: ['chaufa', 'gaseosa', 'inca_te'], pollo: ['brasa', 'chicha', 'gaseosa', 'ensalada'], criollo: ['lomo', 'aji_gallina', 'anticuchos', 'causa', 'picarones', 'suspiro', 'chicha'], grill: ['anticuchos', 'hamburguesa', 'ensalada', 'cerveza'], italian: ['pizza', 'ensalada', 'limonada'], burger: ['hamburguesa', 'salchipapa', 'gaseosa'], nikkei: ['makis', 'ceviche', 'limonada'],
  sandwich: ['butifarra', 'chicharron', 'triple', 'jugo', 'cafe'], mexican: ['hamburguesa', 'salchipapa', 'cerveza', 'limonada'], veggie: ['ensalada', 'jugo', 'causa'], world: ['ensalada', 'pizza', 'chilcano', 'agua'], regional: ['chicharron', 'tamal', 'chicha', 'papa_rellena', 'picarones'], breakfast: ['chicharron', 'tamal', 'jugo', 'cafe'],
  cafe: ['cafe', 'keke', 'alfajor', 'triple', 'empanada', 'agua'], bakery: ['empanada', 'keke', 'alfajor', 'triple', 'galletas', 'cafe'], icecream: ['helado', 'churro', 'agua'], juice: ['jugo', 'limonada', 'triple', 'agua'], bar: ['chilcano', 'cerveza', 'salchipapa', 'limonada', 'agua'], club: ['chilcano', 'cerveza', 'agua'], liquor: ['cerveza', 'gaseosa', 'chifles', 'galletas', 'agua'],
  convenience: ['agua', 'gaseosa', 'galletas', 'chifles', 'empanada', 'pan', 'atun', 'anchovetas', 'vela', 'venditas', 'linterna', 'carnada'], supermarket: ['agua', 'gaseosa', 'suero', 'galletas', 'chifles', 'platano', 'palta', 'mango', 'atun', 'croquetas', 'vela', 'venditas', 'botiquin', 'linterna', 'pelota'], market: ['palta', 'platano', 'mango', 'tamal', 'papa_rellena', 'jugo', 'pan', 'atun', 'anchovetas', 'carnada', 'carnada_fina', 'flores', 'vela'], mall: ['agua', 'cafe', 'helado', 'recuerdo'], greengrocer: ['palta', 'platano', 'mango', 'jugo'], butcher: ['anticuchos', 'butifarra'],
  pharmacy: ['venditas', 'pastilla', 'botiquin', 'suero', 'agua'], clinic: ['pastilla', 'botiquin', 'suero'], dentist: ['pastilla'], vet: ['croquetas', 'atun'], optician: ['linterna'], pets: ['croquetas', 'atun'],
  sports: ['pelota', 'suero', 'cometa'], books: BOOKS.map(b => 'libro_' + b.id), stationery: ['cometa', 'libro_neblina', 'postal_huaca', 'spray'], gifts: ['recuerdo', 'retablo', 'postal_huaca', 'cometa'], gallery: ['retablo', 'postal_huaca'], homeware: ['vela', 'linterna'], furniture: ['vela'], hardware: ['linterna', 'kit_auto', 'spray', 'cizalla', 'vela'], electronics: ['linterna'], telecom: ['linterna'], florist: ['flores'], autoparts: ['kit_auto', 'linterna'], tyres: ['kit_auto'], moto: ['kit_auto'], garage: ['kit_auto'], fuel: ['agua', 'gaseosa', 'chifles', 'galletas', 'cafe', 'kit_auto', 'linterna'],
  hotel: ['agua', 'cafe', 'postal_huaca'], hostel: ['agua', 'cafe', 'postal_huaca'], guesthouse: ['agua', 'cafe', 'postal_huaca'], cinema: ['gaseosa', 'chifles', 'helado'], theatre: ['agua', 'alfajor'], museum: ['postal_huaca', 'recuerdo', 'libro_huaca'], community: ['agua'],
};
/** weapons and tools that combat knows, sold where one would really find them */
export const ARMS: Record<string, string[]> = { sports: ['bat'], hardware: ['crowbar', 'machete'] };
