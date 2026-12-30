// Spanish first throughout. Dialogue references are the desktop block name
// (without mNN_) followed by the line indices, in playback order. Shots that
// need a glider, a custom interior or a boat become clues at public lookouts,
// doors and kerbs. Maca stays in the player's hands throughout.
import {generator} from './locations.mjs'
const Teo=1, Katy=2, Rolando=3, Tello=4, Renzo=5, Zoila=6, Wili=7, Chato=9, Elvira=10, Beto=11, Noemi=12
const Lucho=7, Nena=10, Anselmo=5, Hilario=7, Cusi=11, Valet=5, Inga=5, Hernando=7

const chapter=(title,brief,reward,...steps)=>({title,brief,reward,steps})
const use=(site,objective,button,speech,actor,radius=4)=>({kind:'use',site,objective,button,speech,actor,radius})
const talk=(site,objective,speech,actor,radius)=>use(site,objective,'Hablar|Talk',speech,actor,radius)
const stop=(site,objective,speech,radius=14,actor)=>({kind:'stop',site,objective,speech,radius,actor})
const drive=(site,objective,speech,radius=24)=>({kind:'drive',site,objective,speech,radius})
const foot=(site,objective,speech,radius=6,actor)=>({kind:'foot',site,objective,speech,radius,actor})
const board=(site,speech)=>({kind:'board',site,objective:'Sube al auto|Get in the car',speech})
// A named point refers to places.json. Arrays without coordinates relabel
// an existing point. Exact coordinates mark other points on the same map.
const at=(name,x,z)=>({name,x,z})
const by=(site,name)=>({site,name})
const cab=by('wili_taxi','Viejito')
const para=by('para_kerb','Parapuerto')
const launch=by('para_ramp','Parapuerto')
const wash=by('wash_kerb','Car Wash El Chato')
const shop=by('bodega','Bodega Doña Elvira')
const shopStop=by('bodega_kerb','Bodega Doña Elvira')
const pier=by('pier_kerb','Muelle')
const faro=by('faro_door','Faro La Marina')
const faroStop=by('faro_kerb','Faro La Marina')
const market=by('market','Mercado')
const marea=by('marea','Parque del Amor')
const parkStop=by('marea_kerb','Parque del Amor')
const plaza=by('plaza_kerb','Centro comercial|Shopping centre')
const tower=by('tower_kerb','Torre Farallón')
const towerDoor=at('Torre Farallón',-119.5,1023.6)
// The route target needs to be over the bridge lane instead of the road below.
const bridge=at('Puente Villena',-752.6,673)
const escape=at('Costa Verde',-1581,157)
const drain=by('drain_gate','Farallón')
const highway=by('drain_g2','Circuito de Playas')
const beach=by('beach_kerb','Playa La Estrella')
const radio=by('radio','Radio Neblina')
const elvira=by('ferreteria','Doña Elvira')
const lookout=by('para_landing','Malecón Cisneros')

export function campaign(justice=false) {
  return [
    chapter('Cuarenta sonrisas|Forty Smiles',
      'La última carrera de la noche|The last fare of the night',20,
      use(by('wili','Don Wili'),'Pide tu emoliente|Order your emoliente','Pedir|Order','intro 3 4 5 6',Wili),
      use(at('Milka',-162.4,-48.2),'Despierta a la gata junto al taxi|Wake the cat by the taxi','Milka','milka 0 2','cat',3.7),
      board(cab),
      stop(by('m01_rolando','Rolando'),'Recoge a Rolando|Pick up Rolando','rolando 0 1 2',13,Rolando),
      drive(at('Malecón Balta',-339,181),'Lleva a Rolando por Balta|Take Rolando via Balta','ride1 0 1'),
      drive(at('Calle Madrid',-621,214),'Sigue por Madrid|Continue via Madrid','ride1 5 6 7 8',29),
      drive(para,'Llévalo al parapuerto|Take him to the launch site','bulletin 0 1',34),
      stop(para,'Deja bajar a Rolando|Let Rolando out','ride2 1 2'),
      drive(at('Bajada Balta',-485,380),'Baja a la Costa Verde|Take the road down to the coast','down 0',27),
      stop(beach,'Detente junto a la playa|Pull up by the beach','down 2'),
      foot(by('tello0','Capitana Tello'),'Acércate al cordón policial|Approach the police line',undefined,6,Tello),
    ),

    chapter('La vela roja|The Red Wing',
      'La vela de Beto apareció en el mar|Beto’s wing washed ashore',26,
      talk(by('tello0','Capitana Tello'),'Pregunta por Beto|Ask about Beto','tello 1 3 4',Tello),
      use(by('sail','Arnés|Harness'),'Revisa el arnés|Check the harness','Examinar|Examine','buckles 0'),
      use(by('helmet','Casco|Helmet'),'Examina el casco|Inspect the helmet','Examinar|Examine','helmet 0'),
      use(by('prints','Huellas|Footprints'),'Sigue las huellas|Follow the footprints','Comparar|Compare','prints 0 / alive 0'),
      talk(by('cusi','Sereno Cusi'),'Distrae al sereno|Distract the guard','trick_board 0 1',Cusi),
      use(by('evidence','Evidencia|Evidence'),'Lee la etiqueta del variómetro|Read the variometer label','Leer|Read','vario 0 1'),
      talk(by('crowd0','Capitana Tello'),'Cuéntale a Tello lo que viste|Tell Tello what you saw','farewell 0 1 2 4',Tello),
    ),

    chapter('Cuarenta y dos Teos|Forty-two Teos',
      'El dueño del variómetro|The owner of the variometer',38,
      stop(para,'Busca al piloto en el parapuerto|Look for the pilot at the launch site'),
      foot(by('para_walk','Parapuerto'),'Escucha la oferta del piloto|Listen to the pilot’s pitch','pitch 2 3 4',8,Teo),
      use(by('para_pilot','Teo Zárate'),'Muéstrale el variómetro|Show Teo the variometer','Mostrar|Show','meet 0 1 2 3 4 5',Teo),
      talk(by('para_kiosk','Teo Zárate'),'No dejes que Teo se vaya|Catch Teo by the kiosk','meet 6 7 8 9 10',Teo),
      board(para,'tail_start 0'),
      drive(at('Av. José Pardo',-981,-262),'Sigue a Teo por Pardo|Follow Teo along Pardo','tail_mid 0',33),
      stop(wash,'Estaciona en la calle Piura|Park on Calle Piura','tail_mid 1'),
      use(by('wash','El Chato'),'Escucha a escondidas|Listen in on Chato','Escuchar|Listen','wash 3 4',Chato,6),
      talk(by('wash_yard','Teo Zárate'),'Pídele a Teo la ruta de Beto|Ask Teo for Beto’s route','caught 5 6 7 8',Teo),
    ),

    chapter('Novecientas una|Nine Hundred and One',
      'Reconstruye el último vuelo de Beto|Trace Beto’s last flight',32,
      stop(para,'Vuelve al malecón con Teo|Take Teo back to the cliffs'),
      talk(launch,'Pide a Teo un vuelo de prueba|Ask Teo for a test flight','rules 0',Teo),
      use(by('para_pilot','Variómetro|Variometer'),'Traza los giros de Beto|Plot Beto’s turns','Trazar|Plot','track 0 1'),
      use(by('para_client','Acantilado|Cliff'),'Busca la puerta en la ladera|Find the door in the cliff','Enfocar|Focus','trucks 0 1'),
      use(by('para_kiosk','Cisternas|Tankers'),'Fotografía los camiones|Photograph the trucks','Foto|Photo','trucks 2 3 4'),
      foot(by('para_walk','Parapuerto'),'Aléjate del borde|Leave the cliff edge','seen 0 1 2'),
      talk(lookout,'Recibe a Teo al aterrizar|Meet Teo after landing','landed 0 1 4',Teo),
    ),

    chapter('Fiado|On Credit',
      'Tres encargos para Doña Elvira|Three errands for Doña Elvira',60,
      stop(shopStop,'Ve a la bodega de Doña Elvira|Drive to Doña Elvira’s shop'),
      talk(shop,'Pregunta quién paga las cisternas|Ask who pays for the tankers','elvira 5 6',Elvira),
      use(elvira,'Carga el balón de gas|Load the gas cylinder','Cargar|Load','elvira 8 9 10'),
      stop(by('zoila_kerb','Señora Zoila'),'Lleva el gas a Zoila|Take the gas to Zoila'),
      talk(by('zoila','Señora Zoila'),'Deja el balón con Zoila|Hand Zoila the cylinder','zoila 1 2',Zoila,5),
      board(by('zoila_kerb','Taxi'),'call2 0'),
      stop(by('dentist_kerb','Dr. Inga'),'Ve al consultorio del dentista|Drive to the dentist’s office'),
      use(by('dentist','Dr. Inga'),'Cobra la deuda del dentista|Collect the dentist’s debt','Cobrar|Collect','paredes_shame 0 1',Inga),
      board(by('dentist_kerb','Taxi'),'call3 0'),
      stop(by('picanteria_kerb','Don Lucho'),'Recoge a Lucho en la picantería|Pick up Lucho at the picantería','lucho 0 1 2',15,Lucho),
      drive(at('Av. Pardo',-896,-260),'Lleva a Lucho por Pardo|Take Lucho along Pardo','lucho_ride 1 2 3',35),
      stop(shopStop,'Deja a Lucho en la bodega|Drop Lucho at the shop'),
      talk(shop,'Averigua quién paga|Find out who pays','paid 0',Elvira),
    ),

    chapter('Cuarto 304|Room 304',
      'Hostel La Esquina, frente al parque|Hostel La Esquina, opposite the park',38,
      stop(by('hostel_kerb','Hostel La Esquina'),'Estaciona frente al hostal|Park by the hostel'),
      talk(by('hostel','Katy'),'Pregunta por el cuarto 304|Ask for Room 304','desk 0 1 2',Katy),
      use(by('hostel','Cuarto 304|Room 304'),'Revisa las fotos del cuarto 304|Study the photos from Room 304','Revisar|Inspect','wall 0 / badge 0'),
      use(by('hostel','Equipaje|Luggage'),'Busca en las cosas de Beto|Search Beto’s belongings','Buscar|Search','receipt 0 / notebook 0 1'),
      foot(by('m01_rolando','Av. Diagonal'),'Sal del hostal sin que te vean|Slip away from the hostel','intruders 0 1 2'),
      foot(by('wili_front','Parque Kennedy'),'Pierde a los guardias en el parque|Lose the guards in the park',undefined,9),
      use(by('roof_end','Teo'),'Pregunta a Teo por Noemí|Ask Teo about Noemí','Llamar|Call','safe 2 3'),
    ),

    chapter('Lavado completo|Full Wash',
      'Cera, aspirado y una mirada a la maletera|Wax, vacuum and a peek in the trunk',65,
      stop(wash,'Encuentra a Teo en el lavado|Meet Teo at the car wash'),
      talk(by('wash','Chato Medina'),'Escucha la propuesta de Chato|Hear Chato’s proposal','debt 4 5',Chato),
      stop(pier,'Lleva a Teo al muelle|Take Teo to the pier','debt 6'),
      talk(by('pier_valet','Valet'),'Acompaña a Teo al valet|Join Teo at the valet stand','valet 0 / valet_bluff 0 1 2',Valet),
      use(by('pier_gate','Teo'),'Cubre a Teo mientras toma la camioneta|Cover Teo as he takes the SUV','Vigilar|Keep watch','driving 0 1 2',Teo),
      board(pier,'driving 3 4'),
      stop(wash,'Llega al lavado antes que Teo|Beat Teo back to the car wash'),
      use(by('wash_yard','Camioneta|SUV'),'Abre la maletera|Open the trunk','Abrir|Open','boot 1 3'),
      talk(by('wash','Teo'),'Pregunta por las muestras|Ask about the samples','boot 4 5 6 7',Teo),
    ),

    chapter('La gata del parque|The Park Cat',
      'Doce soles en un collar antipulgas|Twelve soles for a flea collar',28,
      stop(by('roof_kerb','Parque Kennedy'),'Vuelve al Parque Kennedy|Return to Parque Kennedy'),
      talk(by('shelter','Señora Nena'),'Pregunta por la gata del collar|Ask about the cat with a collar','nena 0 1 2',Nena),
      foot(by('chess1','Ajedrez|Chess tables'),'Busca a Milka en el parque|Look for Milka in the park','search 0 1',6,'dog'),
      foot(by('chess2','Milka'),'Sigue el cascabel|Follow the bell','found 0 1',5,'cat'),
      foot(by('kennedy','Milka'),'Sigue a Milka hasta la iglesia|Follow Milka to the church',undefined,7,'cat'),
      talk(at('Padre Anselmo',-79.65,8.58),'Habla con el padre Anselmo|Speak to Father Anselmo','father 1 2 3',Anselmo),
      use(at('Milka',-74,4),'Quita el cascabel de Milka|Unclip Milka’s bell','Abrir|Open','card 0 1','cat',3.1),
      use(by('chess4','Teo'),'Revisa la memoria del collar|Check the card from the collar','Ver fotos|View photos','photos 2 3 4',Teo),
    ),

    chapter('Luz de guardia|Light on Duty',
      'Faro La Marina, cerrado desde 1999|La Marina lighthouse, closed since 1999',36,
      stop(faroStop,'Ve al faro con Teo|Take Teo to the lighthouse'),
      talk(faro,'Pregunta por Beto al farero|Ask the keeper about Beto','hilario 3 4 / top 0',Hilario),
      use(at('Cisterna|Tanker',-1245,260),'Fotografía la placa|Photograph the license plate','Foto|Photo','shot_plate 0'),
      use(at('Vigilancia|Lookout',-1235,272),'Enfoca al hombre del portón|Focus on the man by the gate','Foto|Photo','shot_man 0'),
      use(at('Bombas|Pumps',-1216,264),'Cuenta las bombas azules|Count the blue pumps','Foto|Photo','shot_pumps 0'),
      use(faro,'Recoge la nota de Beto|Collect Beto’s note','Leer|Read','belly 1 2 3',Hilario),
      foot(at('Malecón Cisneros',-1209,236),'Sal por detrás del faro|Slip out behind the lighthouse','alarm 0 1 2',7),
      board(faroStop,'riddle 1'),
    ),

    chapter('La ingeniera|The Engineer',
      'Donde los ladrillos parecen libros|Where the bricks look like books',44,
      stop(by('huaca_kerb','Huaca Pucllana'),'Busca los adobes de la huaca|Find the adobe walls at the huaca'),
      talk(by('huaca_door','Noemí Arrieta'),'Encuentra a Noemí Arrieta|Find Noemí Arrieta','noemi 0 1 2',Noemi),
      use(by('huaca_door','Noemí Arrieta'),'Muéstrale las muestras|Show her the samples','Mostrar|Show','noemi 4 5',Noemi),
      talk(by('huaca_exit','Noemí Arrieta'),'Averigua qué es el Escenario Cuatro|Ask about Scenario Four','noemi 8',Noemi,6),
      foot(at('Calle General Borgoño',-504,-1079),'Saca a Noemí por la salida sur|Get Noemí out the south exit','noemi 9 10 / lights 0 1 2',8),
      board(by('huaca_kerb','Taxi'),'chase 0 1'),
      stop(shopStop,'Lleva a Noemí donde Elvira|Get Noemí to Elvira’s shop','drive 0'),
      talk(shop,'Pregunta cómo abrir el disco|Ask how to open the drive','drive 1 2 3',Noemi),
    ),

    chapter('Dos kilos de palta|Two Kilos of Avocado',
      'Para hoy, no para mañana|For today, not for tomorrow',45,
      talk(shop,'Toma el pedido de Doña Elvira|Take Doña Elvira’s order','order 0 2',Elvira),
      stop(by('market_kerb','Mercado'),'Ve al mercado|Drive to the market'),
      talk(by('market','Puesto 41|Stall 41'),'Pide dos kilos de palta|Ask for two kilos of avocado','stall 1 2 3',8),
      foot(at('Mercado',320,-402),'Pierde a los dos vigilantes|Shake the two lookouts','shake 0 1',6),
      foot(at('Mercado',339,-345),'Corre a la otra esquina|Run to the other corner',undefined,7),
      use(market,'Vuelve por tu vuelto|Go back for your change','Recoger|Collect','change 0 1 2',8),
      stop(shopStop,'Regresa a la bodega|Return to the shop'),
      use(shop,'Mira quién se esconde arriba|See who’s hiding upstairs','Llamar|Knock','beto 0 / hug 0 1 / yell 0 1',Beto),
      talk(elvira,'Pide una explicación a Elvira|Ask Elvira for an explanation','why 0 1 2',Elvira),
      talk(shop,'Pregunta a Beto por el disco|Ask Beto about the drive','why 5 6 7 9 10',Beto),
    ),

    chapter('Función de medianoche|Late Show',
      'Un disco perdido y una novia inventada|A lost drive and an imaginary bride',48,
      stop(plaza,'Ve al cine del centro comercial|Drive to the cinema at the shopping centre'),
      talk(at('Teo',-168,1088),'Repasa el plan con Teo|Go over the plan with Teo','plan 0 1 2',Teo,5),
      foot(at('El cine|The cinema',-179,1076),'Deja que Teo distraiga al guardia|Let Teo distract the guard','show 0 / show_end 1'),
      use(at('Objetos perdidos|Lost property',-193,1073),'Pregunta por el disco negro|Ask for the black drive','Preguntar|Ask','clerk 1 2 4',5),
      use(at('Control',-204,1089),'Escucha al equipo de seguridad|Listen to the security team','Escuchar|Listen','control 0 1 2'),
      use(at('Control',-204,1089),'Recupera el disco y la dentadura|Take the drive and the dentures','Recoger|Collect','caught 0 1 2'),
      foot(at('Malecón de la Reserva',-173,1076),'Corre al malecón|Run to the esplanade',undefined,8),
      board(plaza,'getaway 0 1 2'),
    ),

    chapter('Piso quince|Fifteenth Floor',
      'Nadie mira a los que limpian|Nobody looks at the people who clean',52,
      stop(tower,'Ve a la torre de Farallón|Drive to Farallón Tower'),
      talk(at('Noemí',-118.9,1019.6),'Recoge la tarjeta de limpieza|Get the cleaning crew’s pass','plan 0 1 2',Noemi),
      use(towerDoor,'Pasa el control de la torre|Get past tower security','Entrar|Enter','lobby 0 1 2',5),
      use(towerDoor,'Busca la llave en el piso 15|Find the key on floor 15','Buscar|Search','key 0 / renzo 0 1'),
      talk(towerDoor,'Enfrenta a Renzo Balarezo|Confront Renzo Balarezo','renzo 4 5 6',Renzo),
      foot(at('Av. José Larco',-115.6,1042.2),'Sal por la entrada de servicio|Escape through the service exit','done 0 1 / roof 0 1 2',6),
      drive(bridge,'Sigue a Teo por el malecón|Follow Teo along the cliffs','helicopter 0 1 2 3',29),
      stop(para,'Espera a Teo en el parapuerto|Wait for Teo at the launch site','landed 0 1'),
    ),

    chapter('Flagrancia|In the Act',
      'La capitana, un puente y una blusa nueva|A captain, a bridge and a new blouse',38,
      stop(bridge,'Cita a Tello en el puente Villena|Meet Tello on Villena Bridge'),
      talk(bridge,'Habla con la capitana|Speak to the captain','tello 0 1 2 3',Tello,5),
      use(bridge,'Entrega a Tello el informe firmado|Give Tello the signed report','Entregar|Hand over','tello 5',Tello,5),
      foot(at('Puente Villena',-756,665),'Busca refugio tras el auto|Take cover behind the car','ambush 0 1 2',6),
      foot(at('Malecón Cisneros',-767,636),'Corre al extremo del puente|Run to the end of the bridge','fight 0 1 2',9),
      talk(marea,'Reagrúpate con Tello en el parque|Regroup with Tello in the park','badges 0 1 2 3',Tello),
    ),

    chapter('Debajo|Underneath',
      'La puerta al pie del acantilado|The door at the foot of the cliff',64,
      stop(pier,'Encuentra a Beto en el muelle|Meet Beto at the pier'),
      talk(by('pier_gate','Beto'),'Decide quién va a las bombas|Decide who goes to the pumps','pier 1 2 3 4 5',Beto),
      board(pier,'sea 0 1'),
      stop(highway,'Busca el portón en la Costa Verde|Find the gate on the coast road','tunnel 0 1 2',15),
      use(by('drain_pumps','Bombas|Pumps'),'Revisa las bombas junto al portón|Check the pumps by the gate','Examinar|Examine','charges 0 1 2 3'),
      use(by('drain_truck1','Beto'),'Graba a Zubiate con Beto|Record Zubiate with Beto','Grabar|Record','record 1 2 3',Beto),
      foot(by('drain_truck2','Salida|Exit'),'¡Corre al portón!|Run for the gate!','run 0 1 2',5),
      use(drain,'Agarra la cámara de Beto|Grab Beto’s camera','Agarrar|Grab','gate 0 1 2 4',Beto,5),
      board(highway,'after 0 1 2 3'),
    ),

    chapter('Al aire|On the Air',
      'Entonces díganselo a Lima|Then tell Lima',55,
      stop(shopStop,'Lleva la grabación a la bodega|Take the recording to the shop'),
      use(shop,'Muestra la grabación a Tello|Show Tello the recording','Mostrar|Show','council 0 2',Elvira),
      board(shopStop,'council 3 4 / ride 2 3'),
      stop(by('radio_kerb','Radio Neblina'),'Ve a Radio Neblina|Drive to Radio Neblina'),
      use(radio,'Devuelve la dentadura a Hernando|Return Hernando’s dentures','Devolver|Return','teeth 0 1 2',Hernando),
      talk(radio,'Pide interrumpir la programación|Ask to interrupt the broadcast','studio 0 1 2 / cut 0',Hernando),
      use(at('Generador|Generator',...generator),'Ayuda a Teo con el generador|Help Teo start the generator','Arrancar|Start','cut 1 / generator 1 2',Teo),
      use(radio,'Habla por el micrófono|Speak into the microphone','Al aire|Go live','air 3 4',Hernando),
      use(radio,'Pide que evacúen el parque|Tell everyone to leave the park','Avisar|Warn Lima','air 5 6'),
    ),

    chapter('La noche de la garúa|The Night of the Garúa',
      'Saca a todos del parque|Get everybody out of the park',80,
      stop(parkStop,'Corre al Parque del Amor|Hurry to Parque del Amor'),
      talk(at('Capitana Tello',-807,594),'Coordina la evacuación con Tello|Plan the evacuation with Tello','cordon 1 2',Tello),
      use(at('Boda|Wedding',-834,598),'Interrumpe la sesión de fotos|Interrupt the wedding photos','Avisar|Warn','wedding 0 1 2 3',2),
      talk(at('Bancas|Benches',-840,615),'Ofrece el brazo al señor|Offer the gentleman your arm','elders 0 1 2',7),
      foot(at('Malecón Cisneros',-805,606),'Acompáñalo hasta la pista|Walk him to the road','elder_walk 2',6),
      talk(at('Vecino|Neighbor',-819,626),'Avisa al señor de los audífonos|Warn the man in headphones','listener 0 1 2',3),
      use(marea,'Ayuda a Don Wili con su carrito|Help Don Wili with his cart','Empujar|Push','wili 0 1 2',Wili),
      foot(at('Salida|Exit',-812,592),'Lleva el carrito hasta la salida|Get the cart to the exit','wili_walk 2',6),
      use(at('Teo',-825,581),'Llama a los últimos rezagados|Call out to the last stragglers','Avisar|Warn','megaphone 0 / crack 0',Teo),
      use(at('Combis|Minibuses',-803,600),'Despacha la última combi|Send off the last minibus','Salir|Depart','combis 0 / slap 0 / empty 0 1 2',1),
    ),

    chapter('Farallón',
      'Queda uno|There’s one left',100,
      board(parkStop,'down 3 4'),
      drive(at('Bajada Balta',-567,491),'Baja por Balta hacia el portón|Take Balta down to the gate','gate 0 1',28),
      drive(by('drain_lamp','Farallón'),'Cruza el control de Farallón|Pass the Farallón checkpoint','door 0 / desert 0 1 2',21),
      stop(highway,'Frena junto a las bombas|Brake beside the pumps',undefined,12),
      use(by('drain_pumps','Beto'),'Libera a Beto|Free Beto','Liberar|Free','beto 0 1 2 3',Beto),
      talk(drain,'Detén a Balarezo|Stop Balarezo','renzo 0 1 2',Renzo,4.5),
      use(by('drain_truck1','Consola|Console'),'Comprueba la consola|Check the console','Revisar|Inspect','renzo 3 4'),
      {
        ...use(by('drain_truck1','Consola|Console'),'Elige el destino del parque|Decide the park’s fate',
          'Decidir|Decide',justice?'justice 0 1 2':'save 0 1 2',Renzo),
        choice:{
          title:'El parque o las pruebas|The park or the evidence',
          save:'Abrir la compuerta y salvar el parque|Drain the water and save the park',
          justice:'Guardar las pruebas y detener a Renzo|Keep the evidence and arrest Renzo',
        },
      },
      board(highway,justice?'renzo_car 0 1':'run 0 1 2'),
      drive(at('Circuito de Playas',-1309,301),'Saca a Beto de la zona|Get Beto clear of the cliff','run_out 0 1',32),
      stop(escape,'Detente y llama a Teo|Pull over and call Teo','silence 0 1 2',22),
    ),

    chapter('Novecientas tres|Nine Hundred and Three',
      'Una foto de todos. Desde arriba.|A photo of all of us. From up there.',39,
      board(escape,justice?'news_justice 0 1':'news_save 0 1'),
      stop(para,'Vuelve al parapuerto|Return to the launch site'),
      talk(by('para_walk','Doña Elvira'),'Desayuna con Doña Elvira|Join Doña Elvira for breakfast','table 0 1 2',Elvira),
      talk(lookout,'Saluda a la capitana Tello|Say hello to Captain Tello',justice?'tello_justice 0':'tello_save 0',Tello),
      talk(by('para_pilot','Noemí Arrieta'),'Pregunta a Noemí por el acantilado|Ask Noemí about the cliff','noemi 0',Noemi),
      talk(launch,'Escucha la idea de Beto|Hear Beto’s idea','last 0 1 2 3',Beto),
      use(by('para_kiosk','Don Wili'),'Sonríe para la foto|Smile for the picture','Sonreír|Smile','last 4',Wili),
    ),
  ]
}
