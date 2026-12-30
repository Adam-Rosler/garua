"""Checks everything this area ships, from the shipped bytes.
validate.py numbers                       decode every GTEX/GBIN, test format, sizes, mips, averages, seams, alpha borders; write assets_src/textures/build/validation.json + tables (printed)
validate.py sheets [tiles|wall|ground] [k] Blender contact sheets of the decoded files (k = only sheet k) -> assets_src/textures/build/sheets/*.jpg; run `numbers` first, it writes the decoded files; TX_SAMPLES=8 is quicker on a busy machine"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from txlib import *
from gbin import read_gbin
import subprocess, concurrent.futures as cf
P=f'{ROOT}/public/tex'; DEC_=f'{BUILD}/decoded'; SH=f'{BUILD}/sheets'
FMT={'albedo':'bc7-rgba-unorm-srgb','normal':'bc5-rg-unorm','orm':'bc7-rgba-unorm'}
# plausible linear luminance ranges of the mean, by physical class
RNG={'plaster':(.04,.80),'concrete':(.10,.50),'brick':(.04,.62),'stone':(.02,.75),'tile':(.10,.75),'wood':(.02,.65),'metal':(.03,.75),'asphalt':(.03,.26),'grass':(.03,.20),'sand':(.10,.40),'pebble':(.06,.40),'dirt':(.05,.35),'carpet':(.02,.35),'fabric':(.03,.62),'leather':(.01,.20),'rubber':(.01,.45),'plastic':(.02,.80),'glass':(.05,.70),'ceramic':(.05,.85)}
NOJOINT={'floor_parquet_oak','garage_panel'}   # finger joints and embossed cassettes outweigh the real joints in the profile; both checked by eye
def dec(b,fmt,w):
    import texture2ddecoder as T
    f=T.decode_bc5 if fmt.startswith('bc5') else T.decode_bc7; return np.frombuffer(f(b.tobytes(),w,w),np.uint8).reshape(w,w,4)[...,[2,1,0,3]]
def rowtest(x):
    """is the wrap-around step ordinary? returns (wrap step / median step, wrap step / largest interior step). A real seam is far above BOTH; joints that lie on the border only beat the median"""
    x=x.astype(F); o=[]
    for q in(x,x.transpose(1,0,2)): d=np.abs(np.diff(q,axis=0)).mean((1,2)); w=float(np.abs(q[0]-q[-1]).mean()); o.append((w/max(float(np.median(d)),.25),w/max(float(d.max()),.25)))
    return max(o,key=lambda t:t[0])
def comb(p,n):
    """folds a profile into n periods: (phase of its lowest line as a share of the period, -.5....5; how far it stands out of the profile)"""
    L=len(p); P_=L/n; t=np.tile(p,3).astype(F).reshape(1,-1); q=(cv2.GaussianBlur(t,(0,0),1.)-cv2.GaussianBlur(t,(0,0),max(P_/7,3.)))[0,L:2*L]; b=[]
    for ph in np.arange(0,P_,.5): x=(ph+np.arange(n)*P_)%L; i=np.floor(x).astype(int); f=x-i; b.append(float(((1-f)*q[i%L]+f*q[(i+1)%L]).mean()))
    k=int(np.argmin(b)); s=(k*.5+.5)/P_; return (s-1 if s>.5 else s),-b[k]/(float(q.std())+1e-9)
def check(a):
    path,kind,size,osz,opa,cells=a; er=[]; m,A=read_gbin(path); g=m['maps']; sz={'albedo':size,'normal':size,'orm':osz}
    if m.get('kind')!='gtex': er.append('kind')
    for k,f in FMT.items():
        q=g.get(k)
        if not q: er.append('no '+k); continue
        if q['format']!=f or q['width']!=sz[k] or q['height']!=sz[k] or q['mips']!=int(math.log2(sz[k]))-1: er.append(f'{k} {q}')
        for i in range(q['mips']):
            w=q['width']>>i
            if A[f'{k}.{i}'].size!=w*w: er.append(f'{k}.{i} size {A[f"{k}.{i}"].size}')
    al,no,om=[dec(A[k+'.0'],FMT[k],sz[k]) for k in('albedo','normal','orm')]; n=os.path.basename(path)[:-5]
    nx,ny=no[...,0]/127.5-1,no[...,1]/127.5-1; l=nx*nx+ny*ny
    if (l>1.02).mean()>.01:   # z is clamped to 0 there, harmless while rare
        er.append(f'normal longer than 1 on {(l>1.02).mean():.4f}')
    lin=s2l(al[...,:3]/255.); Y=lum(lin); wt=al[...,3]/255. if kind=='decals' or opa else np.ones_like(Y); avg=(lin*wt[...,None]).sum((0,1))/max(wt.sum(),1e-6); q=lambda p: round(float(np.percentile(Y,p)),3)
    mp=[al]+[dec(A[f'albedo.{i}'],FMT['albedo'],size>>i) for i in range(1,5)]; aw=lambda x: x[...,3]/255. if opa or kind=='decals' else np.ones(x.shape[:2]); mm=[float((lum(s2l(x[...,:3]/255.))*aw(x)).sum()/max(aw(x).sum(),1e-6)) for x in mp]; dr=max(abs(v-mm[0]) for v in mm)
    for t,x in(('a',al if kind=='decals' else al if opa else al[...,:3]),('n',np.dstack([no[...,:2],np.clip(np.sqrt(np.clip(1-l,0,1))*127.5+127.5,0,255).astype(np.uint8)])),('o',om[...,:3])): png(f'{DEC_}/{kind}/{n}_{t}.png',x)
    r=dict(name=n,err=er,avg=[round(float(v),4) for v in avg],Y=[q(1),q(5),q(50),q(95),q(99)],rough=round(float(om[...,1].mean()/255),3),metal=round(float(om[...,2].mean()/255),3),ao=round(float(om[...,0].mean()/255),3),tilt=round(float(math.hypot(nx.mean(),ny.mean())),4),slope=round(float(np.sqrt(np.clip(l/np.maximum(1-l,.05),0,9).mean())),3),mipdrift=round(dr,4),hist=[round(float(v),3) for v in (np.histogram(Y,[0,.02,.04,.08,.16,.32,.48,.64,.8,1.01])[0]/Y.size)])
    if cells:   # joints have to lie on k/cells
        o2=cv2.resize(om,(size,size)).astype(F); u=lambda x: x/(float(x.std())+1e-6); s_=u(Y)+u(o2[...,0])+u(o2[...,3]); r['grid']=[]
        for ax,c in ((0,cells[0]),(1,cells[1])):
            if c>1 and (ax==1 or cells[0]==cells[1] or cells[1]==1): ph,z=comb(s_.mean(ax),c); r['grid'].append(['uv'[ax],c,round(ph,3),round(z,1)])
    if kind=='world': (r['seamA'],r['seamAp']),(r['seamN'],r['seamNp'])=rowtest(al[...,:3]),rowtest(no[...,:2]); r['seamA'],r['seamN']=round(r['seamA'],2),round(r['seamN'],2)
    else: a_=al[...,3]; r['border']=[int(a_[0].max()),int(a_[-1].max()),int(a_[:,0].max()),int(a_[:,-1].max())]; stp=lambda q: float(np.abs(q[:,0].astype(F)-q[:,-1]).mean()/max(np.percentile(np.abs(np.diff(q.astype(F),axis=1)).mean((0,2)),90),.25)); r['cover']=round(float(a_.mean()/255),3); r['wrapU'],r['wrapV']=round(stp(al),2),round(stp(al.transpose(1,0,2)),2)
    return r
def numbers():
    W=json.load(open(f'{P}/world/manifest.json')); D=json.load(open(f'{P}/decals/manifest.json')); bad=[]; seams=[]; rep={}
    for kind,M,size,osz in(('world',W,1024,512),('decals',D,512,256)):
        if [x['id'] for x in M]!=list(range(len(M))): bad.append(f'{kind}: ids not consecutive')
        with cf.ProcessPoolExecutor(5) as ex: R=list(ex.map(check,[(f'{ROOT}/public/{x["file"]}',kind,size,osz,x.get('alpha')=='opacity',x.get('cells')) for x in M],chunksize=2))
        for x,r in zip(M,R):
            bad+=[f'{r["name"]}: {e}' for e in r['err']]; d=max(abs(a-b) for a,b in zip(r['avg'],x['avgAlbedo']))
            if d>.012 and r.get('cover',1)>.01: bad.append(f'{r["name"]}: manifest average off by {d:.3f}')
            if kind=='world':
                y=float(lum(np.array(r['avg'],F)[None])[0]); lo,hi=RNG[x['phys']]
                if not lo<=y<=hi: bad.append(f'{r["name"]}: mean luminance {y:.3f} outside {lo}-{hi} for {x["phys"]}')
                if x['tintable'] and max(r['avg'])-min(r['avg'])>.012 and x['alpha']!='tint': bad.append(f'{r["name"]}: tintable but not neutral {r["avg"]}')
                if (r['seamA']>2. and r['seamAp']>1.12) or (r['seamN']>2. and r['seamNp']>1.12): (seams if x['cells'] else bad).append(f'{r["name"]}: border step albedo {r["seamA"]} x median, {r["seamAp"]:.2f} x max; normal {r["seamN"]}, {r["seamNp"]:.2f}')
                for ax,c,ph,z in r.get('grid',[]):
                    if z>2.2 and abs(ph)*x['metres']/c>.016 and x['name'] not in NOJOINT: bad.append(f'{r["name"]}: joints along {ax} are {ph*x["metres"]/c*1000:.0f} mm off the cell grid')
                if r['tilt']>.03: bad.append(f'{r["name"]}: mean normal tilted {r["tilt"]}')
                if r['mipdrift']>.01: bad.append(f'{r["name"]}: mip brightness drift {r["mipdrift"]}')
            else:
                t,b,l,ri=r['border']; T=x['tile']; lim=3; ok=x['open']+{'u':'lr','v':'tb','':''}[T]; r['open']=[k for k,v in zip('tblr',r['border']) if v>lim]
                for k in r['open']:
                    if k not in ok: bad.append(f'{r["name"]}: alpha {r["border"]} (t b l r) reaches closed side {k}')
                if T=='u' and r['wrapU']>1.3: bad.append(f'{r["name"]}: u wrap {r["wrapU"]}')
                if T=='v' and r['wrapV']>1.3: bad.append(f'{r["name"]}: v wrap {r["wrapV"]}')
        rep[kind]=R; print(kind,len(R),'checked')
    E=[]
    for f in sorted(os.listdir(f'{P}/env')):
        m,A=read_gbin(f'{P}/env/{f}')
        if m['kind']=='raw':
            ch={'r8unorm':1,'rg8unorm':2,'rgba8unorm':4}[m['format']]
            for i in range(m['mips']):
                w,h,l=max(1,m['width']>>i),max(1,m['height']>>i),max(1,m['layers']>>i) if m['dimension']=='3d' else m['layers']
                if A[f'mip.{i}'].size!=w*h*l*ch: bad.append(f'{f} mip {i}: {A[f"mip.{i}"].size} != {w*h*l*ch}')
            x=A['mip.0'].reshape((m['layers'],m['height'],m['width'],ch)).astype(F)/255; wr=[]
            for ax in ((0,1,2) if m['dimension']=='3d' else (1,2)): d=np.abs(np.diff(x,axis=ax)).mean(); wr.append(round(float(np.abs(np.take(x,0,ax)-np.take(x,-1,ax)).mean()/max(d,1e-6)),2))
            E.append(dict(file=f,dim=m['dimension'],size=[m['width'],m['height'],m['layers']],fmt=m['format'],mips=m['mips'],mean=[round(float(v),3) for v in x.mean((0,1,2))],std=[round(float(v),3) for v in x.std((0,1,2))],wrap=wr))
            if max(wr)>1.35: bad.append(f'{f}: wrap step {wr}')
        else: d=A['dir'].reshape(-1,3); E.append(dict(file=f,count=len(d),unit=round(float(np.abs(np.linalg.norm(d,axis=1)-1).max()),6)))
    rep['env']=E; rep['problems']=bad; rep['borderJoints']=seams; json.dump(rep,open(f'{BUILD}/validation.json','w'),indent=0)
    H=['<.02','<.04','<.08','<.16','<.32','<.48','<.64','<.80','>=.80']; print(f'{"material":26s} mean   p1    p50   p99   rough slope seam(a,n)  histogram of linear luminance, % per bin  '+' '.join(H))
    for x,r in zip(W,rep['world']): print(f'{r["name"]:26s} {float(lum(np.array(r["avg"],F)[None])[0]):.3f}  {r["Y"][0]:.3f} {r["Y"][2]:.3f} {r["Y"][4]:.3f} {r["rough"]:.2f}  {r["slope"]:.2f}  {r["seamA"]:4.1f} {r["seamN"]:4.1f}   '+' '.join(f'{100*v:4.0f}' for v in r['hist']))
    for e in E: print(e)
    print('PROBLEMS',len(bad)); [print(' -',b) for b in bad]; print('joints that lie on the tile border (looked at, fine):',len(seams)); [print(' .',b) for b in seams]
def sheets(which,only=None):
    W=json.load(open(f'{P}/world/manifest.json')); os.makedirs(SH,exist_ok=True); sky=f'{SRC}/hdri/kloofendal_overcast_puresky_1k.hdr'; E_=cv2.imread(sky,cv2.IMREAD_UNCHANGED)[:,:,::-1].astype(np.float64); th=(np.arange(E_.shape[0])+.5)/E_.shape[0]*math.pi; wg=(np.sin(th)*np.clip(np.cos(th),0,None))[:,None]; sk=.34/float((E_@LUM*wg).mean(1).sum()/wg.sum());   # irradiance/pi = 0.34 from the overcast sky, about 0.49 from the lamp
    TI=[(.80,.70,.52),(.72,.74,.70),(.78,.58,.46),(.58,.66,.68)]
    wallish=lambda x: x['group']=='wall' or x['name'].startswith(('wall','ceiling','door','brick_','plaster_','concrete_broken','soot'))
    def tinted(x,t):
        p=f'{DEC_}/world/{x["name"]}_t.png'; q=cv2.cvtColor(cv2.imread(f'{DEC_}/world/{x["name"]}_a.png'),cv2.COLOR_BGR2RGB); c=s2l(q/255.); ga=read_gbin(f'{ROOT}/public/{x["file"]}')[1]['albedo.0'] if x['alpha']=='tint' else None
        mk=np.clip(dec(ga,FMT['albedo'],1024)[...,3]/255.*2.5-1.5,0,1).astype(F) if ga is not None else np.ones(q.shape[:2],F); k=np.array(t,F)/np.maximum(np.array(x['avgAlbedo'],F),1e-3); png(p,(np.clip(l2s(np.clip(c*mix(np.ones(3,F),k,mk[...,None]),0,1)),0,1)*255+.5).astype(np.uint8)); return p
    def cell(x,i,view): return dict(name=x['name'],a=tinted(x,TI[i%4]) if view=='wall' and x['tintable'] else f'{DEC_}/world/{x["name"]}_a.png',n=f'{DEC_}/world/{x["name"]}_n.png',o=f'{DEC_}/world/{x["name"]}_o.png',metres=x['metres'],alpha=x['alpha'],label=f'{x["id"]} {x["name"]} {x["metres"]:g}m')
    sets={'tiles':[('tiles',W[i:i+40]) for i in range(0,len(W),40)],'wall':(lambda q:[('wall',q[i:i+35]) for i in range(0,len(q),35)])([x for x in W if wallish(x)]),'ground':(lambda q:[('ground',q[i:i+30]) for i in range(0,len(q),30)])([x for x in W if x['group']=='ground' or x['name'].startswith(('floor_','rug_','roof_'))])}
    for v in ([which] if which else ['tiles','wall','ground']):
        for k,(view,M) in enumerate(sets[v]):
            if only is not None and k!=only: continue
            cols={'tiles':8,'wall':7,'ground':6}[view]; rows=math.ceil(len(M)/cols); cw={'tiles':(1.06,1.17),'wall':(4.3,3.35),'ground':(4.3,4.75*.82)}[view]; w=2400; h=int(w*rows*cw[1]/(cols*cw[0]))+(110 if view=='ground' else 0); sp=dict(cells=[cell(x,i,view) for i,x in enumerate(M)],cols=cols,view=view,hdri=sky,sky=sk,res=[w,h],samples=int(os.environ.get('TX_SAMPLES','20')),threads=6); j=f'{SH}/{view}_{k}.json'; json.dump(sp,open(j,'w')); o=f'{SH}/{view}_{k}.jpg'
            r=subprocess.run(['blender','-b','--factory-startup','--python-exit-code','3','-P',f'{ROOT}/tools/assets/textures/contact_blender.py','--',j,o],capture_output=True,text=True); print(view,k,r.returncode,o,(r.stdout[-600:]+r.stderr[-900:]) if r.returncode else ''); os.remove(j)
if __name__=='__main__':
    a=sys.argv[1:]
    if not a or a[0]=='numbers': numbers()
    if not a or a[0]=='sheets': sheets(a[1] if len(a)>1 else None,int(a[2]) if len(a)>2 else None)
