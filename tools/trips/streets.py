"""Read an ODbL Peru OSM extract. Only retain public streets, land use and landmarks.
No source IDs, user metadata, residences, addresses or personal POIs are exported.
"""
from zones import places,work
import osmium,sys,json,re
from collections import Counter
src=work/'peru.osm.pbf'
def relevant(x,y):
    return (-77.208<x<-76.71 and -12.22<y<-11.83) or (-79.08<x<-78.985 and -8.15<y<-8.075)
def near(x,y):
    return any(abs(x-a)<(w+1500)/108000 and abs(y-b)<(h+1500)/110000 for a,b,w,h in places.values())
C=Counter(); output=work/'features.jsonl'
if not src.exists():sys.exit('Run with the Geofabrik peru-latest.osm.pbf file in '+str(work))
keys='highway building building:levels height natural landuse leisure tourism historic amenity bridge tunnel junction lanes name name:es width water waterway oneway surface railway place aeroway access layer'.split()
p=osmium.FileProcessor(str(src)).with_locations('sparse_mem_array').with_filter(osmium.filter.KeyFilter('highway','building','natural','landuse','leisure','historic','water','waterway','place','tourism','amenity','railway','aeroway'))
lm=re.compile(r'^(?:(?:Plaza|Parque) (?:Mayor|de [Aa]rmas|San Mart[ií]n|Grau)|Municipalidad (?:Distrital|Provincial) de (?:Ate|Los Olivos|Chaclacayo|Carabayllo|San Juan de Lurigancho|Chorrillos|La Punta))|(?:Real Felipe|Catedral de (?:Trujillo|Lima)|Palacio de Gobierno|Plaza Central de Chaclacayo|Universidad de Ingenier[ií]a y Tecnolog[ií]a|\bUTEC\b|Plaza de Armas de|La Punta$|El Balneario|Parque de la Bandera|Estaci[oó]n Los Jardines|Plaza Miguel Grau|Parque Principal de Chaclacayo|Estaci[oó]n Pir[aá]mide del Sol)',re.I)
def small(t):return {k:t[k] for k in keys if k in t and k not in ('name','name:es')}
with output.with_suffix('.tmp').open('w') as f:
    for o in p:
        if o.is_relation():continue
        node=o.is_node()
        if node:
            if not o.location.valid():continue
            x,y=o.lon,o.lat
        else:
            if len(o.nodes)<2 or not o.nodes[0].location.valid():continue
            x,y=o.nodes[0].lon,o.nodes[0].lat
        if not relevant(x,y):continue
        tags=o.tags; name=tags.get('name:es') or tags.get('name') or ''
        landmark=bool(lm.search(name) or (not node and near(x,y) and name and (tags.get("building")=="cathedral" or tags.get("place")=="square" or tags.get("leisure")=="park" or tags.get("tourism")=="museum" or tags.get("amenity")=="townhall")))
        if node and not (landmark or tags.get('natural')=='tree' or tags.get('highway') in ('traffic_signals','bus_stop','crossing')):continue
        if not (landmark or near(x,y) or tags.get('natural')=='coastline'):continue
        if node: pts=[[x,y]]
        else:pts=[[n.lon,n.lat] for n in o.nodes if n.location.valid()]
        if not pts:continue
        info=small(tags)
        if landmark:
            print(name,('node' if node else 'way'),round(sum(a for a,b in pts)/len(pts),6),round(sum(b for a,b in pts)/len(pts),6),str(info)[:90],flush=True)
            info['poi']=name
        if 'highway' in info and name and name[:1].isalpha() and not node:info['name']=name[:60]
        if not node and not landmark and len(pts)<2:continue
        C['points' if node else 'ways']+=1
        f.write(json.dumps([info,pts],ensure_ascii=False,separators=(',',':'))+'\n')
output.with_suffix('.tmp').replace(output)
print(C)
