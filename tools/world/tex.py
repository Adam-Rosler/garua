"""Special-purpose ground textures of the world area (all procedural, no source images) -> public/tex/stream/*.gtex + manifest.json
 paint      road-marking coat with worn, cracked coverage (3 m)       lane   tyre tracks + oil line, u across one lane, v 8 m
 gutter     dust line along the kerb foot (u 0 = kerb)                grime  dirt at the foot of walls (u 0 = wall)
 soil, sand speckled spill from beds / beach over paving (u 0 = bed)  tar    bitumen crack sealing, u across 0.14 m
Run: tools/.venv/bin/python tools/world/tex.py [name ...]"""
import os, sys, json, numpy as np, cv2
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..')); sys.path[:0]=[os.path.join(ROOT,'tools/common')]
from gtex import make_set
OUT=os.path.join(ROOT,'public/tex/stream'); os.makedirs(OUT,exist_ok=True)
def noise(n,beta,seed,lo=1,hi=1e9,ax=1.,ay=1.):
    """tileable spectral noise, zero mean, unit deviation; ax,ay stretch it"""
    r=np.random.default_rng(seed); f=np.fft.fftfreq(n)*n; X,Y=np.meshgrid(f*ax,f*ay); k=np.hypot(X,Y); a=np.where((k>=lo)&(k<=hi),np.maximum(k,1e-6)**-beta,0); a[0,0]=0
    s=np.fft.ifft2(np.fft.fft2(r.standard_normal((n,n)))*a).real; return (s-s.mean())/s.std()
S=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def srgb(l): l=np.clip(l,0,1); return np.where(l<=.0031308,l*12.92,1.055*np.power(np.maximum(l,1e-9),1/2.4)-.055)
def crack(n,cells,seed,w):
    """tileable voronoi edge distance -> thin cracks"""
    r=np.random.default_rng(seed); g=max(2,int(round(cells**.5))); jj,ii=np.mgrid[:g,:g]; p=(np.stack([ii,jj],-1).reshape(-1,2)+.5+(r.random((g*g,2))-.5)*.78)*n/g; q=np.concatenate([p+[i*n,j*n] for i in(-1,0,1) for j in(-1,0,1)]); from scipy.spatial import cKDTree
    y,x=np.mgrid[:n,:n]; wx=noise(n,1.6,seed+1,2,60)*n*.012; wy=noise(n,1.6,seed+2,2,60)*n*.012; d,_=cKDTree(q).query(np.stack([x+wx,y+wy],-1).reshape(-1,2),k=2); e=(d[:,1]-d[:,0]).reshape(n,n); return 1-S(w*.4,w,e)
def ship(name,rgb,a,rough,metres,size,**k):
    al=np.concatenate([srgb(rgb),np.clip(a,0,1)[...,None]],2); al=(al*255+.5).astype(np.uint8); m=make_set(os.path.join(OUT,name+'.gtex'),albedo=al[...,:3],opacity=al[...,3],rough=rough if np.isscalar(rough) else (np.clip(rough,0,1)*255).astype(np.uint8),metal=0.,ao=1.,size=size,orm_size=size//2,**k)
    MAN[name]=dict(file=f'tex/stream/{name}.gtex',metres=metres,avg=[float(v) for v in rgb.reshape(-1,3).mean(0)]); cv2.imwrite(os.path.join(PREV,name+'.png'),np.concatenate([al[...,2::-1],np.repeat(al[...,3:],3,2)],1)); print(name,'alpha',round(float(a.mean()),3))
C=lambda *c:np.array(c,float)
def paint():
    n=1024; g=noise(n,.35,1,60,400); m=noise(n,1.5,2,2,40); f=noise(n,.9,3,10,160); cr=crack(n,70,4,3.2)*S(-.6,.6,noise(n,1.2,5,1,8)); wear=S(.75,2.0,g*.72+m*.55+f*.35)
    a=.97-.88*wear-.8*cr; a*=1-.10*S(.2,1.6,m); dirt=S(-.4,1.8,noise(n,1.3,6,2,60)+.35*g); c=C(.70,.69,.655)*(1-.30*dirt)[...,None]+C(.03,.02,.0)*dirt[...,None]*.2; ship('paint',c,a,.55+.25*dirt,3.,1024)
def lane():
    n=512; u=(np.arange(n)+.5)/n; U=np.repeat(u[None],n,0); st=noise(n,1.1,11,1,80,1.,7.); bl=noise(n,1.3,12,2,60,1.,2.5); w=np.exp(-((U-.27)/.085)**2)+np.exp(-((U-.73)/.085)**2); o=np.exp(-((U-.5)/.075)**2)
    drip=S(.9,2.1,noise(n,.8,13,8,90)+.5*bl); ao=np.clip(o*(.30+.16*st+.12*bl),0,.75)+o*drip*.35; aw=np.clip(w*(.20+.09*st+.05*bl),0,.5); a=1-(1-ao)*(1-aw); e=S(.0,.10,U)*S(1.,.90,U); mix=(ao/np.maximum(ao+aw,1e-3))[...,None]; ship('lane',C(.034,.031,.028)*mix+C(.066,.062,.057)*(1-mix),a*e,.62-.16*mix[...,0],1.,512)
def ribbon(name,c0,c1,seed,peak,fall,grain,rough):
    n=512; u=(np.arange(n)+.5)/n; U=np.repeat(u[None],n,0); e=noise(n,1.45,seed,1,40); f=noise(n,.55,seed+1,24,250); h=noise(n,1.2,seed+2,3,90); edge=fall+.17*e+.07*h; b=S(1.,.0,(U-.04)/np.maximum(edge,.08)); a=b*peak*(1-grain)+grain*S(.15,.75,b*1.35+f*.22-.12)*peak; a*=S(1.,.86,U); k=S(-1.3,1.4,h+.5*f)[...,None]; ship(name,C(*c0)*(1-k)+C(*c1)*k,a,rough,1.,512)
def tar():
    n=512; u=(np.arange(n)+.5)/n; U=np.repeat(u[None],n,0); wob=.10*noise(n,1.8,41,1,10,40.,1.); wid=.20+.05*noise(n,1.4,42,1,24,40.,1.); d=np.abs(U-.5-wob)/np.maximum(wid,.08); g=noise(n,.6,43,20,200); a=S(1.12,.92,d+.05*g); ship('tar',np.repeat((.018+.006*np.clip(g,-1,1))[...,None],3,2),a*.96,.42+.08*g,1.,512)
ALL=dict(paint=paint,lane=lane,gutter=lambda:ribbon('gutter',(.105,.088,.066),(.055,.047,.038),21,.80,.42,.45,.95),grime=lambda:ribbon('grime',(.060,.054,.046),(.030,.028,.025),25,.62,.46,.25,.9),soil=lambda:ribbon('soil',(.125,.090,.058),(.080,.055,.036),29,.95,.40,.85,.97),sand=lambda:ribbon('sand',(.30,.25,.18),(.24,.20,.145),33,.97,.50,.80,.97),tar=tar)
if __name__=='__main__':
    PREV=os.environ.get('PREV',os.path.join(ROOT,'geo/build/world/prev')); os.makedirs(PREV,exist_ok=True); mp=os.path.join(OUT,'manifest.json'); MAN=json.load(open(mp)) if os.path.exists(mp) else {}
    for k in sys.argv[1:] or ALL: ALL[k]()
    json.dump(MAN,open(mp,'w'),indent=0)
