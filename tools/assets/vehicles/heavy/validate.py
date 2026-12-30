"""validate.py [ids...] - structural checks of the shipped heavy-team vehicles: budgets, node names, pivots + opening directions, winding, UVs, textures, JSON fields.  Prints one line per vehicle, problems indented; exit code 1 on errors"""
import sys,os,json,math,numpy as np
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../../..')); sys.path.insert(0,ROOT+'/tools/common'); from gbin import read_gbin
import gtex
D=ROOT+'/public/models/vehicles'; IDS='trimoto van_rutero bus_costanero minibus truck_carguero garbage_truck ambulance delivery_van police_van moto_125 moto_125_delivery moto_400 scooter_e bicycle bicycle_cargo jetski rowboat_motor lifeguard_atv news_heli police_heli paraglider_tandem surfboard_short surfboard_fish surfboard_long'.split()
NEED=dict(van='body bonnet bumper_f bumper_r fender_fl fender_fr mirror_l mirror_r glass_windshield wheel_fl wheel_fr wheel_rl wheel_rr steering_wheel interior wiper_l wiper_r light_head_l light_head_r light_tail_l light_tail_r light_brake light_ind_fl light_ind_fr light_ind_rl light_ind_rr light_reverse',moto='fork handlebar wheel_f wheel_r light_head',heli='rotor rotor_tail door_fl door_fr glass_windshield interior')
def rot(ax,deg):
    a=np.asarray(ax,float); a/=np.linalg.norm(a); t=math.radians(deg); K=np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]]); return np.eye(3)+math.sin(t)*K+(1-math.cos(t))*K@K
def quat(q): x,y,z,w=q; return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def world(nodes):
    M=[]
    for n in nodes:
        m=np.eye(4); m[:3,:3]=quat(n['r'])*np.array(n['s']); m[:3,3]=n['t']; M.append(M[n['parent']]@m if n['parent']>=0 else m)
    return M
_T={}
def tex(p):
    if p not in _T:
        f=f'{ROOT}/public/{p}'
        if not os.path.exists(f): _T[p]=['missing '+p]
        else:
            m=read_gbin(f)[0]; _T[p]=[f'{p}: {k} {q["width"]}x{q["height"]} is not a square power of two' for k,q in m['maps'].items() if q['width']!=q['height'] or q['width']&(q['width']-1)]
    return _T[p]
def check(id):
    bad=[]; warn=[]; p=f'{D}/{id}.gmdl'
    if not os.path.exists(p): return ['missing gmdl'],[],''
    sz=os.path.getsize(p)/1e6; meta,A=read_gbin(p); mo=meta['models'][0]; N=mo['nodes']; names=[n['name'] for n in N]; W=world(N); L=mo['lods']; J=json.load(open(f'{D}/{id}.json')); pos=A['pos'].reshape(-1,3); nrm=A['nrm'].reshape(-1,4)[:,:3].astype(float); idx=A['idx']; uv=A['uv'].reshape(-1,2)
    if sz>12: bad.append(f'{sz:.1f} MB > 12')
    if not np.isfinite(pos).all() or not np.isfinite(uv).all(): bad.append('NaN')
    if L[0]['tris']>95000: warn.append(f"LOD0 {L[0]['tris']} tris")
    if len(L)<4: bad.append('less than 4 LODs')
    elif L[3]['tris']>800: bad.append(f"LOD3 {L[3]['tris']}")
    flip=0; tot=0; off=0
    for l in L:
        for q in l['prims']:
            F=idx[q['firstIndex']:q['firstIndex']+q['indexCount']].reshape(-1,3)
            if F.max()>=q['vertexCount']: bad.append('index range')
            F=F+q['baseVertex']; T=pos[F]; c=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); ar=np.linalg.norm(c,axis=1); k=ar>1e-9; s=(c*nrm[F].sum(1)).sum(1)[k]
            if l is L[0]: flip+=(ar[k][s<0]).sum(); tot+=ar.sum()
    if flip/tot>.004: warn.append(f'{flip/tot*100:.1f}% of LOD0 area has normals against the winding')
    # node world vertices at LOD0
    V={}
    for q in L[0]['prims']: n=q['node']; P=pos[q['baseVertex']:q['baseVertex']+q['vertexCount']]; V.setdefault(names[n],[]).append(P@W[n][:3,:3].T+W[n][:3,3])
    V={k:np.concatenate(v) for k,v in V.items()}
    kids=lambda n: [n]+[k for m in N if m['parent']==names.index(n) for k in kids(m['name'])]
    for j in J['doors']+J['joints']:
        n=j['node']
        if n not in names: bad.append(f'joint node {n} missing'); continue
        if np.abs(W[names.index(n)][:3,3]-np.array(j['pivot'])).max()>.002: bad.append(f'{n}: pivot differs from the node position')
        if j['type'] not in('hinge',) or n not in [d['node'] for d in J['doors']]+['bonnet']: continue
        P=np.concatenate([V[k] for k in kids(n) if k in V]); a=j['max'] if abs(j['max'])>=abs(j['min']) else j['min']; a=max(-90,min(90,a)); R=rot(j['axis'],a); c=P.mean(0); d=(c-j['pivot'])@R.T+j['pivot']-c
        side=n.startswith('door') and abs(c[0])>.45 and abs(np.ptp(P[:,0]))<np.ptp(P[:,2]); 
        if side and d[0]*np.sign(c[0])<.05: bad.append(f'{n}: opens inwards (dx {d[0]:.2f} at x {c[0]:.2f})')
        if not side and n.startswith(('door','boot','tailgate')) and c[2]<0 and d[2]>-.05 and d[1]<.05: bad.append(f'{n}: does not open rearwards (dz {d[2]:.2f})')
        if n=='bonnet' and d[1]<.02: bad.append(f'bonnet closes downwards ({d[1]:.2f})')
        lo=((P-j['pivot'])@R.T+j['pivot'])[:,1].min()
        if lo<-.02 and j['axis'][1]<.5: warn.append(f'{n} goes below the ground when open ({lo:.2f})')
    Vn=lambda n: np.concatenate([V[k] for k in kids(n) if k in V])
    def surface(n,step=.02):
        """points every 2 cm on the triangles of a node at LOD 0"""
        O=[]
        for q in L[0]['prims']:
            if names[q['node']]!=n: continue
            T=pos[idx[q['firstIndex']:q['firstIndex']+q['indexCount']].reshape(-1,3)+q['baseVertex']]@W[q['node']][:3,:3].T+W[q['node']][:3,3]
            for t in T: k=int(max(np.linalg.norm(t[1]-t[0]),np.linalg.norm(t[2]-t[0]),np.linalg.norm(t[2]-t[1]))/step)+1; u,v=np.meshgrid(np.arange(k+1)/k,np.arange(k+1)/k); m=u+v<=1.0001; u,v=u[m][:,None],v[m][:,None]; O.append(t[0]*(1-u-v)+t[1]*u+t[2]*v)
        return np.concatenate(O) if O else None
    for j in J['joints']:
        n=j['node']
        if n not in names: continue
        ax=np.asarray(j['axis']); g=W[names.index(n)][:3,:3]@np.asarray(j.get('axisLocal',ax))
        if abs(np.linalg.norm(ax)-1)>.001 or np.abs(g-ax).max()>.002: bad.append(f'{n}: axis {j["axis"]} does not match axisLocal in the node frame')
        if n=='steering_wheel':
            P=Vn(n)-j['pivot']; r=np.linalg.norm(P-np.outer(P@ax,ax),axis=1); k=r>r.max()*.9; h=P[k]@ax
            if np.ptp(h)>.06: bad.append(f'steering wheel wobbles about its axis ({np.ptp(h):.3f})')
        if n.startswith('wiper'):
            P=Vn(n); G=surface('glass_windshield'); a=j['max'] if abs(j['max'])>abs(j['min']) else j['min']; Q=(P-j['pivot'])@rot(ax,a).T+j['pivot']; _=0
            if Q[:,1].max()<P[:,1].max()+.12: bad.append(f'{n} does not sweep upwards ({P[:,1].max():.2f} -> {Q[:,1].max():.2f})')
            if G is not None:
                from scipy.spatial import cKDTree
                t=cKDTree(G); d0=t.query(P)[0].max(); d1=t.query(Q)[0].max()
                if d1>max(.10,d0*1.6): warn.append(f'{n}: up to {d1:.2f} m off the glass at the end of its sweep (rest {d0:.2f})')
        if n=='kickstand':
            P=Vn(n); Q=(P-j['pivot'])@rot(ax,j['max']).T+j['pivot']
            if not(-.03<Q[:,1].min()<.09) or P[:,1].min()<Q[:,1].min()+.02: bad.append(f'kickstand: lowest point stowed {P[:,1].min():.3f}, down {Q[:,1].min():.3f}')
    if len(names)>64: bad.append(f'{len(names)} nodes, the runtime takes 64')
    for w in J['wheels']:
        n=w['node']; P=V[n]; c=(P.min(0)+P.max(0))/2; r=np.hypot(P[:,1]-w['pos'][1],P[:,2]-w['pos'][2]).max()
        if np.abs((c-w['pos'])[1:]).max()>.006: bad.append(f'{n}: hub off centre {np.round(c-w["pos"],3)}')
        if abs(r-w['r'])>.012: warn.append(f'{n}: radius {r:.3f} vs {w["r"]}')
        if abs(P[:,1].min())>.02: warn.append(f'{n}: lowest point {P[:,1].min():.3f}')
    for t in 'lr':
        for n in names:
            b=n.split('_')
            if b[-1] in('l','fl','rl') and n in V and t=='l' and V[n][:,0].mean()<-.02: bad.append(f'{n} is on the wrong side')
            if b[-1] in('r','fr','rr') and n in V and t=='r' and b[0] in('door','mirror','wheel','light','glass','fender') and V[n][:,0].mean()>.02: bad.append(f'{n} is on the wrong side')
    for k in NEED.get('van' if J['class'] in('van','police','minibus') else J['class'],'').split():
        if k not in names: warn.append('no node '+k)
    for m in meta['materials']:
        if m.get('set'): bad+=tex(m['set'])
    for l in J.get('liveries',[]):
        bad+=tex(l['set'])
    for k in('id','make','model','class','mass','dims','cg','seats','hulls','paints','sound','spawnWeight'):
        if k not in J: bad.append('json lacks '+k)
    for s in J['seats']:
        if s['door'] and s['door'] not in names: bad.append(f"seat door {s['door']}")
    b=mo['bounds']; un=set(names)-set(V)
    return bad,warn,f"{sz:5.2f} MB  tris {[l['tris'] for l in L]}  nodes {len(names)}  mats {len(meta['materials'])}  size {np.round(np.array(b['max'])-b['min'],2)}  empty {sorted(un)[:6]}"
if __name__=='__main__':
    e=0
    for id in sys.argv[1:] or IDS:
        try: b,w,t=check(id)
        except Exception as x: b,w,t=[f'{type(x).__name__}: {x}'],[],''
        print(f'{id:20s} {t}'); [print('      ERROR',x) for x in b]; [print('      warn ',x) for x in w]; e+=len(b)
    print('errors',e); sys.exit(e>0)
