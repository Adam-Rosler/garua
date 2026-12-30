"""Voices for what fighters, police, medics and firemen shout. The texts are the table of the combat system (src/combat/barks.ts, read here so that both always agree) plus some more of our own,
each spoken by several people; and the sentences of the police dispatcher (ids radio_*).   python combat_src.py -> combat_barks.json"""
import json, os, re
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(H + '/../../..')
MEN = ['m_fortachon', 'm_barrio', 'd_combi', 'm_senor', 'm_nervioso']; COPS = ['c_patrulla', 'c_mujer', 'c_sargento']; MEDS = ['b_salvavidas', 's_farma']; FIRE = ['m_fortachon', 'd_moto']; CLERK = ['m_senor', 's_cajera']
MORE = {
 'combat_huh': [('Ha de ser el gato. Siempre es el gato.', "Must be the cat. It's always the cat."), ('Shh... cállate un toque.', 'Shh... be quiet a second.')],
 'combat_warn': [('Joven, el estacionamiento es por el otro lado.', 'The car park is on the other side, young man.')],
 'combat_spot': [('¡Por acá, por acá, vengan!', 'Over here, over here, come on!')],
 'combat_lost': [('¿Cómo se pierde a alguien en un pasillo?', 'How do you lose someone in a corridor?'), ('Revisa atrás. Yo te miro desde acá.', "Check the back. I'll watch you from here.")],
 'combat_reload': [('¡Espérate, espérate, que cargo!', 'Wait, wait, I\'m loading!')], 'combat_cover': [('¡Cabeza abajo!', 'Head down!')], 'combat_push': [('¡Entra tú primero! ¡No, tú!', 'You go in first! No, you!')],
 'combat_down': [('¡Una ambulancia, por el amor de Dios!', 'An ambulance, for the love of God!')], 'combat_retreat': [('¡Renuncio! ¡Hoy mismo renuncio!', 'I quit! I quit today!')],
 'combat_surrender': [('¡Me rindo! ¡Soy practicante!', "I give up! I'm an intern!")], 'combat_taunt': [('¡Mi abuelita pega más fuerte!', 'My granny hits harder!'), ('¿Para eso saliste de tu casa?', 'You left the house for this?')],
 'police_gun': [('¡Bájala despacio! ¡Despacio, he dicho!', 'Lower it slowly! Slowly, I said!')], 'police_lost': [('Se nos fue. Con esta neblina, cualquiera.', 'Got away. In this fog, anyone would.')], 'police_free': [('Siga nomás. Y maneje con cuidado.', 'On you go. And drive carefully.')],
 'medic_help': [('No se duerma, míreme a mí. Eso.', "Don't fall asleep, look at me. That's it.")], 'medic_move': [('No graben, ayuden. O caminen.', "Don't film, help. Or keep walking.")],
}
HELI = {'police_heli': [('Desde el aire: deténgase y levante las manos.', 'From the air: stop and raise your hands.'), ('Deténgase. Más allá solo hay mar.', 'Stop. Beyond this there is only sea.'), ('Lo estamos viendo. Todo Miraflores lo está viendo.', 'We can see you. All of Miraflores can see you.'), ('Deténgase ahora. Se lo pido bien.', "Stop now. I'm asking nicely.")],
        'police_heli_search': [('Sabemos que está por aquí. Salga con las manos en alto.', 'We know you are around here. Come out with your hands up.'), ('Vecinos, permanezcan en sus casas.', 'Residents, stay in your homes.'), ('Salga ya. Este combustible lo pagan todos.', 'Come out now. Everybody is paying for this fuel.')]}
STY = {'combat_huh': 'suspicious, low voice', 'combat_warn': 'firm, bored security guard', 'combat_spot': 'shouting, alarmed', 'combat_lost': 'tense, searching', 'combat_reload': 'shouting quickly in a gunfight', 'combat_cover': 'shouting, urgent', 'combat_flank': 'hushed, urgent', 'combat_push': 'shouting an order', 'combat_suppress': 'shouting an order, aggressive', 'combat_down': 'shouting, shocked', 'combat_retreat': 'shouting, scared, running', 'combat_surrender': 'pleading, scared, loud', 'combat_taunt': 'mocking, loud', 'combat_fire': 'panicked, screaming', 'combat_smoke': 'coughing, alarmed', 'combat_boss': 'low voice, serious',
       'police_stop': 'shouting, authoritative', 'police_chase': 'shouting while running', 'police_arrest': 'firm, calm', 'police_gun': 'shouting, authoritative, tense', 'police_shots': 'shouting, alarmed', 'police_radio': 'talking into a radio, quick, professional', 'police_lost': 'talking into a radio, disappointed', 'police_free': 'calm, tired', 'police_cuff': 'dry, calm', 'medic_move': 'firm, professional', 'medic_help': 'calm, kind, close', 'medic_lift': 'focused, professional', 'medic_dead': 'quiet, tired', 'medic_none': 'annoyed, dry', 'medic_hold': 'firm, loud', 'fire_go': 'shouting, urgent', 'fire_out': 'tired, satisfied', 'clerk_hello': 'bored civil servant'}


def table():
    t = open(R + '/src/combat/barks.ts').read(); t = t[t.index('LINES'):t.index('export class')]; out = {}
    for m in re.finditer(r"^\s*([a-z_]+): \[(\[.*\])\],?\s*$", t, re.M):
        s = r"'((?:[^'\\]|\\.)*)'"; out[m[1]] = [(a.replace("\\'", "'"), b.replace("\\'", "'")) for a, b in re.findall(r'\[' + s + r', ' + s + r'\]', '[' + m[2][1:] if not m[2].startswith('[') else m[2])]
    return out


def crimes():
    t = open(R + '/src/combat/police/crimes.ts').read(); return {k: (a, b) for k, a, b in re.findall(r"(\w+): C\([^']*'([^']+)', '([^']+)'", t)}


def build():
    out = []; T = table(); n = 0
    for c, L in T.items():
        L = L + MORE.get(c, []); V = COPS if c.startswith('police') else MEDS if c.startswith('medic') else FIRE if c.startswith('fire') else CLERK if c.startswith('clerk') else MEN; k = 2 if V is not MEN else 3 if len(L) < 5 else 2
        for i, (es, en) in enumerate(L):
            who = [V[(i + n + j) % len(V)] for j in range(min(k, len(V)))] if V is MEN or V is COPS else V
            if c.startswith('combat') and i == 0: who = who + ['f_adulta']
            for v in who:
                d = dict(id=f"{c}_{i + 1:02d}{'abcd'[who.index(v)]}", context=c, voice=v, text_es=es, text_en=en, style=STY.get(c, 'natural'))
                if d['id'] == 'combat_smoke_01c': d['seed'] = 46
                if d['id'] == 'police_cuff_02b': d.update(seed=122,tts='Kietesito, eso es.')
                out.append(d)
                if c in ('police_radio', 'police_lost'): d['fx'] = 'radio' if c == 'police_radio' else 'none'
        n += 2
    for c, L in HELI.items(): out += [dict(id=f'{c}_{i + 1:02d}', context=c, voice='c_sereno', text_es=es, text_en=en, style='shouting an announcement through a loudspeaker, slow, authoritative') for i, (es, en) in enumerate(L)]
    # dispatcher: recorded clean, the runtime adds the radio colour (audio.line(id, null, {fx: 'radio'}))
    D = [('level2', 'El sujeto no se detiene. Solicito apoyo.', 'Suspect is not stopping. Requesting backup.', 'c_patrulla'), ('level3', 'Cierren las salidas. Sale el portatropas.', 'Close the exits. Riot van is on its way.', 'c_central'), ('level4', 'Halcón en el aire, reflector encendido. Lo buscamos desde arriba.', 'Halcón is airborne, searchlight on. We will look from above.', 'c_sereno'), ('level5', 'Se cierra el distrito. Nadie sale de Miraflores.', 'The district is closed. Nobody leaves Miraflores.', 'c_central'),
         ('shots', '¡Disparos contra personal policial! Autorizado el uso del arma.', 'Shots fired at officers! Firearms authorised.', 'c_patrulla'), ('down', '¡Efectivo herido! ¡Ambulancia, ya!', 'Officer down! Ambulance, now!', 'c_mujer'), ('held', 'Detenido. Lo llevamos a General Vidal.', 'Suspect in custody. Bringing them to General Vidal.', 'c_sargento'), ('held_f', 'Detenida. La llevamos a General Vidal.', 'Suspect in custody. Bringing her to General Vidal.', 'c_sargento'),
         ('lost', 'Perdimos contacto visual. Peinen la zona.', 'Visual lost. Sweep the area.', 'c_patrulla'), ('off', 'Negativo. Unidades, vuelvan a su servicio.', 'Negative. All units, resume your duties.', 'c_central'), ('seen', 'Sospechoso a la vista.', 'Suspect in sight.', 'c_mujer'), ('seen_f', 'Sospechosa a la vista.', 'Suspect in sight.', 'c_patrulla'), ('called', 'Central a unidades: tenemos un reporte. Que alguien vaya a ver.', 'Dispatch to all units: we have a report. Somebody take a look.', 'c_central')]
    D += [(f'called_{k}', f'Central a unidades: {a}.', f'Dispatch to all units: {b}.', 'c_central') for k, (a, b) in crimes().items()]
    for k, es, en, v in D: out.append(dict(id=f'radio_{k}', context='dispatch', voice=v, text_es=es, text_en=en, style='police radio dispatcher, quick, flat, professional'))
    return out


if __name__ == '__main__':
    L = build(); json.dump({'lines': L}, open(H + '/combat_barks.json', 'w'), ensure_ascii=False, indent=1); cx = {}
    for l in L: cx[l['context']] = cx.get(l['context'], 0) + 1
    print(len(L), 'lines', cx)
