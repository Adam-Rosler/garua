"""Lima dust on the leaf atlases.  python grade.py [atlas ...] [--print]
It hardly ever rains in Lima: street trees carry a grey-beige film of desert dust and soot.  Measured in the 5 cm aerial photo of the district (100,000 crowns), in open street photos and in photos of the species
from Lima, foliage has a linear red/green of 0.73-0.82 and blue/green of 0.40-0.50; clean leaves rendered with the leaf scans have 0.53 and 0.20 and look like fresh spring green.
Every leaf texel should look like  gain * leaf * (1-d) + DUST * d,  d wandering by +-45 % in patches; petals, bracts, wood and dry leaves get 30 % of it.  Dusty leaves are duller, so the roughness rises with d as well.
Two steps of the renderer lie between this file and the screen and are taken into account here.  (1) leafTone() in src/gfx/shaders/lighting.wgsl takes 44 % of the chroma from green pixels: what is stored is the colour BEFORE that step
(untone).  (2) The film curve deepens colours as a camera does: a crown whose reflectance has the r/g .75, b/g .48 of the photos arrives on the screen with .64/.36, brighter green than any street tree in Lima.  LOOK makes the
reflectance paler by just so much that the crowns on the screen have r/g .75, b/g .47 (disp() below is the display chain of the game for a clear day, checked against pictures of the running game: .65/.38 predicted, .65-.67/.38-.46 measured).
Runs after leafmips.py on all mips, opacity untouched.  Always computed from the ungraded maps, which are kept in assets_src/veg/build/<id>_raw.npz: repeatable, new amounts only need another run (models, fits and
pictures have to follow)."""
import os, sys, numpy as np, etcpak, cv2
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..')); sys.path[:0]=[HERE,os.path.join(ROOT,'tools/common')]
from gbin import read_gbin, write_gbin; from texview import decode; from leafscan import enc; import gtex
CACHE=os.path.join(ROOT,'assets_src/veg/build'); DUST=np.array([.280,.256,.206],np.float32)
G={ # atlas: (dust share, gain of the clean leaf)
 'ficus':(.13,1.06),'ficus_topiary':(.11,1.),'molle_costeno':(.12,.95),'tipa':(.12,.90),'jacaranda':(.12,.84),'ponciana':(.12,.84),'ceibo':(.12,.92),'grevillea':(.12,1.),'eucalyptus':(.05,.95),'olive':(.03,.95),'tecoma':(.11,.88),
 'cypress':(.10,1.),'araucaria':(.10,.95),'palm_phoenix':(.10,.80),'palm_washingtonia':(.10,.90),'palm_royal':(.10,.90),'banana':(.07,.90),'bougainvillea':(.11,.88),'hibiscus':(.12,1.),'shrub_a':(.10,.92),
 'shrub_b':(.12,1.12),'hedge':(.12,.95),'ivy_wall':(.13,1.),'iceplant_mat':(.06,.92),'reed_cliff':(.10,.95),'agave':(.04,.85),'papyrus':(.08,.95),'geranium_bed':(.06,.95),'flower_patch_a':(.06,.95),
 'flower_patch_b':(.06,.95),'salvia_red':(.05,.95),'agapanthus':(.06,.95),'alternanthera':(.05,.95),'lantana':(.08,.95),'grass_clump_a':(.10,1.15),'grass_clump_b':(.05,1.),'grass_clump_c':(.04,1.),'grass_blade_patch':(.07,.92),'weeds':(.10,.95),'fallen_leaves':(.05,1.),'potted':(.02,1.)}
def field(S,seed=5):
    """dust patches, mean 1, wraps round"""
    r=np.random.default_rng(seed); t=np.zeros((S,S),np.float32)
    for s,w in((S/64,.35),(S/22,.40),(S/8,.25)): n=np.pad(r.normal(0,1,(S,S)).astype(np.float32),S//2,mode='wrap'); n=cv2.GaussianBlur(n,(0,0),s)[S//2:-S//2,S//2:-S//2]; t+=w*n/n.std()
    t/=t.std(); return np.clip(1+.45*t,.15,2.)
def leafy(c):
    q=np.maximum(c[...,0],c[...,2])/np.maximum(c[...,1],1e-4); x=np.clip((1.25-q)/.30,0,1); return .3+.7*x*x*(3-2*x)
LW=np.array([.2126,.7152,.0722],np.float32); GREY=.56      # leafTone: share of the chroma that is left
def green(a): return np.clip((a[...,1]-np.maximum(a[...,0],a[...,2]))/np.maximum(a[...,1],1e-4)*4,0,1)
def tone(a): l=(a*LW).sum(-1,keepdims=True); return a+(l-a)*((1-GREY)*green(a))[...,None]
def untone(t):
    """colour that the renderer turns into t"""
    l=(t*LW).sum(-1,keepdims=True); lo=np.full(t.shape[:-1],GREY,np.float32); hi=np.ones_like(lo)
    for _ in range(9): s=(lo+hi)/2; up=1-(1-GREY)*green(np.maximum(l+(t-l)/s[...,None],0))<s; hi=np.where(up,s,hi); lo=np.where(up,lo,s)
    return np.maximum(l+(t-l)/hi[...,None],4e-4)
LOOK=np.array([1.14,1.,1.20],np.float32)
def look(c,w): y=c*(1+(LOOK-1)*w[...,None]); return y*((c*LW).sum(-1)/np.maximum((y*LW).sum(-1),1e-6))[...,None]      # w: how green (0..1); the brightness stays
def grade(c,d,gain):
    w=leafy(c); k=(w-.3)/.7; d=(d*w)[...,None]; return look(c*(1+(gain-1)*k[...,None])*(1-d)+DUST*d,k)
# ---- display chain of the game, clear day (src/gfx/shaders/final.wgsl, passes/post.ts, world/env.ts of 25 Dec, 05:00); only for checks
def _ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def _film(x,U=(1.04,.17,.31,1.08)):
    a,m,l,c=U; l0=(1-m)*l/a; S0=m+l0; S1=m+a*l0; w0=1-_ss(0,m,x); w2=(x>=S0)*1.; return m*(np.maximum(x,0)/m)**c*w0+(m+a*(x-m))*(1-w0-w2)+(1-(1-S1)*np.exp(-a/(1-S1)*(x-S0)))*w2
_I=np.array([[.890,.070,.040],[.040,.915,.045],[.045,.085,.870]]); _O=np.array([[1.106,-.071,-.035],[-.043,1.086,-.043],[-.046,-.088,1.134]])
def disp(c,contrast=1.8,sat=1.02):
    """exposed linear colour (1 = white) -> display values 0..1"""
    c=np.maximum(c,0)@_I.T; l=c@LW; f=_film(c); v=np.maximum((f+(np.minimum(c*(_film(l)/np.maximum(l,1e-6))[...,None],1)-f)*.25)@_O.T,0); v=np.where(v<.0031308,v*12.92,1.055*np.maximum(v,1e-6)**(1/2.4)-.055); v=v+(v*v*(3-2*v)-v)*(contrast-1); l=(v@LW)[...,None]; return np.clip(l+(v-l)*sat,0,1)
def run(id,verbose=True,out=None,par=None):
    f=os.path.join(ROOT,'public/tex/veg',id+'.gtex'); raw=os.path.join(CACHE,id+'_raw.npz'); m,a=read_gbin(f); a=dict(a)
    if 'dust' in m: z=np.load(raw); a.update({k:z[k] for k in z.files if '.' in k})
    else: np.savez(raw,**{k:np.asarray(v) for k,v in a.items() if k.split('.')[0] in('albedo','orm')})
    t=(out or f)+'.raw%d'%os.getpid(); write_gbin(t,m,a); d0,gain=par or G[id]; F=field(m['maps']['albedo']['width']); u=lambda x:(np.clip(x,0,1)*255+.5).astype(np.uint8); fs=lambda s:cv2.resize(F,(s,s),interpolation=cv2.INTER_AREA) if s!=F.shape[0] else F; st=[]
    try:
        o=decode(t,'orm',0); al=cv2.resize(decode(t,'albedo',0)[...,3].astype(np.float32)/255,o.shape[1::-1],interpolation=cv2.INTER_AREA); ao=float((o[...,0]/255.*al).sum()/al.sum()); p=float(np.clip(np.log(.80)/np.log(min(ao,.999)),.5,1.))      # dense mats: their own shade is not counted twice
        for k in range(m['maps']['albedo']['mips']):
            q=decode(t,'albedo',k); s=q.shape[0]; c=gtex._S[q[...,:3]] if hasattr(gtex,'_S') else None; g=grade(c,d0*fs(s),gain); 
            if k==0: v=q[...,3]>127; w=untone(g); st=[c[v].mean(0),w[v].mean(0),g[v].mean(0)]; m['avgAlbedo']=[float(x) for x in st[1]]
            b=np.ascontiguousarray(np.concatenate([u(enc(untone(g))),q[...,3:]],2)); a[f'albedo.{k}']=np.frombuffer(etcpak.compress_bc7(b.tobytes(),s,s),np.uint8)
        for k in range(m['maps']['orm']['mips']):
            q=decode(t,'orm',k); s=q.shape[0]; r=q[...,1].astype(np.float32)/255; x=q.copy(); x[...,1]=u(r+np.maximum(.84-r,0)*np.minimum(1.7*d0*fs(s),.4)); x[...,0]=u((q[...,0]/255.)**p); b=np.ascontiguousarray(x); a[f'orm.{k}']=np.frombuffer(etcpak.compress_bc7(b.tobytes(),s,s),np.uint8)
    finally: os.unlink(t)
    m['dust']=[d0,gain]; m['look']=[round(float(x),3) for x in LOOK]; m['leafTone']='before'; f=out or f; t=f+'.tmp%d'%os.getpid(); write_gbin(t,m,dict(sorted(a.items(),key=lambda e:e[1].size))); os.replace(t,f)
    if verbose: s=lambda c:f'{np.round(c,3)} r/g {c[0]/c[1]:.2f} b/g {c[2]/c[1]:.2f}'; print(f'dust {id} {d0:.2f} gain {gain:.2f}: {s(st[0])} -> stored {s(st[1])} -> lit {s(st[2])}  own shade {ao:.2f}^{p:.2f}',flush=True)
if __name__=='__main__':
    for i in [x for x in sys.argv[1:] if x[0]!='-'] or list(G): run(i)
