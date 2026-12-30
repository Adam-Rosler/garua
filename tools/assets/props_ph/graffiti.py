"""Original street lettering for the roller shutters: throw-ups built from puffed-up glyphs (outline, block shadow, fades, shines, drips, overspray) and marker tags, composited over the clean shutter maps."""
import math, numpy as np, cv2
from PIL import Image, ImageDraw
from art import F, hexc, noise
def E(r): r=max(int(round(r)),0); return cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,)*2)
def dil(m,r): return cv2.dilate(m,E(r)) if r>=.5 else m
def ero(m,r): return cv2.erode(m,E(r)) if r>=.5 else m
def blur(m,s): return cv2.GaussianBlur(m,(0,0),s)
def shift(m,x,y): return cv2.warpAffine(m,np.float32([[1,0,x],[0,1,y]]),(m.shape[1],m.shape[0]))
def C(c): return np.array(hexc(c),np.float32)/255 if isinstance(c,str) else np.asarray(c,np.float32)
class Wall:
    """colour + coverage canvas, 1 unit = 1 texel of the 2048 px map"""
    def __init__(s,w,h,seed=1): s.w,s.h=w,h; s.c=np.zeros((h,w,3),np.float32); s.a=np.zeros((h,w),np.float32); s.r=np.random.default_rng(seed); s.seed=seed
    def on(s,m,c): m=m[...,None]; s.c=s.c*(1-m)+(C(c) if not(isinstance(c,np.ndarray) and c.ndim==3) else c)*m; s.a=s.a+(1-s.a)*m[...,0]
    def glyph(s,ch,fam,z,x,y,rot=0,sx=1.,sy=1.,wt=None):
        f=F(fam,z,wt); q=int(z*1.7); g=Image.new('L',(2*q,2*q),0); b=f.getbbox(ch,anchor='ls'); ImageDraw.Draw(g).text((q-(b[0]+b[2])/2,q-(b[1]+b[3])/2),ch,font=f,fill=255,anchor='ls'); a=math.radians(rot); M=np.array([[math.cos(a)*sx,-math.sin(a)*sy],[math.sin(a)*sx,math.cos(a)*sy]]); t=np.array([x,y])-M@[q,q]; return cv2.warpAffine(np.asarray(g).astype(np.float32)/255,np.float32(np.c_[M,t]),(s.w,s.h),flags=cv2.INTER_LINEAR)
    def fog(s,m,rad,n,c,r0=.5,r1=1.3):
        """overspray: fine droplets around the painted shape"""
        d=cv2.distanceTransform((m<.5).astype(np.uint8),cv2.DIST_L2,3); p=np.exp(-d/rad)*(m<.5); p=p.ravel()/max(p.sum(),1e-6); o=np.zeros((s.h,s.w),np.float32); [cv2.circle(o,(int(i%s.w),int(i//s.w)),0 if s.r.random()<.8 else 1,float(s.r.uniform(.25,.8)),-1,cv2.LINE_AA) for i in s.r.choice(p.size,n,p=p)]; s.on(blur(o,.6)*.8,c)
    def drip(s,x,y,l,w,c):
        o=np.zeros((s.h,s.w),np.float32); k=[(int(x+s.r.normal(0,.6)),int(y+l*t)) for t in np.linspace(0,1,7)]; [cv2.line(o,a,b,1,max(1,int(round(w*(1-.45*i/6)))),cv2.LINE_AA) for i,(a,b) in enumerate(zip(k,k[1:]))]; cv2.circle(o,k[-1],max(1,int(w*.62)),1,-1,cv2.LINE_AA); s.on(blur(o,.6)*.92,c)
    def throw(s,word,fam,W,H,x,y,cols,line='#16161a',lw=7,puff=.03,lap=.90,dx=-14,dy=16,block='#1d1b22',halo=None,wt=None,drips=5,shine=True,bounce=.05):
        """puffy throw-up, letters W wide and H high, centred at x,y; cols: colours from top to bottom of the fill; puff: swelling as a share of the letter height"""
        r=s.r; z=300; f=F(fam,z,wt); adv=[f.getlength(q) for q in word]; sx=W/(sum(adv)*lap+adv[-1]*(1-lap)); cap=f.getbbox('H',anchor='ls'); sy=H/(cap[3]-cap[1]); X=x-W/2; G=[]; z=min(H,W/len(word)*1.6)
        for i,(q,w) in enumerate(zip(word,adv)):
            g=s.glyph(q,fam,300,X+w*sx/2,y+r.normal(0,bounce)*H,r.normal(0,3.5),sx*(1+r.normal(0,.04)),sy*(1+r.normal(0,.05)),wt); g=(g>.5).astype(np.float32); k=z*puff; g=blur(g,k*1.6); g=(g>.36).astype(np.float32); g=blur(g,1.2); G.append(g); X+=w*sx*lap
        U=np.max(G,0); O=dil(U,lw); n=max(abs(dx),abs(dy)); B=O.copy()
        for k in range(1,n+1,2): B=np.maximum(B,shift(O,dx*k/n,dy*k/n))
        if halo: s.fog(dil(B,lw*1.6),10,int(z*7),halo); s.on(blur(dil(B,lw*1.7),1.3),halo)
        s.on(blur(B,.8),block); yy=np.mgrid[0:s.h,0:s.w][0].astype(np.float32); t=np.clip((yy-(y-H*.5))/H,0,1)+.10*noise(s.h,s.w,z*.12,s.seed+3,3); t=np.clip(t,0,.9999)*(len(cols)-1); K=np.stack([C(c) for c in cols]); i0=t.astype(int); u=(t-i0)[...,None]; u=u*u*(3-2*u); G0=K[i0]*(1-u)+K[np.minimum(i0+1,len(cols)-1)]*u; G0=G0*(1+.05*noise(s.h,s.w,3,s.seed+4,3)[...,None])
        for i in s.r.permutation(len(G)) if len(G)<3 else [*range(0,len(G),2),*range(1,len(G),2)]:
            m=G[i]; s.on(blur(dil(m,lw),.7),line); s.on(blur(m,.7),G0.clip(0,1)); e=ero(m,z*.035); low=np.clip(e-shift(e,-z*.045,-z*.05),0,1); s.on(blur(low,z*.012)*.45,C(cols[-1])*.55)
            if shine: a=np.clip(e-shift(e,z*.028,z*.034),0,1); a*=(noise(s.h,s.w,z*.10,s.seed+20+i,2)>-.15); s.on(blur(a,.9)*.92,'#f6f3ee')
        ys,xs=np.where((O>.5)&(shift(O,0,-3)<.5))
        for _ in range(drips if len(xs) else 0): k=r.integers(len(xs)); s.drip(xs[k],ys[k]-3,r.uniform(.12,.5)*z,r.uniform(3,5.5),line)
        s.fog(O,7,int(z*4),line)
    def tag(s,txt,fam,z,x,y,c,rot=0,op=.94,soft=.7,sx=1.,sy=1.,drips=0,fat=0.,wt=None):
        """one-line hand style"""
        f=F(fam,z,wt); w=int(f.getlength(txt)+z); h=int(z*2.4); g=Image.new('L',(w,h),0); ImageDraw.Draw(g).text((w/2,h/2),txt,font=f,fill=255,anchor='mm'); a=math.radians(rot); M=np.array([[math.cos(a)*sx,-math.sin(a)*sy],[math.sin(a)*sx,math.cos(a)*sy]]); t=np.array([x,y])-M@[w/2,h/2]; m=cv2.warpAffine(np.asarray(g).astype(np.float32)/255,np.float32(np.c_[M,t]),(s.w,s.h),flags=cv2.INTER_AREA); m=blur(dil(m,fat),soft); m=np.clip(m*(1+.10*noise(s.h,s.w,9,s.seed+int(x+y),2)),0,1)*op; s.on(m,c); ys,xs=np.where((m>.5)&(shift(m,0,-3)<.5))
        for _ in range(drips if len(xs) else 0): k=s.r.integers(len(xs)); s.drip(xs[k],ys[k]-2,s.r.uniform(.3,1.1)*z,max(1.5,z*.035),c)
    def cloud(s,x,y,rx,ry,c,seed=0,op=.95): yy,xx=np.mgrid[0:s.h,0:s.w].astype(np.float32); q=1.15-np.hypot((xx-x)/rx,(yy-y)/ry)+.15*noise(s.h,s.w,46,s.seed+30+seed,4); m=np.clip(q*12,0,1)*op; s.on(m,c); s.fog(m,14,int(rx*6),c)
def paint(d,b,wall,rot,seed=1,wear=.02,rough=.46):
    """spray the wall into box b of the maps: the slats keep their light and dirt, grooves catch less paint"""
    from lab import worn
    x0,y0,x1,y1=b; c=np.ascontiguousarray(np.rot90(wall.c,-(rot//90))); a=np.ascontiguousarray(np.rot90(wall.a,-(rot//90))); base=d['albedo'][y0:y1,x0:x1].astype(np.float32)/255; l=base.max(2); s=l/max(float(np.percentile(l,60)),.05); s=np.clip(s,.25,1.12)
    a=a*(1-worn(*a.shape,seed,wear,14,.45))*np.clip((s-.35)/.45,.25,1); o=base*(1-a[...,None])+(c*.93+.012)*(s**.95)[...,None]*a[...,None]; o*=1-.07*(np.clip(noise(*a.shape,60,seed+9,4),0,2)*a)[...,None]; d['albedo'][y0:y1,x0:x1]=(o.clip(0,1)*255+.5).astype(np.uint8)
    if d.get('orm') is not None: r=d['orm'][y0:y1,x0:x1].astype(np.float32); r[...,1]=r[...,1]*(1-a)+(rough*255+.25*(r[...,1]-128))*a; r[...,2]*=1-a; d['orm'][y0:y1,x0:x1]=r.clip(0,255).astype(np.uint8)
def clean(d,asset,mat):
    """start from the maps of the shutter without graffiti"""
    import core as K, tex as T
    M=K.srcmats(asset)[mat]['tex']; o=M.get('arm') or M.get('orm'); d['albedo'][:]=T.fit(T.rd(M['albedo']),2048)
    if o and d.get('orm') is not None: d['orm'][:]=T.fit(T.rd(o),2048)
    if M.get('normal') and d.get('normal') is not None: d['normal'][:]=T.fit(T.rd(M['normal']),2048)
