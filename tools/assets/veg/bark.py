"""Bark / fibre / pot materials: CC0 scans, low-frequency flattened, re-coloured -> public/tex/veg/bark_<name>.gtex  (1024 albedo+normal, 512 orm)
BARK[name] = (source, metres per repeat (u), target mean linear albedo, contrast, saturation keep, options)
options: ring, stain, dots, lid = strength of the horizontal wrinkles, the dark runs, the lenticels painted over a smooth scan, and the cap on its pale spots (weather())"""
import os, sys, json, numpy as np, cv2, concurrent.futures as cf
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..')); sys.path[:0]=[HERE,os.path.join(ROOT,'tools/common')]
import gtex; from leafscan import lin, enc
SRC=os.path.join(ROOT,'assets_src/veg')
BARK={
 'ficus':('ph:chinese_hackberry_bark',1.6,(.176,.158,.132),.80,.45,dict(ring=1.,stain=1.,dots=.8,lid=1.18,seed=1)),          # grey brown, ringed, stained by rain and soot
 'tipa':('acg:Bark001',1.2,(.150,.120,.092),1.0,.8,{}),                            # deeply fissured, dark grey brown
 'molle':('ph:bark_willow_02',1.7,(.165,.135,.105),.95,.7,{}),
 'jacaranda':('acg:Bark004',1.1,(.215,.180,.145),.95,.7,{}),
 'smooth':('ph:japanese_zelkova_bark',1.6,(.205,.182,.150),.9,.5,dict(ring=.6,stain=.6,dots=1.,lid=1.5,seed=2)),             # ponciana, tecoma, hibiscus
 'palm':('ph:palm_tree_bark',1.3,(.262,.230,.188),1.0,.8,{}),                      # ringed grey trunk (washingtonia / royal)
 'palmrough':('ph:palm_bark',1.6,(.150,.118,.085),1.0,.9,{}),
 'fibre':('ph:thatch_roof_angled',.54,(.200,.140,.085),1.0,.8,{}),
 'araucaria':('ph:sakura_bark',1.5,(.170,.135,.105),1.1,.6,{}),
 'eucalyptus':('ph:bark_bluegum',1.82,(.330,.285,.225),1.1,.8,{}),
 'cypress':('ph:chinese_cedar_bark',1.8,(.165,.120,.090),1.0,.6,{}),
 'olive':('ph:bark_willow',1.0,(.190,.165,.135),1.0,.45,{}),
 'ceibo':('ph:fever_tree_bark',1.36,(.165,.170,.105),.9,.6,{}),
 'grevillea':('acg:Bark012',1.1,(.155,.130,.105),1.0,.35,{}),
 'shrub':('acg:Bark002',.5,(.205,.170,.130),1.0,.7,{}),
}
def _rd(src):
    k,i=src.split(':'); d=f'{SRC}/ph_tex/{i}/' if k=='ph' else f'{SRC}/acg/{i}/{i}_2K-JPG_'; q=(lambda n:cv2.imread(d+n+'.jpg',-1))
    a=q('diff') if k=='ph' else q('Color'); n=q('nor') if k=='ph' else q('NormalGL'); r=q('rough') if k=='ph' else q('Roughness'); o=q('ao') if k=='ph' else q('AmbientOcclusion'); h=q('disp') if k=='ph' else q('Displacement'); g=lambda x:x if x is None or x.ndim==2 else x[...,0]
    return a[...,2::-1],n[...,2::-1],g(r),g(o),g(h)
def _noise(r,S,*parts):
    """wrapping noise from white noise blurred by (sigma_u, sigma_v, weight), std 1"""
    t=0
    for su,sv,w in parts: a=np.pad(r.normal(0,1,(S,S)).astype(np.float32),S//2,mode='wrap'); a=cv2.GaussianBlur(a,(0,0),sigmaX=su,sigmaY=sv)[S//2:-S//2,S//2:-S//2]; t=t+w*a/a.std()
    return t/t.std()
def _warp(a,dx,dy):
    S=a.shape[0]; y,x=np.mgrid[:S,:S].astype(np.float32); return cv2.remap(a,x+dx.astype(np.float32),y+dy.astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
def weather(c,n,opt):
    """wrinkles round the stem, lenticels and dark runs on a smooth bark; c linear albedo with mean 1 per channel, n 8 bit normal (+Y up).  u runs round the stem, v along it, 1024 px = 1.6 m"""
    S=c.shape[0]; r=np.random.default_rng(opt['seed']); st=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); L=c.mean(-1); lid=opt['lid']; over=st(L,lid*.9,lid*1.3)[...,None]
    c=c*(np.where(L>lid,lid+(L-lid)*.12,L)/np.maximum(L,1e-3))[...,None]; c=c*(1-.8*over)+c.mean(-1,keepdims=True)*(.8*over)                              # pale spots lose their height and their cold cast
    wy=9*_noise(r,S,(70,60,1.),(26,22,.45)); wx=5*_noise(r,S,(20,20,1.)); zone=np.clip(.62+.5*_noise(r,S,(80,60,1.),(30,26,.7)),.05,1.5)                 # the rings wander and fade in and out
    fold=_warp(_noise(r,S,(38,3.6,1.),(80,6.5,.9),(18,2.2,.6)),wx,wy); crease=_warp(_noise(r,S,(13,1.0,1.),(26,1.5,.8),(6,.8,.5)),wx,wy); line=np.clip(st(-crease,1.05,2.5)*.8+st(-fold,1.2,2.6)*.55,0,1)*zone*opt['ring']; fine=_noise(r,S,(2.2,1.1,1.),(7,3.5,.8)); mott=_noise(r,S,(6,9,1.),(16,22,1.),(3,3,.5))
    d=(r.random((S,S))<.0016).astype(np.float32); d=np.pad(d,S//2,mode='wrap'); dots=cv2.GaussianBlur(d,(0,0),sigmaX=3.4,sigmaY=1.3)[S//2:-S//2,S//2:-S//2]; dots=np.clip(_warp(dots,wx,wy)*2*np.pi*3.4*1.3*1.3,0,1)*np.clip(zone,0,1)*opt['dots']  # corky lenticels in rows
    run=_warp(_noise(r,S,(8,80,1.),(20,170,1.),(60,110,.9)),7*_noise(r,S,(18,26,1.)),0*wy); run=st(run+.38*mott,.35,2.3)*opt['stain']; patch=_noise(r,S,(60,50,1.),(20,24,.7))
    c=c*((1-.42*line)*(1+.15*patch)*(1+.07*mott)*(1+.06*fine)*(1+.20*dots)*(1+.05*fold*zone*opt['ring']))[...,None]; c=c*(1-run[...,None]*np.array([.50,.53,.56],np.float32))
    h=(1.5*fold+.55*crease)*zone*opt['ring']+1.5*dots+.45*fine-.8*line; g=np.stack([np.roll(h,1,1)-np.roll(h,-1,1),np.roll(h,-1,0)-np.roll(h,1,0)],-1)*.13; m=n.astype(np.float32)/127.5-1; z=np.maximum(m[...,2],.2); xy=m[...,:2]/z[...,None]+g; o=np.concatenate([xy,np.ones((S,S,1),np.float32)],-1); o/=np.linalg.norm(o,axis=-1,keepdims=True)
    return np.maximum(c,.02),((o*.5+.5)*255+.5).clip(0,255).astype(np.uint8)
def make(name,size=1024):
    src,m,tgt,con,sat,opt=BARK[name]; a,n,r,o,h=_rd(src); H,W=a.shape[:2]
    if H!=W: # non square scans: keep the square top part (they tile in u; v repeat uses the full height scaled)
        s=min(H,W); a,n,r,o,h=[None if x is None else cv2.resize(x,(s,s),interpolation=cv2.INTER_AREA) for x in(a,n,r,o,h)]
    a=lin(cv2.resize(a,(size,size),interpolation=cv2.INTER_AREA)); L=a@np.array([.3,.6,.1],np.float32)
    # flatten low frequencies with a wrap-around blur (no visible repetition along a trunk)
    P=size//2; Lw=np.pad(L,P,mode='wrap'); lo=cv2.GaussianBlur(Lw,(0,0),size/7)[P:-P,P:-P]; k=(lo.mean()/np.maximum(lo,1e-3))**.75; a=a*k[...,None]; L=L*k; mean=a.reshape(-1,3).mean(0); Lm=L.mean(); g=np.power(np.maximum(L/Lm,1e-3),con); hue=np.power(np.maximum(a/mean,1e-3),sat)/np.power(np.maximum(L/Lm,1e-3),sat)[...,None]
    c=g[...,None]*hue
    if opt: n=cv2.resize(np.ascontiguousarray(n),(size,size),interpolation=cv2.INTER_AREA); c,n=weather(c/c.reshape(-1,3).mean(0),n,opt)
    c=np.asarray(tgt,np.float32)*c; c*=np.asarray(tgt)/np.maximum(c.reshape(-1,3).mean(0),1e-4); c=np.clip(c,0,.95); alb=(enc(c)*255+.5).astype(np.uint8)
    f=os.path.join(ROOT,'public/tex/veg',f'bark_{name}.gtex'); ex={'metres':m,'source':src}
    b=gtex.make_set(f,albedo=alb,normal=np.ascontiguousarray(n),rough=np.ascontiguousarray(r) if r is not None else .85,ao=np.ascontiguousarray(o) if o is not None else 1.0,height=np.ascontiguousarray(h) if h is not None else .5,metal=0.0,size=size,orm_size=size//2,extra=ex); return name,b
if __name__=='__main__':
    with cf.ProcessPoolExecutor(5) as ex:
        for n,b in ex.map(make,sys.argv[1:] or list(BARK)): print('bark',n,round(b/1e6,2),'MB',flush=True)
