"""Close-up look at what is really shipped: decodes the GTEX files in public/ and lights them, no recipes and no cached previews involved.

closeup.py world  out.jpg [--px 512] [--cols 3] name...    each material: 1:1 texels | 2x2 repeats
closeup.py decals out.jpg [--px 700] [--cols 3] name...    each decal over a real material, blended with the formulas of docs/formats/textures.md
With the single name `all` the whole set is written as pages out_00.jpg, out_01.jpg, ... of --page 12 pictures.

Contact sheets (validate.py sheets) show repetition and scale; this shows edges, noise and other faults a player sees from one metre."""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from txlib import *
from gbin import read_gbin
import argparse
P=f'{ROOT}/public/tex'; FMT=('albedo','normal','orm')
SUN,SKY=np.array([1.0,.95,.86],F),np.array([.92,.98,1.06],F)
# surface below a decal, by its `surface` field; the wall gets a colour so that alpha edges show
WALL,ROAD,PAVE,ANY=('plaster_medium',(.62,.50,.33)),('asphalt_worn',None),('sidewalk_scored',None),('concrete_smooth',None)
ON_PAVEMENT={'gum','stain','leaf_litter','footprint','manhole','drain','sand','moss','dirt_edge'}

def maps(kind,name):
    """largest level of a shipped file -> linear albedo + alpha, normal xy, orm (r ao, g rough, b metal, a height), all at albedo size"""
    import texture2ddecoder as T
    m,A=read_gbin(f'{P}/{kind}/{name}.gtex'); out=[]
    for k in FMT:
        w=m['maps'][k]['width']; f=T.decode_bc5 if m['maps'][k]['format'].startswith('bc5') else T.decode_bc7
        out.append(np.frombuffer(f(A[f'{k}.0'].tobytes(),w,w),np.uint8).reshape(w,w,4)[...,[2,1,0,3]].astype(F)/255)
    a,n,o=out; return np.dstack([s2l(a[...,:3]),a[...,3:]]).astype(F),n[...,:2]*2-1,cv2.resize(o,(a.shape[1],a.shape[0]))

def light(a,n,o,L=(-.5,.5,.71)):
    """one sun, one sky, GGX highlight. a linear rgb, n = normal xy (+y up), o = ao, rough, metal"""
    N_=np.dstack([n,np.sqrt(np.clip(1-(n**2).sum(-1),.02,1))]); L=np.array(L,F); L/=np.linalg.norm(L); H=L+np.array([0,.24,.97],F); H/=np.linalg.norm(H)
    d=np.clip(N_@L,0,None)[...,None]; r=np.clip(o[...,1],.05,1)**2; q=np.clip(N_@H,0,1); G=(r*r/(np.pi*((q*q)*(r*r-1)+1)**2))[...,None]; M=o[...,2:3]; f0=.04*(1-M)+a*M; ao=o[...,:1]
    return a*(1-M)*(d*SUN+(.42+.12*N_[...,1:2])*ao*SKY)+f0*(np.minimum(G,25)*.22*d+.5*ao)

def label(im,text):
    b=np.full((20,im.shape[1],3),20,np.uint8); cv2.putText(b,text,(4,14),0,.42,(255,255,255),1,cv2.LINE_AA); return np.concatenate([im,b],0)
def srgb8(c): return (l2s(np.clip(c,0,1))*255+.5).astype(np.uint8)

def world(m,px):
    a,n,o=maps('world',m['name']); a=a[...,:3]; c=light(a,n,o); im=srgb8(c*min(2.4,max(.85,.30/max(float(lum(a).mean()),.02))))
    k=(im.shape[0]-px)//2 if px<im.shape[0] else 0; return label(np.concatenate([im[k:k+px,k:k+px],cv2.resize(np.tile(im,(2,2,1)),(px,px),interpolation=cv2.INTER_AREA)],1),f'{m["name"]} {m["metres"]:g}m')

def ground(m,px,ppm,tint):
    """px x px picture of a world material at ppm pixels per metre; only the piece that is seen is scaled"""
    e=px/ppm/m['metres']*1024; out=[]
    for x in maps('world',m['name']):
        w=x.shape[0]; k=int(np.ceil(e*w/1024))+2; i=(np.arange(k)+w*3//10)%w; x=x[i][:,i]; s=max(px,int(round(k*px/(e*w/1024)))); out.append(np.clip(cv2.resize(x,(s,s),interpolation=cv2.INTER_AREA if s<k else cv2.INTER_CUBIC),-1,1)[:px,:px].copy())
    a,n,o=out; a=np.clip(a[...,:3],0,1); return (a*np.array(tint,F)/np.array(m['avgAlbedo'],F) if tint else a),n,o[...,:3]

def decal(d,px,W,rain=.8):
    base,tint=WALL if d['surface']=='wall' else ANY if d['surface']=='any' else PAVE if d['kind'] in ON_PAVEMENT else ROAD
    w,h=d['size']; ppm=px/(max(w,h)*1.12); a,n,o=ground(W[base],px,ppm,tint); w,h=max(4,int(w*ppm)),max(4,int(h*ppm)); y,x=(px-h)//2,(px-w)//2; q=np.s_[y:y+h,x:x+w]
    da,dn,do=[cv2.resize(t,(w,h),interpolation=cv2.INTER_AREA if w<512 else cv2.INTER_LINEAR) for t in maps('decals',d['name'])]; al=da[...,3:]; A,B,C=al*d['wAlbedo'],al*d['wNormal'],al*d['wRough']; ao,ro,me=[o[q][...,i:i+1] for i in range(3)]
    if d['blend']=='wet':
        t=mix(.95,.40,rain); damp=smooth(t-.28,t-.10,al); pool=smooth(t,t+.15,al); a[q]*=1-.45*damp; ro=ro*(1-.55*damp); ro=ro*(1-pool)+.04*pool; n[q]*=1-pool
    else:
        a[q]=a[q]*(1-A)+da[...,:3]*A if d['blend']=='alpha' else a[q]*(1-A*(1-da[...,:3])); ro=ro*(1-C)+do[...,1:2]*C; me=me*(1-A)+do[...,2:3]*A; ao=ao*(1-al)+do[...,:1]*al; n[q]=n[q]*(1-B)+dn*B
    o[q]=np.concatenate([ao,ro,me],-1); return label(srgb8(light(a,n,o)*1.15),f'{d["id"]} {d["name"]} {d["size"][0]:g}x{d["size"][1]:g}m {d["blend"]}')

if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('kind',choices=('world','decals')); ap.add_argument('out'); ap.add_argument('names',nargs='+'); ap.add_argument('--px',type=int,default=0); ap.add_argument('--cols',type=int,default=3); ap.add_argument('--page',type=int,default=12); a=ap.parse_args(); cv2.setNumThreads(4)
    W={x['name']:x for x in json.load(open(f'{P}/world/manifest.json'))}; J=W if a.kind=='world' else {x['name']:x for x in json.load(open(f'{P}/decals/manifest.json'))}
    every=a.names==['all']; a.names=list(J) if every else a.names; bad=[n for n in a.names if n not in J]
    if bad: sys.exit(f'unknown: {bad}')
    N_=a.page if every else len(a.names)
    for k in range(0,len(a.names),N_):
        T=[world(J[n],a.px or 512) if a.kind=='world' else decal(J[n],a.px or 700,W) for n in a.names[k:k+N_]]; out=f'{a.out[:-4]}_{k//N_:02d}{a.out[-4:]}' if every else a.out; c=len(T)
        while len(T)%a.cols: T.append(T[0]*0)
        jpg(out,np.concatenate([np.concatenate(T[i:i+a.cols],1) for i in range(0,len(T),a.cols)],0),91); print(out,c,flush=True)
