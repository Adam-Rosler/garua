"""vk.info - <id>.json builder (physics, seats, lights, colliders ...)"""
import numpy as np, json, os, math
from .mesh import *
from .vehicle import OUT
def torque(peak,rpk,idle,red,flat=.35,diesel=False):
    """[[rpm, Nm]...] plausible full-load curve"""
    xs=np.linspace(idle,red,11); a=rpk*(1-flat*.5); b=rpk*(1+flat*.5); y=np.where(xs<a,.62+.38*np.sin(np.clip((xs-idle)/(a-idle),0,1)*np.pi/2),np.where(xs<=b,1,1-(.42 if diesel else .28)*np.clip((xs-b)/(red-b),0,1)**1.6)); return [[int(round(x/10)*10),round(float(peak*q),1)] for x,q in zip(xs,y)]
def hull(points,n=26):
    """convex piece: <=n points approximating the hull of a point cloud (metres, vehicle space)"""
    from scipy.spatial import ConvexHull
    P=np.asarray(points,float); h=P[ConvexHull(P).vertices]
    i=np.arange(n)+.5; ph=np.arccos(1-2*i/n); th=np.pi*(1+5**.5)*i; D=np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],1); k=np.unique((h@D.T).argmax(0)); return [[round(float(x),3) for x in p] for p in h[k]]
def hbox(lo,hi,ch=0.0):
    lo,hi=np.asarray(lo,float),np.asarray(hi,float); P=np.array([[a,b,c] for a in(lo[0],hi[0]) for b in(lo[1],hi[1]) for c in(lo[2],hi[2])]); return [[round(float(x),3) for x in p] for p in P]
PAINTS_VAN=[('blanco',(.80,.80,.78),30),('plata',(.52,.53,.54),16),('gris_plomo',(.16,.165,.17),9),('negro',(.012,.012,.013),6),('azul_marino',(.012,.035,.115),8),('rojo',(.36,.012,.012),7),('verde_botella',(.012,.075,.04),5),('crema',(.68,.60,.43),6),('celeste',(.20,.38,.55),5),('guinda',(.12,.008,.018),5)]
def paints(l): return [dict(name=n,rgb=[round(x,4) for x in c],weight=w) for n,c,w in l]
def write(id,d):
    p=os.path.join(OUT,f'{id}.json'); os.makedirs(OUT,exist_ok=True); json.dump(d,open(p,'w'),indent=1,ensure_ascii=False); return p
def compact(d):
    """one key per line, inner structures inline"""
    return '{\n'+',\n'.join(f' {json.dumps(k)}: {json.dumps(v,ensure_ascii=False)}' for k,v in d.items())+'\n}\n'
def write(id,d):
    p=os.path.join(OUT,f'{id}.json'); os.makedirs(OUT,exist_ok=True); open(p,'w').write(compact(d)); return p
# ---------------------------------------------------------------- full record
LT={'head':('head',(1,.94,.86)),'fog':('fog',(1,.93,.80)),'tail':('tail',(1,.03,.015)),'brake':('brake',(1,.035,.015)),'ind':('ind',(1,.42,.03)),'reverse':('reverse',(1,.96,.90)),'cabin':('cabin',(1,.93,.80)),'marker':('marker',(1,.55,.10)),'work':('work',(1,.95,.88)),'search':('search',(1,.97,.93))}
EMC={'em_head':(1,.94,.86),'em_tail':(1,.03,.015),'em_brake':(1,.035,.015),'em_ind':(1,.42,.03),'em_rev':(1,.96,.90),'em_taxi':(1,.78,.28),'em_blue':(.03,.16,1),'em_red':(1,.025,.015),'em_lamp':(1,.93,.82)}
r3=lambda p,n=3: [round(float(x),n) for x in p]
def lights_of(v):
    out=[]; seen={}
    for p in v.parts:
        n=p['node']; 
        if not p['mat'].startswith('em_') or not(n.startswith('light') or n.startswith('sign') or n.startswith('beacon')): continue
        m=p['m']; a=np.linalg.norm(np.cross(m.V[m.F[:,1]]-m.V[m.F[:,0]],m.V[m.F[:,2]]-m.V[m.F[:,0]]),axis=1); c=m.V[m.F].mean(1); fn=m.fnormals(); seen.setdefault((n,p['mat']),[]).append((c,a,fn))
    for (n,mat),L in seen.items():
        c=np.concatenate([q[0] for q in L]); a=np.concatenate([q[1] for q in L]); fn=np.concatenate([q[2] for q in L]); spread=(c[:,0].max()-c[:,0].min())>.45 and not n.endswith(('_l','_r')) and not n.startswith('light_cabin'); 
        for sel in ([c[:,0]>0,c[:,0]<=0] if spread else [np.ones(len(c),bool)]):
            if not sel.any(): continue
            w=a[sel]/a[sel].sum(); pos=(c[sel]*w[:,None]).sum(0); base=n.replace('light_',''); k=next((q for q in LT if base.startswith(q)),None); typ='beacon' if mat in('em_blue','em_red') or n.startswith(('lightbar','beacon')) else 'sign' if n.startswith('sign') else LT[k][0] if k else 'marker'
            if mat=='em_ind' and typ not in('beacon','ind'): typ='marker'
            d={'head':(0,-.05,1),'fog':(0,-.08,1),'tail':(0,0,-1),'brake':(0,0,-1),'reverse':(0,-.1,-1),'cabin':(0,-1,0)}.get(typ) or r3(np.sign(pos[2])*np.array([0,0,1]) if abs(pos[2])>.2 else (np.sign(pos[0]),0,0)); lit=next((i for i,o in enumerate(out) if o['node']==n and o['type']==typ and np.linalg.norm(np.array(o['pos'])-pos)<.12),None)
            if lit is None: out.append(dict(type=typ,node=n,pos=r3(pos),dir=r3(d),color=r3(EMC.get(mat,(1,1,1)))))
    return out
def perf(mass,R,tq,idle,red,gears,final,cda,mu=.9,eff=.90,rot=1.06,drive=.6):
    """longitudinal simulation: (0-100 km/h s, top speed m/s, 0-50 s)"""
    xs=[a for a,_ in tq]; ys=[b for _,b in tq]; v=0.0; t=0.0; dt=.02; t100=t50=None; last=0
    while t<120:
        best=0
        for g in gears:
            rpm=v/R*g*final*30/math.pi
            if rpm>red: continue
            f=np.interp(max(rpm,idle*1.6),xs,ys)*g*final*eff/R; best=max(best,f)
        best=min(best,mu*mass*9.81*drive); a=(best-.5*1.2*cda*v*v-.013*mass*9.81)/(mass*rot); v+=a*dt; t+=dt
        if t50 is None and v>=13.89: t50=t
        if t100 is None and v>=27.78: t100=t
        if t>5 and v-last<1e-5: break
        last=v
    return (round(t100,1) if t100 else None),round(v,1),(round(t50,1) if t50 else None)
def record(v,make,model,cls,mass,R,W,cg,seats,hulls,paints=PAINTS_VAN,eng=None,gears=(),final=1.0,rev=3.6,drive='rwd',brake=3000,steer=35,susp=(.16,1.4,.35),grip=.95,cd=.42,area=3.0,exhaust=(),liveries=(),sound=None,spawn=1.0,joints=None,wheels=None,price=30000,tank=60,role=None,crumple=None,extra=None,name=None,hp=None,top=None):
    """write <id>.json.  joints {node:(type,axis,(min,max)[,extra])}: axis in vehicle space, except steering_wheel* / wiper* (given in the frame of the node, z = towards the driver / away from the glass); seats [(pos,yaw,door[,role])]"""
    lo,hi=v.bmin,v.bmax; vis=[p for p in v.parts if not p['node'].startswith(('mirror','light_cabin')) and p['mat'] not in('rubber',)]; Vb=np.concatenate([p['m'].V for p in v.parts if p['node'].split('_')[0] in('body','door','bumper','fender','bonnet','boot','tailgate','frame','hull')] or [p['m'].V for p in v.parts]); Vb=np.concatenate([p['m'].V for p in v.parts if not p['node'].startswith(('mirror','flag','antenna'))]) if cls in('moto','scooter','bicycle','jetski','boat','heli','glider','atv','surfboard','trimoto') else Vb; a,b=Vb.min(0),Vb.max(0)
    if wheels is None:
        wheels=[]
        for n,d in v.nodes.items():
            if n.startswith('wheel_'): f=n.split('_')[1][0]=='f'; e=d['extra']; wheels.append(dict(node=n,pos=r3(d['p']),r=e.get('r',R),w=e.get('w',W),steer=e.get('steer',f),drive=e.get('drive',drive=='awd' or (drive=='fwd')==f and drive!='none'),brake=e.get('brake',True),**({'twin':e['twin']} if 'twin' in e else {})))
    zs=sorted({round(w['pos'][2],3) for w in wheels}); wb=(zs[-1]-zs[0]) if len(zs)>1 else 0; xs=[abs(w['pos'][0]) for w in wheels]; tr=2*max(xs) if xs else 0
    d=dict(id=v.id,make=make,model=model,name=name or f'{make} {model}',**{'class':cls},role=role or cls,mass=mass,dims=r3([b[0]-a[0],b[1],b[2]-a[2]]),bounds=dict(min=r3(lo),max=r3(hi)),wheelbase=round(wb,3),track=round(tr,3),wheelRadius=R,wheelWidth=W,cg=r3(cg))
    if eng:
        tq=eng.get('torque') or torque(eng['peak'],eng['rpk'],eng['idle'],eng['red'],eng.get('flat',.35),eng.get('diesel',False)); d['engine']=dict(torque=tq,idle=eng['idle'],redline=eng['red'],type=eng.get('type','diesel' if eng.get('diesel') else 'petrol'),inertia=eng.get('inertia',round(.0009*eng.get('peak',max(q[1] for q in tq))+.02,3)),powerKw=round(max(x*y for x,y in tq)*math.pi/30/1000,1)); d['gears']=list(gears); d['reverse']=rev; d['final']=final; acc,ts,t50=perf(mass+75,R,tq,eng['idle'],eng['red'],gears,final,cd*area,drive={'rwd':.62,'fwd':.6,'awd':1}.get(drive,1)) if R>0 else (None,top,None); d['topSpeed']=round(min(ts,top) if top else ts,1); d['accel']=acc; d['accel50']=t50
    elif top: d['topSpeed']=top
    d.update(drive=drive,brakeTorque=brake,brakeDist=round(27.78**2/(2*9.81*grip*.92),1) if grip>0 else None,steerMax=steer,suspension=dict(travel=susp[0],freq=susp[1],damping=susp[2]),tyre=dict(grip=grip,wet=round(grip*.78,2),sand=.45),drag=cd,frontalArea=area,wheels=wheels,seats=[dict(pos=r3(s[0]),yaw=s[1],door=s[2],role=s[3] if len(s)>3 else ('driver' if i==0 else 'front' if s[0][2]>.6 else 'bench')) for i,s in enumerate(seats)])
    J=[]; D=[]
    for n,j in (joints or {}).items():
        if n not in v.nodes: raise KeyError(n)
        ty,ax,(mn,mx)=j[:3]; e=j[3] if len(j)>3 else {}; Rn=v.nodes[n]['R']; ax=unit(np.asarray(ax,float)); ax=Rn@ax if n.startswith(('steering_wheel','wiper')) else ax; q=dict(node=n,type=ty,pivot=r3(v.nodes[n]['p']),axis=r3(ax,4),axisLocal=r3(Rn.T@ax,4),min=mn,max=mx,**e)
        if n=='steering_wheel': P=np.concatenate([p['m'].V for p in v.parts if p['node']==n and p['mat']=='leather'])-v.nodes[n]['p']; q['radius']=round(float(np.linalg.norm(P-np.outer(P@ax,ax),axis=1).mean()),3)   # middle of the rim
        (D if n.startswith(('door','tailgate','boot','ramp')) else J).append(q)
    d['doors']=D; d['joints']=J; d['lights']=lights_of(v); d['exhaust']=[r3(x) for x in exhaust]; d['hulls']=hulls
    if crumple is None:
        fz=zs[-1] if zs else b[2]*.6; rz=zs[0] if zs else a[2]*.6; cy=(a[1]+b[1])/2
        crumple=[dict(name='front',min=r3([a[0],a[1],fz]),max=r3([b[0],min(cy+.3,b[1]),b[2]]),depth=.45,k=1.0),dict(name='rear',min=r3([a[0],a[1],a[2]]),max=r3([b[0],b[1],rz]),depth=.40,k=.8),dict(name='left',min=r3([b[0]-.35,a[1],rz]),max=r3([b[0],b[1],fz]),depth=.22,k=1.5),dict(name='right',min=r3([a[0],a[1],rz]),max=r3([a[0]+.35,b[1],fz]),depth=.22,k=1.5),dict(name='roof',min=r3([a[0],b[1]-.35,rz]),max=r3([b[0],b[1],fz*.6]),depth=.20,k=1.2)]
    d['crumple']=crumple; d['paints']=paints if paints and isinstance(paints[0],dict) else [dict(name=n,rgb=r3(c,4),weight=w) for n,c,w in paints]
    if liveries: d['liveries']=[dict(name=l[0],set=f'tex/vehicles/{l[1]}.gtex',weight=l[2],**(l[3] if len(l)>3 else {})) for l in liveries]
    d['sound']=sound or dict(type='petrol',cyl=4); d['spawnWeight']=spawn; d['tank']=tank; d['price']=price; d.update(extra or {}); write(v.id,d); print(' json',v.id,'dims',d['dims'],'top',d.get('topSpeed'),'0-100',d.get('accel'),'0-50',d.get('accel50'),'kW',d.get('engine',{}).get('powerKw'),'lights',len(d['lights']),flush=True); return d
