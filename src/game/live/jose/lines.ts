/** Performance cues feed both the game and the offline ES-PE voice bake.
 * Keys are permanent: save flags and sound records never use localized text. */
import { blocks, lines } from '../../dialog';
type Beat = [speaker:string, mood:string, es:string, en:string];
const script={
  // «Todas las Garzas»: an invented chain of eleven. Nobody ever says he owns anybody else's house.
  casa_dato:[
    ["tello","serious","¿Ves la garza del letrero? Hay once casinos con esa garza y once dueños en el papel.","See the heron on that sign? Eleven casinos carry it. Eleven owners, on paper."],
    ["tello","focused","Todas las Garzas son de José. La plata del cupo entra sucia como apuesta y sale limpia como premio.","José owns every last Garza. Extortion money goes in dirty as bets and comes out clean as prizes."],
    ["tello","dry","Si entro yo, esconden todo. Tú tienes cara de venir a perder el sueldo.","If I walk in, they hide everything. You look like somebody about to lose a paycheck."],
  ],
  casa_dato_m:[
    ["maca","dry","Gracias, capitana. Usted siempre tan cariñosa.","Thanks, Captain. Sweet as ever."],
  ],
  casa_dato_t:[
    ["teo","teasing","Con esta pinta, hasta me van a querer prestar.","Looking like this, they’ll offer me a loan."],
  ],
  casa_puerta:[
    ["portero","firm","Buenas noches. Adentro no hay fotos, no hay reloj y no hay fiado.","Good evening. Inside there are no photos, no clocks and no credit."],
  ],
  casa_puerta_m:[
    ["maca","dry","Tranquilo. Suerte tampoco traigo.","Relax. I didn’t bring any luck either."],
  ],
  casa_puerta_t:[
    ["teo","dry","Tranquilo, causa. Suerte tampoco traigo.","Relax, man. I didn’t bring any luck either."],
  ],
  casa_maquina:[
    ["tecnico","nervous","Si la bajo más, se va a notar.","If I turn it down any further, people will notice."],
    ["administrador","dry","¿Quién lo va a notar? El que pierde cree que es mala suerte.","Who’s going to notice? People who lose think it’s bad luck."],
    ["tecnico","careful","¿Y el premio grande?","And the big prize?"],
    ["administrador","calm","El premio grande ya tiene nombre. Lo cobra gente nuestra todos los viernes.","The big prize already has a name on it. Our people collect it every Friday."],
  ],
  casa_galeria:[
    ["jose","amused","Señores, qué elegancia. Casi parecen honrados.","Gentlemen, so elegant. You almost look honest."],
    ["permisos","nervous","Don José, sobre la inspección de mañana…","Don José, about tomorrow’s inspection…"],
    ["jose","calm","¿Cuál inspección?","What inspection?"],
    ["permisos","low","Ninguna, don José.","None, Don José."],
    ["jose","amused","Qué bonito es cuando la gente aprende.","How lovely when people learn."],
    ["patrullas","low","Mis muchachos no pasan por esta cuadra hasta el domingo.","My boys won’t come down this street until Sunday."],
    ["jose","cold","Hasta que yo me aburra.","Until I get bored."],
  ],
  casa_foto_m:[
    ["maca","quiet","Sonría, don José.","Smile, Don José."],
  ],
  casa_foto_t:[
    ["teo","quiet","Una para el álbum.","One for the album."],
  ],
  casa_baja:[
    ["jose","teasing","¿Ya te vas? Pero si todavía no has perdido nada.","Leaving already? But you haven’t lost anything yet."],
  ],
  casa_suerte:[
    ["jose","soft","La suerte no existe, mi amor. La casa soy yo.","There’s no such thing as luck, my love. I am the house."],
  ],
  casa_ficha:[
    ["jose","calm","Toma, una ficha de la casa. Con esa sales por la puerta grande y nadie te pregunta nada.","Here, a chip from the house. With that you leave by the front door and nobody asks you a thing."],
    ["jose","cold","O corre. A mi gente le falta ejercicio.","Or run. My people could use the exercise."],
  ],
  casa_corre:[
    ["garza_seg","shouting","¡El celular! ¡Que no salga con el celular!","The phone! Don’t let that phone out of here!"],
  ],
  casa_fin_ficha:[
    ["tello","focused","Esta ficha tiene un número. Es el del premio del viernes. Y recién es martes.","This chip has a number. It’s Friday’s winning number. And it’s only Tuesday."],
  ],
  casa_fin_corre:[
    ["tello","warm","Se ve el sobre, se ven las caras y se ve la garza. Qué buen pulso.","You can see the envelope, the faces and the heron. Steady hands."],
  ],
  casa_fin_corre_m:[
    ["maca","breathless","Y qué buenas piernas, capitana.","And good legs, Captain."],
  ],
  casa_fin_corre_t:[
    ["teo","breathless","Y qué buenas piernas, jefa.","And good legs, boss."],
  ],
  casa_fin:[
    ["tello","serious","Ahora falta quien le recoge la plata en la calle. Cuando lo tenga, te llamo.","Now I need whoever collects his money on the street. When I have a name, I’ll call you."],
  ],
  rumor:[
    ["tello","radio","Tengo siete denuncias por cupo y un depósito por el mismo monto en la cuenta de Farallón.","Seven extortion complaints. A deposit for the same amount in Farallón’s account."],
    ["tello","serious","Averigua quién recoge. Y por favor, hoy sí contéstame el teléfono.","Find out who collects. And please, pick up your phone for once."],
  ],
  maca_rumor:[
    ["maca","dry","Si te cuelgo dos veces, me estás llamando en plena chamba.","If I hang up twice, I’m working."],
  ],
  teo_rumor:[
    ["teo","teasing","Si no te contesto, mira para arriba.","If I don’t answer, look up."],
  ],
  deuda:[
    ["tello","calm","Desde lo de Quincena cambiaron de cobrador. La firma sigue siendo la misma.","They swapped collectors after Quincena. Same signature, though."],
  ],
  blindado:[
    ["tello","focused","El camión de caudales llevaba efectivo de seis empresas. Las seis son de él.","The armored truck carried cash for six companies. He owns all six."],
  ],
  cobrador:[
    ["jose_sergio","nervous","Jefe, la señora del carrito ha cerrado. No le alcanza.","Boss, the woman with the cart shut down. She can’t make the payment."],
    ["jose","calm","¿Y su hermana?","What about her sister?"],
    ["jose_sergio","careful","La hermana vende flores.","Her sister sells flowers."],
    ["jose","soft","Qué bonito. Cóbrale a ella.","How lovely. Collect from her."],
  ],
  firma:[
    ["jose_sergio","anxious","Don José, los de Farallón quieren saber si pueden pasar sus camiones.","Don José, the Farallón people want to know if they can move their trucks."],
    ["jose","amused","Diles que primero me paguen la carretera.","Tell them to pay for my road first."],
  ],
  entrada:[
    ["dario","warm","Oye, galán. Ese saco me lo compré yo.","Hey, handsome. I bought that jacket for myself."],
    ["jose","teasing","Y te quedó regio. A mí me queda espectacular.","It looks great on you. It looks spectacular on me."],
    ["dario","smiling","Once años de casados y todavía me robas la ropa.","Eleven years married and you’re still stealing my clothes."],
    ["jose","tender","Once años, Darío. ¿Bailamos?","Eleven years, Darío. Shall we dance?"],
    ["dario","soft","Una. Después me vas a explicar unas cositas.","One dance. Then you’re going to explain a few things."],
  ],
  boda:[
    ["dario","serious","José, dime que esta plata no salió del teatro.","José, tell me the money didn’t come out of the theatre."],
    ["jose","calm","Mi amor, de algún lado tiene que salir.","Sweetheart, it has to come from somewhere."],
    ["dario","angry","Hiciste firmar a mi gente por una función que nunca dimos.","You made my crew sign for a show we never put on."],
    ["jose","cold","Tu gente tiene chamba porque yo quiero.","Your people have jobs because I say so."],
  ],
  revelar:[
    ["dario","quiet","Ya puedes salir. Mi marido tiene pésima vista. Yo no.","You can come out now. My husband has terrible eyesight. I don’t."],
  ],
  respondem:[
    ["maca","careful","Y yo que me había comprado zapatillas negras.","And I’d bought black sneakers and everything."],
  ],
  respondet:[
    ["teo","dry","Pucha. Tengo que cambiar de escondite.","Damn. I need a new hiding spot."],
  ],
  revelados:[
    ["dario","firm","José maneja la cocaína de toda la costa. A su lado, Farallón es un kiosco.","José runs the cocaine trade up and down the coast. Next to him, Farallón is a corner shop."],
    ["dario","low","Y a mí me usó de pantalla. Tengo los contratos. También tengo miedo.","He used me as a front. I have the contracts. I’m scared, too."],
  ],
  resguardo:[
    ["dario","warm","Gracias por no grabarme la cara. Te veo abajo, en la curva.","Thanks for keeping my face out of it. I’ll see you down at the bend."],
  ],
  declara:[
    ["dario","nervous","Ya. Que me escuchen todos, carajo. Soy Darío. Yo armé la temporada.","All right. Let them all hear me, damn it. I’m Darío. I put that season together."],
  ],
  persecucion:[
    ["dario","urgent","¡Se están llevando los contratos en esa camioneta!","They’re taking the contracts in that van!"],
    ["tello","firm","Yo cierro la salida. Pégate a la camioneta sin reventarla.","I’ll block the exit. Stay on that van. Keep it in one piece."],
  ],
  maca_carro:[
    ["maca","excited","Sube, causa. Abróchate bien.","Get in. Buckle up tight."],
  ],
  teo_carro:[
    ["teo","focused","Sube. No me hagas quedar mal delante de Maca.","Get in. Don’t make me look bad in front of Maca."],
  ],
  cerca:[
    ["jose_sergio","radio","¡Jefe! No me los puedo sacar de encima.","Boss! I can’t shake them."],
    ["jose","cold","¿Y qué te hace pensar que te iba a esperar?","What makes you think I’d wait for you?"],
  ],
  voces:[
    ["dario","worried","¿Tú sabes lo que es despertarte y reconocer esa voz en las noticias?","Know what it’s like to wake up and hear that voice on the news?"],
  ],
  voces_m:[
    ["maca","soft","A mí me pasó con mi hermano.","Happened to me with my brother."],
  ],
  voces_t:[
    ["teo","soft","Sí, pe. Y subirle el volumen para estar seguro.","Yeah. And you turn it up just to make sure."],
  ],
  voces_fin:[
    ["dario","low","Yo le bajé el volumen. Un montón de años.","I turned it down. For years."],
  ],
  control:[
    ["jose_sergio","scared","Se apagó. ¡Mierda, se apagó!","It died. Shit, it died!"],
    ["tello","urgent","¡A un lado!","Stand back!"],
  ],
  sergio:[
    ["jose_sergio","nervous","No me entreguen, pe. Tengo la otra mitad del libro.","Please, don’t turn me in. I have the other half of the book."],
    ["dario","firm","¿Y qué le dijiste a la señora de las flores cuando te pidió por favor?","What did you say when the woman selling flowers asked you nicely?"],
  ],
  golpe:[
    ["jose_sergio","angry","¡Carajo, denme el maletín!","Give me the damn case!"],
  ],
  trato:[
    ["tello","stern","Vas a declarar. Y a devolver hasta el último sol.","You’ll testify. And give back every last sol."],
    ["jose_sergio","anxious","Ya, jefa. Ahí está, debajo del asiento.","All right, boss. There. Under the seat."],
  ],
  past:[
    ["dario","sad","Ese era el maletín de nuestra luna de miel.","That was our honeymoon suitcase."],
    ["dario","firm","A las cuatro y cuarenta se va. Yo sé dónde.","He’s leaving at four forty. I know where."],
  ],
  enlace:[
    ["tello","radio","Se acabó el crédito de José. Tengo una orden, pero el fiscal quiere pruebas.","José’s out of favors. I have a warrant, but the prosecutor wants evidence."],
    ["dario","focused","Le conté que iba a venir solo. Si me pasa algo, suelta el audio.","I told him I’d come alone. If anything happens, release the tape."],
  ],
  plata:[
    ["jose","dry","A ver. ¿Cuánto gano yo por levantarme a esta hora?","So. How much do I get for being up this early?"],
    ["dario","cold","Hoy vas a escuchar.","Today you listen."],
    ["jose","teasing","Ay, Darío. Y yo que me había puesto guapo para ti.","Oh, Darío. And I got all dressed up for you."],
  ],
  dueno:[
    ["jose","calm","¿Ves esas luces?","See those lights?"],
    ["jose","cold","Mañana, con una llamada, apago media Lima.","Tomorrow I can put half of Lima in the dark with one phone call."],
    ["dario","low","Probemos sin tu teléfono.","Let’s try it without your phone."],
  ],
  reclamo_m:[
    ["maca","angry","Quiero que me mires a la cara, conchasumadre.","Look me in the eye, you son of a bitch."],
  ],
  reclamo_t:[
    ["teo","angry","Tanto billete y al final ni un pata que te venga a buscar.","All that money and not one friend to come pick you up."],
  ],
  pruebas_m:[
    ["maca","firm","Por una hoja de mierda nos mandaste al barranco.","You sent us off the road over one lousy sheet of paper."],
  ],
  pruebas_t:[
    ["teo","firm","Pusiste mi firma en un vuelo que nunca salió.","You signed my name to a flight that never took off."],
  ],
  pruebas_d:[
    ["dario","firm","Acá están los contratos. Y la grabación de tu cobrador.","Here are the contracts. And your collector on tape."],
  ],
  pruebas_p:[
    ["dario","firm","Acá están los contratos. Los firmé yo. Y voy a declarar.","Here are the contracts. I signed them. And I’m going to testify."],
  ],
  contrato:[
    ["jose","cold","Dime cuánto quieres.","Name your price."],
  ],
  sale_m:[
    ["maca","cold","Que me devuelvas esos tres años. ¿Aceptas Yape?","Give me back those three years. You take mobile payments?"],
  ],
  sale_t:[
    ["teo","cold","Quiero verte esperar el micro. Sin chofer, sin guardaespaldas.","I want to see you wait for the bus. No driver, no bodyguards."],
  ],
  ataque:[
    ["jose","angry","¡Cierren el paso!","Block the exit!"],
    ["dario","urgent","¡Cuidado!","Look out!"],
  ],
  alarma:[
    ["tello","urgent","¡Se está fugando! ¡No lo pierdas!","He’s getting away! Stay on him!"],
  ],
  final:[
    ["jose","low","Diez mil soles. Te olvidas del libro y a tu gente no la vuelven a tocar.","Ten thousand soles. Forget about the ledger. Nobody touches your people again."],
    ["dario","stern","No puedes comprar a todo el mundo, José.","You can’t buy everybody, José."],
    ["jose","amused","Nunca he necesitado comprar a todo el mundo.","I’ve never had to buy everybody."],
  ],
  ley:[
    ["tello","firm","José, quedas detenido.","José, you’re under arrest."],
    ["jose","calm","En cuanto llegue mi abogado…","As soon as my lawyer gets here…"],
    ["dario","dry","Te está esperando en la comisaría. En la misma celda.","He’s waiting for you at the station. In the same cell."],
  ],
  aire:[
    ["tello","worried","¿Cuántas copias mandaste?","How many copies did you send?"],
    ["dario","warm","Abre la ventana, Tello.","Open your window, Tello."],
    ["hernando","radio","Son las cuatro y cuarenta. Lo que van a escuchar llegó hoy a todas las radios del país.","It’s four forty. Every station in Peru got what you’re about to hear."],
    ["jose","low","Apaga eso, por favor.","Please turn that off."],
    ["dario","firm","No.","No."],
  ],
  plata_sucia:[
    ["jose","soft","¿Ves? Ya trabajas para mí.","See? You work for me now."],
    ["dario","sad","Mira bien su cara. No te la vas a poder olvidar.","Take a good look at his face. You won’t be able to forget it."],
    ["tello","radio","Aló. ¿Me escuchas? ¿Qué pasó con el libro?","Hello? Can you hear me? What happened to the book?"],
  ],
  legado:[
    ["dario","calm","El sábado hay función. Si te animas, te guardo dos entradas.","We open Saturday. I’ll save you two seats if you want."],
  ],
  legadom:[
    ["maca","soft","Dos, porfa. A mi mamá le encanta el teatro.","Two, please. My mother loves the theatre."],
  ],
  legadot:[
    ["teo","warm","¿Puedo llevar a la flaca que me enseñó a volar?","Can I bring the woman who taught me to fly?"],
  ],
  cierre:[
    ["dario","teasing","Adelante. Primera fila.","By all means. Front row."],
  ],
  venganza:[
    ["jose","radio","Es lunes. Te toca cobrar.","It’s Monday. Time to collect."],
  ],
} satisfies Record<string,Beat[]>;
export type Cue=keyof typeof script;
export const line=(cue:Cue)=>'jose_'+cue;
export function learn() {
  for(const [cue,rows] of Object.entries(script)){
    const key=line(cue as Cue);
    blocks[key]=rows.map(([who,mood,es,en],i)=>{
      const id=key+'_'+i;
      lines.set(id,{id,who,mood,es,en});
      return id;
    });
  }
}
