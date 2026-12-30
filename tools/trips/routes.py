"""Road itineraries between public landmarks. Endpoints are road approaches.
Optimise the sequence together so a near-side stop does not cost a full detour.
"""
from prepare import *
import networkx as nx
from math import ceil,dist
from shapely import affinity
# id, x, z, model width, depth, cornice height, yaw from world +Z
anchors={
 'centro':[('lima-cathedral',254,-259,64,93,25,-2.154),('palace',224,-445,103,61,19,-.598)],
 'callao':[('felipe',510,-431,203,162,15,2.5),('kiosko',-1305,774,12,12,6,2.2)],
 'trujillo':[('trujillo',54,-119,36,57,20,-.719)],
 'barranco':[('utec',823,223,116,43,39,-2.165)],
}
def model_area(a):
 s,x,y,w,d,h,yaw=a
 return affinity.translate(affinity.rotate(box(-w/2,-d/2,w/2,d/2),-yaw,use_radians=True),x,y)

routes={
 'callao':[(1743,-484,'Grau'),(1093,-615,''),(715,-813,''),(646,-572,'')],
 'punta':[(692,-571,''),(36,22,'Grau'),(-796,482,'Grau'),(-1271,708,'')],
 'centro':[(-403,1128,'Grau'),(-289,303,''),(133,-288,''),(195,-405,'')],
 'olivos':[(-885,193,'Izaguirre'),(-326,143,''),(245,15,''),(643,-444,'')],
 'sur':[(675,422,''),(23,46,''),(-565,-59,''),(23,-741,'')],
 'ate':[(-918,258,'Ayllón'),(-461,99,'Ayllón'),(3,-20,''),(824,-305,'Ayllón')],
 'chaclacayo':[(-939,196,''),(-382,92,''),(478,-206,'Ayllón'),(1598,-641,'Ayllón')],
 'sjl':[(-148,-1151,'Próceres'),(-139,-192,'Próceres'),(-16,415,'Próceres'),(34,1013,'')],
 'carabayllo':[(-818,431,''),(-321,-274,''),(-181,-469,''),(59,-22,'')],
 'trujillo':[(-732,-441,'España'),(-249,-464,''),(36,-71,''),(100,40,'')],
 'barranco':[(720,-749,''),(540,-238,''),(557,197,'Armendáriz'),(789,182,'')],
 'costa':[(-1220,-944,'Circuito de Playas'),(-736,-530,'Circuito de Playas'),(-144,-6,'Circuito de Playas'),(236,886,'Circuito de Playas')],
 'prado':[(-1430,226,'Javier Prado'),(-523,85,'Javier Prado'),(410,-71,'Javier Prado'),(1365,-202,'Javier Prado')]
}
shared={'punta':'callao','costa':'barranco'}
def roadways(z,d):
 models=anchors.get(z.name,[])
 avoid=unary_union([model_area(a).buffer(.65) for a in models])
 sh.prepare(avoid)
 land=d['earth'].buffer(-.95)
 sh.prepare(land)
 lines=[]
 for line,w,one,name in d['roads']:
    trimmed=line
    if not land.contains(line):trimmed=line.intersection(land)
    if avoid.intersects(line):trimmed=trimmed.difference(avoid.buffer(w*.5+.32))
    for l in pieces(trimmed,'LineString'):
        l=sh.remove_repeated_points(l,tolerance=.03)
        if l.length>1:lines.append((l,w,one,name))
 return lines

def network(z,roads,core=True):
 G=nx.DiGraph()
 region=z.region.buffer(-11)
 for i,(l,w,one,name) in enumerate(roads):
    for line in pieces(l.intersection(region),'LineString'):
        xy=list(line.coords)
        for a,b in zip(xy,xy[1:]):
            if dist(a,b)<.01:continue
            n=ceil(dist(a,b)/21)
            pts=[(round(a[0]+(b[0]-a[0])*j/n,2),round(a[1]+(b[1]-a[1])*j/n,2))for j in range(n+1)]
            for p,q in zip(pts,pts[1:]):
                if p==q:continue
                cost=dist(p,q)*((1.58 if not name else 1.13)if w<5.5 else (1.05 if w<8 else 1))
                G.add_edge(p,q,road=i,length=dist(p,q),cost=cost)
                if not one:G.add_edge(q,p,road=i,length=dist(p,q),cost=cost)
 # A point in the core must work both as a starting place and as a return.
 if not core:return G
 return G.subgraph(max(nx.strongly_connected_components(G),key=len)).copy()
def match(g,roads,stops):
 nodeinfo={p:[roads[e['road']]for _,q,e in g.edges(p,data=True)] for p in g}
 candidates=[]
 for i,(x,y,want) in enumerate(stops):
    t=(x,y)
    def rating(p):
        info=nodeinfo[p]
        top=max((b[1] for b in info),default=3.6)
        return dist(t,p)+(0 if any(want in k[3]for k in info)else 390)+(0 if any(k[3] for k in info) else 19)+max(0,6.6-top)*4
    chosen=[]
    for p in sorted(g,key=rating):
        if all(dist(p,q)>12 for q,_ in chosen):chosen.append((p,rating(p)))
        if len(chosen)==9:break
    candidates.append(chosen)
 states={p:(r*4,[],[p])for p,r in candidates[0]}
 for stage in candidates[1:]:
    nxt={}
    for p,(score,segs,points) in states.items():
        lengths,path=nx.single_source_dijkstra(g,p,weight='cost')
        for q,penalty in stage:
            if q not in path or len(path[q])<2:continue
            value=score+lengths[q]+penalty*5
            if segs and path[q][1]==segs[-1][-2]:value+=230
            if q not in nxt or nxt[q][0]>value:
                nxt[q]=value,segs+[path[q]],points+[q]
    states=nxt
 _,segs,points=min(states.values(),key=lambda it:it[0])
 trace=[points[0]]; indices=[0];roadidx=[];lengths=[]
 for line in segs:
    trace.extend(line[1:]);indices.append(len(trace)-1)
    roadidx.extend(g[p][q]['road']for p,q in zip(line,line[1:]))
    lengths.append(round(LineString(line).length))
 return dict(trace=trace,indices=indices,roads=roadidx,lengths=lengths)
def itineraries(z,roads,verbose=False):
 g=network(z,roads)
 tans={}
 for k,targets in routes.items():
    if shared.get(k,k)!=z.name:continue
    result=match(network(z,roads,False) if k=='costa' else g,roads,targets)
    if verbose:
        trace=result['trace']; ixs=result['indices']; io=result['roads']+[result['roads'][-1]]
        print(k,len(g),result['lengths'],', '.join(roads[io[i]][3]+' '+str(tuple(map(round,trace[i])))for i in ixs),flush=True)
        print('  ', ' · '.join(dict.fromkeys(roads[t][3]for t in io if roads[t][3])),flush=True)
    tans[k]=result
 return tans
def inspect(k):
 z=District(k);d=pickle.load((work/(k+'.geo')).open('rb'));roads=roadways(z,d)
 return itineraries(z,roads,True)
if __name__=='__main__':
 import concurrent.futures as cf
 with cf.ProcessPoolExecutor(max_workers=5)as pool:
    list(pool.map(inspect,sys.argv[1:] or places))
