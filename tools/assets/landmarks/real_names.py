"""Public display names used by the landmark builders."""
N = {
    "huaca_pucllana": "Huaca Pucllana",
    "iglesia_milagrosa": "Iglesia Matriz Virgen Milagrosa",
    "palacio_municipal": "Palacio Municipal de Miraflores",
    "parque_kennedy_anfiteatro": "Anfiteatro Chabuca Granda",
    "faro_marina": "Faro La Marina",
    "puente_villena": "Puente Villena Rey",
    "farallon_plaza": "Larcomar",
    "parque_marea": "Parque del Amor",
    "muelle_trastienda": "La Rosa Náutica",
    "ovalo_miraflores": "Óvalo de Miraflores",
    "parapuerto": "Parapente",
    "estadio_bonilla": "Complejo Deportivo Niño Héroe Manuel Bonilla",
    "parque_reducto": "Parque Reducto N.° 2",
    "casa_museo": "Casa Museo Ricardo Palma",
    "mercado_central": "Mercado N.° 1 de Surquillo",
    "via_expresa_station": "Estación Benavides",
    "costa_verde_club": "Playa Makaha",
    "farallon_tower": "Edificio de oficinas · Av. José Larco"
}

def name(i):
    return N.get(i, 'Túnel (historia)')
