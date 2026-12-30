"""Optional Wikidata refresh. Write a candidate CSV to stdout for manual review.

Normal builds use the checked-in snapshot and never contact Wikidata.
This script reads structured facts only, with no outgoing game or player data.
"""
import csv
import itertools
import json
import math
import re
import statistics
import sys
import urllib.parse
import urllib.request
from collections import defaultdict

# P1215 is also used for infrared magnitudes. Require a V-band statement.
STARS = """SELECT ?s ?v ?ra ?de ?spec ?b WHERE {
  ?s wdt:P1215 ?v . hint:Prior hint:rangeSafe true .
  FILTER (?v >= -1.95 && ?v <= 6.60)
  ?s p:P1215 ?vm .
  ?vm ps:P1215 ?v ; pq:P1227 wd:Q4892529 .
  ?s wdt:P6257 ?ra ; wdt:P6258 ?de ; wdt:P215 ?spec .
  OPTIONAL { ?s p:P1215 ?bm . ?bm ps:P1215 ?b ; pq:P1227 wd:Q6746395 . }
}"""
KINDS = """SELECT DISTINCT ?s ?kind WHERE {
  ?s wdt:P1215 ?v . hint:Prior hint:rangeSafe true .
  FILTER (?v >= -1.95 && ?v <= 6.60)
  ?s p:P1215 ?vm .
  ?vm ps:P1215 ?v ; pq:P1227 wd:Q4892529 .
  ?s wdt:P6257 ?ra ; wdt:P6258 ?de ; wdt:P215 ?spec ; wdt:P31 ?kind .
}"""
# Exclude integrated cluster magnitudes, nova outbursts and non-stellar objects.
EXCLUDE = set("""Q11387 Q11276 Q168845 Q650001 Q736194 Q3937 Q4366498 Q207436
                 Q582000 Q44559 Q318 Q46587 Q11282""".split())


def query(sparql):
    url = 'https://query.wikidata.org/sparql?' + urllib.parse.urlencode(
        {'format': 'json', 'query': sparql})
    request = urllib.request.Request(url, headers={'User-Agent': 'Garua-Sky/1.0 (game star catalogue)'})
    with urllib.request.urlopen(request, timeout=80) as response:
        records = json.load(response)['results']['bindings']
    return [{key: binding['value'].removeprefix('http://www.wikidata.org/entity/')
             for key, binding in record.items()} for record in records]


def select(photometry, types):
    skip = {r['s'] for r in types if r['kind'] in EXCLUDE}
    objects = defaultdict(list)
    for r in photometry:
        if r['s'] not in skip and not r['spec'].startswith('SN'):
            objects[r['s']].append(r)
    candidates = []
    for item, records in objects.items():
        # Use the most precise position. Do not weight repeated joins as separate observations.
        def position(k):
            return round(float(max((r[k] for r in records), key=lambda x: (len(x.partition('.')[2]), x))), 5)

        def magnitude(k):
            return round(statistics.median({float(r[k]) for r in records if k in r}), 3)

        ra, dec, v = position('ra') % 360, position('de'), magnitude('v')
        # Reject impossible declinations and duplicated RA-as-declination entries.
        if not -90 <= dec <= 90 or round(ra, 5) == dec:
            continue
        b = magnitude('b') if 'b' in records[0] else ''
        spectral = sorted({r['spec'].strip()[0] for r in records if r['spec'].strip()})
        band = next((t for t in spectral if t in 'OBAFGKMCSW'), '')
        candidates.append((v, b == '', int(item[1:]), round(ra, 5), dec, b, band))

    # Component stars and their combined system often have separate item IDs.
    # Keep just the brightest point within 90 arcseconds, including across RA 0.
    radius = 2 * math.sin(math.radians(90 / 3600) / 2)
    grid = defaultdict(list)
    offsets = list(itertools.product((-1, 0, 1), repeat=3))
    for v, _, number, ra, dec, b, band in sorted(candidates):
        a, d = math.radians(ra), math.radians(dec)
        xyz = (math.cos(a) * math.cos(d), math.sin(a) * math.cos(d), math.sin(d))
        i, j, k = (math.floor(c / radius) for c in xyz)
        if any(math.dist(xyz, other) < radius for u, w, z in offsets
               for other in grid.get((i + u, j + w, k + z), ())):
            continue
        grid[i, j, k].append(xyz)
        yield (f'Q{number}', ra, dec, v, b, band)


def write(rows, labels, out):
    if len(rows) < 8000 or rows[0][0] != 'Q3409':
        raise ValueError('Incomplete star query. Keep the previous snapshot.')
    writer = csv.writer(out, lineterminator='\n')
    writer.writerow(('item', 'ra_deg', 'dec_deg', 'v_mag', 'b_mag', 'class', 'name'))
    for i, row in enumerate(rows):
        name = labels.get(row[0], row[0]) if i < 60 else ''
        if name and not re.fullmatch(r"[\w .()'⁰¹²³⁴⁵⁶⁷⁸⁹-]{1,80}", name):
            raise ValueError(f'Check the label for {row[0]}')
        writer.writerow((*row, name))


if __name__ == '__main__':
    rows = list(select(query(STARS), query(KINDS)))
    ids = ' '.join('wd:' + row[0] for row in rows[:60])
    names = query('SELECT ?s ?label WHERE { VALUES ?s { ' + ids + ' } '
                  'OPTIONAL { ?s rdfs:label ?en . FILTER(lang(?en)="en") } '
                  'OPTIONAL { ?s rdfs:label ?mul . FILTER(lang(?mul)="mul") } '
                  'BIND(COALESCE(?en, ?mul) AS ?label) FILTER(BOUND(?label)) }')
    write(rows, {r['s']: r['label'] for r in names}, sys.stdout)
