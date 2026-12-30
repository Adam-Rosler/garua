"""Label drawing kit used by labels.py: a small 2x supersampled canvas (premultiplied RGBA) plus wiping / placing / wearing of prints on 2048 px source maps.
All artwork is original, all brands are invented."""
import math, random, numpy as np, cv2
from PIL import Image, ImageDraw
import art as A
from art import F, hexc, noise
SS=2
def col(c):
    if c is None: return None
    c=(hexc(c) if len(c)==7 else hexc('#'+''.join(q*2 for q in c[1:4]))) if isinstance(c,str) else tuple(int(v) for v in c); return c+(255,) if len(c)==3 else c
class Lab:
    """label canvas, coordinates in texels of the 2048 px map"""
    def __init__(s,w,h,bg=None,r=0):
        s.w,s.h=int(round(w)),int(round(h)); s.im=Image.new('RGBA',(s.w*SS,s.h*SS),(0,0,0,0)); s.d=ImageDraw.Draw(s.im)
        if bg: s.box(0,0,w,h,bg,r)
    def box(s,x0,y0,x1,y1,fill=None,r=0,out=None,lw=0):
        q=[x0*SS,y0*SS,max(x1*SS-1,x0*SS),max(y1*SS-1,y0*SS)]; k=dict(fill=col(fill),outline=col(out),width=max(1,int(round(lw*SS)))) if out else dict(fill=col(fill)); s.d.rounded_rectangle(q,radius=int(r*SS),**k) if r else s.d.rectangle(q,**k)
    def poly(s,p,fill=None,out=None,lw=2):
        p=[(x*SS,y*SS) for x,y in p]
        if fill: s.d.polygon(p,fill=col(fill))
        if out: s.d.line(p+p[:2],fill=col(out),width=int(round(lw*SS)),joint='curve')
    def line(s,p,c,lw=2): s.d.line([(x*SS,y*SS) for x,y in p],fill=col(c),width=max(1,int(round(lw*SS))),joint='curve')
    def ell(s,cx,cy,rx,ry=None,fill=None,out=None,lw=2):
        ry=rx if ry is None else ry; s.d.ellipse([(cx-rx)*SS,(cy-ry)*SS,(cx+rx)*SS,(cy+ry)*SS],fill=col(fill),**(dict(outline=col(out),width=max(1,int(round(lw*SS)))) if out else {}))
    def mask(s,m,x,y,c): s.im.paste(col(c) if not isinstance(c,Image.Image) else c.resize(m.size).convert('RGBA'),(int(round(x)),int(round(y))),m)
    def grad(s,draw,c0,c1,ang=90,x0=0,y0=0,x1=None,y1=None):
        """fill the shape painted by draw(ImageDraw on an 'L' mask, SS) with a linear gradient"""
        x1=s.w if x1 is None else x1; y1=s.h if y1 is None else y1; m=Image.new('L',s.im.size,0); draw(ImageDraw.Draw(m),SS); y,x=np.mgrid[0:s.im.size[1],0:s.im.size[0]].astype(np.float32); a=math.radians(ang); u=(x/SS-x0)/max(x1-x0,1)*math.cos(a)+(y/SS-y0)/max(y1-y0,1)*math.sin(a); u=np.clip(u,0,1)[...,None]; g=np.array(col(c0),np.float32)*(1-u)+np.array(col(c1),np.float32)*u; s.im.paste(Image.fromarray(g.astype(np.uint8),'RGBA'),(0,0),m)
    # ---- text
    def _tm(s,txt,f,tr=0,st=0):
        """mask of one line, returns (mask, baseline-origin offset, advance)"""
        d=ImageDraw.Draw(Image.new('L',(4,4)));
        if not tr: w=d.textlength(txt,font=f); xs=[0.]
        else:
            xs=[]; w=0.
            for c in txt: xs.append(w); w+=d.textlength(c,font=f)+tr
            w-=tr
        a,b=f.getmetrics(); p=int(st+f.size*.35)+2; m=Image.new('L',(int(w+2*p),int(a+b+2*p)),0); q=ImageDraw.Draw(m)
        if not tr: q.text((p,p+a),txt,font=f,fill=255,anchor='ls',stroke_width=st)
        else:
            for c,x in zip(txt,xs): q.text((p+x,p+a),c,font=f,fill=255,anchor='ls',stroke_width=st)
        return m,(p,p+a),w
    def t(s,x,y,txt,fam,size,c,a='mm',w=None,wt=None,out=None,ow=0,sh=None,rot=0,sk=0,sx=1.,tr=0):
        """text. a: anchor (l|m|r)(t|m|s) on cap height; w: shrink to this width; out/ow outline; sh=(dx,dy,colour) hard shadow; rot degrees clockwise, sk italic slant, sx horizontal scale, tr tracking"""
        f=F(fam,size*SS,wt); m,o,L=s._tm(txt,f,tr*SS)
        if w and L*sx>w*SS: k=w*SS/(L*sx); size*=k; tr*=k; f=F(fam,size*SS,wt); m,o,L=s._tm(txt,f,tr*SS)
        ch=-f.getbbox('H',anchor='ls')[1]; ax={'l':0,'m':L/2,'r':L}[a[0]]; ay={'t':-ch,'m':-ch/2,'s':0,'b':0}[a[1]]; ms=[]
        if sh: ms.append((s._tm(txt,f,tr*SS,int(ow*SS))[:2],sh[2],sh[0]*SS,sh[1]*SS))
        if out: ms.append((s._tm(txt,f,tr*SS,int(ow*SS))[:2],out,0,0))
        ms.append(((m,o),c,0,0))
        for (mm,oo),cc,dx,dy in ms:
            px,py=oo[0]+ax,oo[1]+ay
            if sx!=1 or sk or rot:
                R=math.radians(rot); W,H=mm.size; M=np.array([[math.cos(R),-math.sin(R)],[math.sin(R),math.cos(R)]])@np.array([[1,-sk],[0,1]])@np.array([[sx,0],[0,1]]); cs=np.array([[0-px,0-py],[W-px,0-py],[0-px,H-py],[W-px,H-py]])@M.T; lo=np.floor(cs.min(0))-1; hi=np.ceil(cs.max(0))+1; I=np.linalg.inv(M); sz=(int(hi[0]-lo[0]),int(hi[1]-lo[1])); T=(I[0,0],I[0,1],I[0,0]*lo[0]+I[0,1]*lo[1]+px,I[1,0],I[1,1],I[1,0]*lo[0]+I[1,1]*lo[1]+py); mm=mm.transform(sz,Image.AFFINE,T,Image.BICUBIC); s.mask(mm,x*SS+lo[0]+dx,y*SS+lo[1]+dy,cc)
            else: s.mask(mm,x*SS-px+dx,y*SS-py+dy,cc)
        return L*sx/SS
    def para(s,x,y,w,txt,fam,size,c,wt=None,lead=1.22,a='l',lines=99):
        f=F(fam,size*SS,wt); d=s.d; out=[];
        for par in txt.split('\n'):
            l=''
            for q in par.split(' '):
                if l and d.textlength(l+' '+q,font=f)>w*SS: out.append(l); l=q
                else: l=(l+' '+q).strip()
            out.append(l)
        for i,l in enumerate(out[:lines]): s.t({'l':x,'m':x+w/2,'r':x+w}[a],y+size*lead*(i+.5),l,fam,size,c,a+'m',wt=wt)
        return y+size*lead*len(out[:lines])
    def arc(s,cx,cy,r,txt,fam,size,c,mid=-90,down=False,wt=None,tr=0,out=None,ow=0,sh=None):
        """text along a circle; mid = angle of the text centre (deg, y down); down=True: reads left-to-right along the lower side"""
        f=F(fam,size*SS,wt); L=[s.d.textlength(q,font=f)/SS+tr for q in txt]; T=sum(L); k=-1 if down else 1; x=-T/2
        for q,l in zip(txt,L): an=mid+k*math.degrees((x+l/2)/r); q!=' ' and s.t(cx+r*math.cos(math.radians(an)),cy+r*math.sin(math.radians(an)),q,fam,size,c,'mm',wt=wt,rot=an+90*k,out=out,ow=ow,sh=sh); x+=l
    # ---- symbols
    def burst(s,cx,cy,r1,r2,n,fill,out=None,lw=2,ph=0): s.poly([((cx+(r1 if i%2==0 else r2)*math.sin(ph+math.pi*i/n)),(cy-(r1 if i%2==0 else r2)*math.cos(ph+math.pi*i/n))) for i in range(2*n)],fill,out,lw)
    def ean(s,x,y,w,h,seed,bg='#f4f2ec',fg='#141414',digits=True):
        r=random.Random(seed); D='775'+''.join(str(r.randrange(10)) for _ in range(9)); k=(10-sum(int(q)*(3 if i%2 else 1) for i,q in enumerate(D))%10)%10; D+=str(k); LC=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011']; P=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'][int(D[0])]; inv=lambda q:''.join('10'[int(z)] for z in q); bits='101'+''.join(LC[int(q)] if p=='L' else inv(LC[int(q)])[::-1] for q,p in zip(D[1:7],P))+'01010'+''.join(inv(LC[int(q)]) for q in D[7:])+'101'
        if bg: s.box(x,y,x+w,y+h,bg)
        m=w*.07; u=(w-2*m)/95; th=h*.17 if digits else 0
        for i,b in enumerate(bits):
            if b=='1': g=i<3 or i>91 or 45<=i<50; s.box(x+m+i*u,y+h*.05,x+m+(i+1)*u,y+h*(.97 if g else .95)-(th*.55 if g else th),fg)
        if digits:
            s.t(x+m*.55,y+h*.90,D[0],'Overpass',h*.17,fg)
            for i,q in enumerate(D[1:]): s.t(x+m+(6.5+7*i+(4 if i>5 else 0))*u,y+h*.90,q,'Overpass',h*.17,fg)
    def _icon(s,k,x,y,z,c,b):
        P=lambda p,f=c: s.poly([(x+u*z,y+v*z) for u,v in p],f)
        if k=='flame': P([(-.02,-.52),(.16,-.24),(.24,-.32),(.36,0),(.30,.26),(.14,.42),(-.14,.42),(-.32,.24),(-.34,-.02),(-.22,-.26),(-.14,-.10)]); P([(0,-.02),(.13,.16),(.12,.32),(0,.40),(-.13,.32),(-.12,.14)],b); s.line([(x-.36*z,y+.50*z),(x+.36*z,y+.50*z)],c,z*.07)
        elif k=='skull':
            s.ell(x,y-.12*z,.30*z,.28*z,c); s.box(x-.17*z,y+.06*z,x+.17*z,y+.26*z,c); s.ell(x-.12*z,y-.08*z,.085*z,None,b); s.ell(x+.12*z,y-.08*z,.085*z,None,b); P([(0,.02),(.04,.10),(-.04,.10)],b); [s.line([(x+u*z,y+.16*z),(x+u*z,y+.26*z)],b,z*.03) for u in(-.08,0,.08)]
            for q in(-1,1): s.line([(x-.36*z*q,y+.28*z),(x+.36*z*q,y+.50*z)],c,z*.09)
        elif k=='bolt': P([(.10,-.55),(-.26,.06),(-.03,.06),(-.14,.52),(.26,-.12),(.03,-.12),(.22,-.55)])
        elif k=='ex': P([(-.09,-.50),(.09,-.50),(.055,.20),(-.055,.20)]); s.ell(x,y+.40*z,.095*z,None,c)
        elif k=='corr': s.box(x-.44*z,y+.30*z,x+.02*z,y+.40*z,c); P([(-.42,-.46),(-.02,-.30),(-.05,-.22),(-.45,-.38)]); P([(.42,-.46),(.06,-.30),(.09,-.22),(.45,-.38)]); [s.line([(x+u*z,y-.18*z),(x+u*z,y+(.02+q)*z)],c,z*.05) for u,q in((-.20,.18),(-.12,.05),(.20,.12),(.28,0))]; P([(.02,.22),(.42,.12),(.46,.24),(.10,.40)])
        elif k=='slip': s.ell(x-.02*z,y-.36*z,.09*z,None,c); s.line([(x-.02*z,y-.26*z),(x+.10*z,y+.02*z),(x-.12*z,y+.14*z),(x-.32*z,y+.06*z)],c,z*.11); s.line([(x+.10*z,y+.02*z),(x+.30*z,y+.20*z),(x+.42*z,y+.12*z)],c,z*.10); s.line([(x+.02*z,y-.18*z),(x+.26*z,y-.22*z)],c,z*.07); s.line([(x+.02*z,y-.18*z),(x-.22*z,y-.06*z)],c,z*.07); s.line([(x-.44*z,y+.34*z),(x+.44*z,y+.34*z)],c,z*.05)
    def haz(s,k,x,y,z,c='#141414',b='#f3c400',lw=.075):
        """warning triangle, y = centre, z = side"""
        h=z*.866; p=[(x,y-h*.58),(x+z/2,y+h*.42),(x-z/2,y+h*.42)]; s.poly(p,c); q=lw*z*1.9; s.poly([(x,y-h*.58+q),(x+z/2-q*.88,y+h*.42-q*.5),(x-z/2+q*.88,y+h*.42-q*.5)],b); s._icon(k,x,y+h*.10,z*.44,c,b)
    def ghs(s,k,x,y,z,c='#c8102e'): p=lambda r:[(x,y-r),(x+r,y),(x,y+r),(x-r,y)]; s.poly(p(z*.5),c); s.poly(p(z*.40),'#f7f5ef'); s._icon(k,x,y,z*.40,'#141414','#f7f5ef')
    def arrow(s,x,y,l,c,lw=6): k=1 if l>0 else -1; s.line([(x,y),(x+l-k*lw*2,y)],c,lw); s.poly([(x+l,y),(x+l-k*lw*3,y-lw*1.8),(x+l-k*lw*3,y+lw*1.8)],c)
    def octo(s,x,y,z,t1,t2=None):
        """Peruvian front-of-pack warning octagon (public regulation symbol)"""
        P=lambda r:[(x+r*math.cos(math.pi/8+i*math.pi/4),y+r*math.sin(math.pi/8+i*math.pi/4)) for i in range(8)]; s.poly(P(z*.54),'#f4f4f0'); s.poly(P(z*.51),'#0c0c0c'); s.poly(P(z*.46),None,'#f4f4f0',z*.018); s.t(x,y-z*(.17 if t2 else .11),'ALTO EN','Barlow Condensed',z*.17,'#f4f4f0',wt=800); s.t(x,y+z*(.03 if t2 else .10),t1,'Barlow Condensed',z*.23,'#f4f4f0',wt=800,w=z*.80); t2 and s.t(x,y+z*.23,t2,'Barlow Condensed',z*.17,'#f4f4f0',wt=800,w=z*.70)
    def evitar(s,x,y,w): s.box(x-w/2,y-w*.09,x+w/2,y+w*.09,'#0c0c0c',out='#f4f4f0',lw=w*.012); s.t(x,y,'EVITAR SU CONSUMO EXCESIVO','Barlow Condensed',w*.115,'#f4f4f0',wt=800,w=w*.9)
    def recycle(s,x,y,z,c='#222222'):
        for k in range(3):
            a=math.radians(120*k); R=lambda u,v:(x+z*(u*math.cos(a)-v*math.sin(a)),y+z*(u*math.sin(a)+v*math.cos(a))); s.poly([R(-.20,-.44),(R(.13,-.44)),R(.27,-.18),R(.36,-.23),R(.27,.05),R(.02,-.05),R(.11,-.10),R(.03,-.27),R(-.10,-.27),R(-.22,-.06),R(-.38,-.15)],c)
    def tidy(s,x,y,z,c='#222222'): s.ell(x-.14*z,y-.40*z,.075*z,None,c); s.line([(x-.14*z,y-.28*z),(x-.16*z,y+.06*z),(x-.24*z,y+.46*z)],c,z*.10); s.line([(x-.15*z,y+.04*z),(x-.04*z,y+.46*z)],c,z*.09); s.line([(x-.13*z,y-.24*z),(x+.05*z,y-.06*z),(x+.17*z,y-.12*z)],c,z*.06); s.poly([(x+.10*z,y+.08*z),(x+.38*z,y+.08*z),(x+.34*z,y+.46*z),(x+.14*z,y+.46*z)],c); s.box(x+.20*z,y-.08*z,x+.27*z,y,c)
    def bubbles(s,n,x0,y0,x1,y1,r0,r1,c,seed=1,hi='#ffffff'):
        R=random.Random(seed)
        for _ in range(n): q=R.uniform(r0**.5,r1**.5)**2; x,y=R.uniform(x0,x1),R.uniform(y0,y1); s.ell(x,y,q,None,None,c,max(1.2,q*.09)); s.d.arc([(x-q*.62)*SS,(y-q*.62)*SS,(x+q*.62)*SS,(y+q*.62)*SS],195,255,fill=col(hi),width=max(1,int(q*.16*SS)))
    def legal(s,x,y,w,size,c,txt,**k): return s.para(x,y,w,txt,'Barlow Condensed',size,c,wt=400,lead=1.16,**k)
    def over(s,o,x,y):
        """paste another label or premultiplied array"""
        o=o.im if isinstance(o,Lab) else o; b=np.asarray(s.im).astype(np.float32); a=np.asarray(o).astype(np.float32); X,Y=int(x*SS),int(y*SS); h=min(a.shape[0],b.shape[0]-Y); w=min(a.shape[1],b.shape[1]-X); q=b[Y:Y+h,X:X+w]; b[Y:Y+h,X:X+w]=a[:h,:w]+q*(1-a[:h,:w,3:]/255); s.im=Image.fromarray(b.clip(0,255).astype(np.uint8),'RGBA'); s.d=ImageDraw.Draw(s.im)
    def arr(s): return (np.asarray(s.im).astype(np.float32).reshape(s.h,SS,s.w,SS,4).mean((1,3))/255).clip(0,1)   # box filter; PIL would un-premultiply
# ------------------------------------------------------------------ maps
def I(b): return [int(round(v)) for v in b]
def worn(h,w,seed,amt,s=16,scr=.5,edge=0.):
    """0..1 how much of a print is gone: flaking noise + scratches + rubbed border"""
    n=.62*noise(h,w,s,seed,3)+.38*noise(h,w,max(1.2,s/7),seed+1,3); r=np.random.default_rng(seed);
    if edge: y,x=np.mgrid[0:h,0:w]; e=np.minimum(np.minimum(x,w-1-x),np.minimum(y,h-1-y)); n=n+2.2*np.exp(-e/max(edge,1e-3))
    m=np.clip((n-np.quantile(n,1-amt))/.30,0,1) if amt>0 else np.zeros((h,w),np.float32); q=np.zeros((h,w),np.float32)
    for _ in range(int(scr*22*(h*w/360000)**.5)): x,y=r.uniform(0,w),r.uniform(0,h); L=r.uniform(.04,.35)*max(h,w); t=r.uniform(0,6.28); cv2.line(q,(int(x),int(y)),(int(x+L*math.cos(t)),int(y+L*math.sin(t))),float(r.uniform(.25,.9)),1,cv2.LINE_AA)
    return np.clip(m+q,0,1).astype(np.float32)
def bgof(a,k,s=4):
    """background of a print: big median at reduced scale"""
    h,w=a.shape[:2]; q=cv2.resize(a,(max(8,w//s),max(8,h//s)),interpolation=cv2.INTER_AREA); kk=max(3,int(k/s)|1); kk=min(kk,255); return cv2.resize(cv2.medianBlur(q,kk),(w,h),interpolation=cv2.INTER_CUBIC)
def wipe(d,b,k=90,thr=26,grow=7,solid=False,maps=('albedo',),seed=3):
    """remove a print: strokes are found against the median background and inpainted, dirt around them stays.  solid=True replaces the whole box by its background."""
    x0,y0,x1,y1=I(b); M=None
    for m in maps:
        if d.get(m) is None: continue
        a=d[m][y0:y1,x0:x1].copy(); g=bgof(a,k); df=np.abs(a.astype(np.int16)-g.astype(np.int16)).max(2);
        if M is None: M=(cv2.dilate((df>thr).astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(grow,grow)))>0) if not solid else np.ones(df.shape,bool)
        r=(a.astype(np.float32)-g)[~M]; sd=min(6.,float(r.std())) if r.size>50 else 2.; n=noise(y1-y0,x1-x0,1.1,seed,2)*sd*.8
        o=cv2.inpaint(a,(M*255).astype(np.uint8),6,cv2.INPAINT_TELEA) if not solid and M.mean()<.75 else g; f=cv2.GaussianBlur(M.astype(np.float32),(0,0),2)[...,None]; d[m][y0:y1,x0:x1]=np.clip(a*(1-f)+(o.astype(np.float32)+n[...,None])*f,0,255).astype(np.uint8)
    return M
def shade(d,b,k=70,lo=.55,hi=1.12,soft=2.):
    """relative brightness of the paper under a print (creases, grime), to be handed to put()"""
    x0,y0,x1,y1=I(b); g=d['albedo'][y0:y1,x0:x1].astype(np.float32).max(2); q=cv2.resize(g,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA); q=cv2.morphologyEx(q,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(int(k/2)|1,)*2)); q=cv2.GaussianBlur(q,(0,0),soft); q=cv2.resize(q,(x1-x0,y1-y0)); return np.clip(q/max(np.percentile(q,85),1),lo,hi)
def put(d,b,L,rot=0,wear=0.,seed=1,s=16,scr=.5,edge=0.,rough=None,metal=None,sh=None,tilt=0.,ink=False,dim=1.,grime=.10,op=1.,flat=0.,flip=False):
    """print a Lab (or premultiplied HxWx4 float array) into box b of the 2048 px maps.
    rot: 0/90/180/270 clockwise; tilt: extra degrees clockwise; ink: multiply (stamp) instead of covering; sh: shade map; rough/metal: values written into orm under the print; flat: 0..1 flatten the normal map; dim: brightness"""
    a=L.arr() if isinstance(L,Lab) else L; a=np.ascontiguousarray(np.rot90(a,-int(rot//90)%4)); a=a[:,::-1] if flip else a; x0,y0,x1,y1=I(b); h,w=y1-y0,x1-x0; a=np.ascontiguousarray(a)
    if a.shape[:2]!=(h,w): a=cv2.resize(a,(w,h),interpolation=cv2.INTER_AREA if a.shape[0]>h else cv2.INTER_CUBIC).clip(0,1)
    if tilt:
        q=math.radians(abs(tilt)); W,H=int(w*math.cos(q)+h*math.sin(q))+4,int(w*math.sin(q)+h*math.cos(q))+4; M=cv2.getRotationMatrix2D((w/2,h/2),-tilt,1.); M[:,2]+=[W/2-w/2,H/2-h/2]; a=cv2.warpAffine(a,M,(W,H),flags=cv2.INTER_CUBIC,borderValue=(0,0,0,0)).clip(0,1); x0-=(W-w)//2; y0-=(H-h)//2; h,w=H,W; sh=None
    N=d['albedo'].shape[0]; cx0,cy0,cx1,cy1=max(0,-x0),max(0,-y0),min(w,N-x0),min(h,N-y0); a=a[cy0:cy1,cx0:cx1]; sh=None if sh is None else sh[cy0:cy1,cx0:cx1]; x0+=cx0; y0+=cy0; h,w=a.shape[:2]; al=a[...,3:]
    k=(1-worn(h,w,seed,wear,s,scr,edge))[...,None]*op if wear or scr else np.full((h,w,1),op,np.float32); g=1-grime*np.clip(.5+.5*noise(h,w,34,seed+7,4),0,2.)[...,None]*.6 if grime else 1.
    base=d['albedo'][y0:y0+h,x0:x0+w].astype(np.float32)/255; c=a[...,:3]*g*dim*(1 if sh is None else sh[...,None])
    o=base*(1-k*al)+c*k if not ink else base*(1-k*(al-a[...,:3])); d['albedo'][y0:y0+h,x0:x0+w]=A.u8(o); q=(al*k)[...,0]
    if d.get('orm') is not None:
        r=d['orm'][y0:y0+h,x0:x0+w].astype(np.float32)
        if rough is not None: r[...,1]=r[...,1]*(1-q)+rough*255*q
        if metal is not None: r[...,2]=r[...,2]*(1-q)+metal*255*q
        d['orm'][y0:y0+h,x0:x0+w]=r.clip(0,255).astype(np.uint8)
    if flat and d.get('normal') is not None: r=d['normal'][y0:y0+h,x0:x0+w].astype(np.float32); d['normal'][y0:y0+h,x0:x0+w]=(r*(1-q[...,None]*flat)+np.array([128,128,255.])*q[...,None]*flat).astype(np.uint8)
    return q
def emboss(d,b,q,h=1.,soft=.9):
    """raise the print mask q (return value of put) out of the normal map by about h texels"""
    x0,y0,x1,y1=I(b); z=cv2.GaussianBlur(q.astype(np.float32),(0,0),soft)*h; gx=cv2.Sobel(z,cv2.CV_32F,1,0,ksize=3)/8*2; gy=cv2.Sobel(z,cv2.CV_32F,0,1,ksize=3)/8*2; n=d['normal'][y0:y1,x0:x1].astype(np.float32)/127.5-1; n[...,0]-=gx*n[...,2]; n[...,1]+=gy*n[...,2]; n/=np.maximum(np.linalg.norm(n,axis=2,keepdims=True),1e-6); d['normal'][y0:y1,x0:x1]=((n*.5+.5)*255+.5).clip(0,255).astype(np.uint8)
def like(d,b,rgb,tol,soft=1.2,close=0):
    """0..1 mask of texels close to rgb inside the box"""
    x0,y0,x1,y1=I(b); m=(np.abs(d['albedo'][y0:y1,x0:x1].astype(np.int16)-np.array(rgb)).max(2)<tol).astype(np.uint8)
    if close: m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(close|1,)*2))
    return cv2.GaussianBlur(m.astype(np.float32),(0,0),soft)
def recolor(d,b,m,rgb,keep=.9):
    """paint colour under mask m, keeping the relative brightness of what was there"""
    x0,y0,x1,y1=I(b); a=d['albedo'][y0:y1,x0:x1].astype(np.float32); l=a.mean(2,keepdims=True); k=m>.5; med=max(float(np.median(l[k])) if k.any() else 128.,8.); t=np.array(rgb,np.float32)*(1+(l/med-1)*keep); d['albedo'][y0:y1,x0:x1]=(a*(1-m[...,None])+t*m[...,None]).clip(0,255).astype(np.uint8)
def fill(d,b,a,m=None):
    """write float rgb image a (0..1) through mask m"""
    x0,y0,x1,y1=I(b); o=d['albedo'][y0:y1,x0:x1].astype(np.float32)/255; m=np.ones(o.shape[:2],np.float32) if m is None else m; d['albedo'][y0:y1,x0:x1]=A.u8(o*(1-m[...,None])+a*m[...,None])
def clear(d,b,rgb,tol=30,grow=9,s=8,seed=5,keepmask=None,thin=False):
    """erase everything in the box that is NOT the base colour: smooth fill from the remaining base texels + grain"""
    x0,y0,x1,y1=I(b); a=d['albedo'][y0:y1,x0:x1]; h,w=a.shape[:2]; M=(np.abs(a.astype(np.int16)-np.array(rgb)).max(2)>tol).astype(np.uint8); M=cv2.dilate(M if thin else cv2.morphologyEx(M,cv2.MORPH_OPEN,np.ones((3,3),np.uint8)),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(grow|1,)*2))
    if keepmask is not None: M[keepmask]=0
    q=cv2.resize(a,(w//s,h//s),interpolation=cv2.INTER_AREA); m=(cv2.resize(M.astype(np.float32),(w//s,h//s),interpolation=cv2.INTER_AREA)>.02).astype(np.uint8)*255; o=cv2.GaussianBlur(cv2.inpaint(q,m,4,cv2.INPAINT_TELEA),(0,0),1.2); o=cv2.resize(o,(w,h),interpolation=cv2.INTER_CUBIC).astype(np.float32); g=a[M==0].astype(np.float32); sd=min(5.,float((a.astype(np.float32)-cv2.GaussianBlur(a,(0,0),4)).std(2)[M==0].mean())+1.) if g.size else 2.; o+=noise(h,w,1.2,seed,2)[...,None]*sd; f=cv2.GaussianBlur(M.astype(np.float32),(0,0),1.5)[...,None]; d['albedo'][y0:y1,x0:x1]=np.clip(a*(1-f)+o*f,0,255).astype(np.uint8); return M
def clone(d,b,dx,dy,feather=14,maps=('albedo','normal','orm'),mask=None):
    """cover a box with the texture found at offset (dx,dy), feathered"""
    x0,y0,x1,y1=I(b); h,w=y1-y0,x1-x0; m=np.zeros((h,w),np.float32); f=feather; m[f:h-f,f:w-f]=1 if mask is None else mask[f:h-f,f:w-f]; m=cv2.GaussianBlur(m,(0,0),f/2.2)[...,None]
    for k in maps:
        if d.get(k) is None: continue
        s=d[k][y0+dy:y1+dy,x0+dx:x1+dx].astype(np.float32); t=d[k][y0:y1,x0:x1].astype(np.float32); d[k][y0:y1,x0:x1]=(t*(1-m)+s*m).astype(np.uint8)
def retext(d,b,rot,txt,fam,c,wt=None,k=None,thr=26,grow=7,pad=8,wp=True,h=1.,lead=1.3,sx=1.,a='m',tr=0,**kw):
    """replace a print by our own words, fitted into the same box; txt may be a list of lines"""
    x0,y0,x1,y1=I(b)
    if wp: wipe(d,(max(x0-pad,0),max(y0-pad,0),min(x1+pad,2048),min(y1+pad,2048)),k or 2.2*(min(x1-x0,y1-y0) if isinstance(txt,str) else min(x1-x0,y1-y0)/len(txt)),thr,grow)
    W,H=(y1-y0,x1-x0) if rot in(90,270) else (x1-x0,y1-y0); T=[txt] if isinstance(txt,str) else txt; n=len(T); f=F(fam,1000,wt); cap=-f.getbbox('H',anchor='ls')[1]/1000; z=H*h/(cap*(1+(n-1)*lead)); m=int(z*.34)+2; L=Lab(W+2*m,H+2*m)
    for i,q in enumerate(T): L.t(m+{'l':0,'m':W/2,'r':W}[a],m+H/2+(i-(n-1)/2)*z*cap*lead,q,fam,z,c,a+'m',wt=wt,w=W,sx=sx,tr=tr)
    kw={'grime':0,'wear':.03,'seed':x0+y0,**kw}; q=(x0-m,y0-m,x1+m,y1+m); return q,put(d,q,L,rot,**kw)
def mark(d,b,rot,txt,fam,c,h=1.2,wt=None,k=None,thr=(14,14),grow=7,pad=6,soft=.9,op=.7,wb=None,**kw):
    """replace a cast, moulded or stamped word: colour, roughness and relief are wiped (box wb if it differs), the new word goes in and is raised by h texels (negative = sunk)"""
    x0,y0,x1,y1=I(b); q=I(wb) if wb else (max(x0-pad,0),max(y0-pad,0),min(x1+pad,2048),min(y1+pad,2048)); k=k or 2.2*(min(x1-x0,y1-y0)/(1 if isinstance(txt,str) else len(txt))); wipe(d,q,k,thr[0],grow,maps=('albedo',)); wipe(d,q,k,thr[1],grow,maps=('orm',)); wipe(d,q,k,thr[1],grow,maps=('normal',)); retext(d,b,rot,txt,fam,c,wt,wp=False,op=op,**{'scr':0,**kw}); bb,m=retext(d,b,rot,txt,fam,c,wt,wp=False,**{**kw,'op':.002,'scr':0,'wear':0,'edge':0}); emboss(d,bb,m/.002,h,soft)       # paint wears off, the relief does not
def press(d,b,rot,txt,fam,h=1.2,wt=None,k=None,thr=9,grow=7,pad=6,soft=.8,wb=None,wp=True,**kw):
    """like mark() for a word that exists in the relief only: h texels raised (negative = sunk), colours stay"""
    x0,y0,x1,y1=I(b); q=I(wb) if wb else (max(x0-pad,0),max(y0-pad,0),min(x1+pad,2048),min(y1+pad,2048)); k=k or 2.2*(min(x1-x0,y1-y0)/(1 if isinstance(txt,str) else len(txt))); wp and wipe(d,q,k,thr,grow,maps=('normal',)); bb,m=retext(d,b,rot,txt,fam,'#000000',wt,wp=False,op=.002,**{'scr':0,'wear':0,**kw}); emboss(d,bb,m/.002,h,soft)
def mold(d,b,L,rot=0,h=1.2,soft=.8,flip=False):
    """relief of a whole label (alpha of L), without wear; the colours stay"""
    emboss(d,b,put(d,b,L,rot,op=.002,scr=0,grime=0,flip=flip)/.002,h,soft)
def sector(n,cx,cy,r0,r1,mid,half,soft=2.):
    """n x n mask of a ring segment; angles in degrees, y down"""
    y,x=np.mgrid[0:n,0:n]; r=np.hypot(x-cx,y-cy); a=np.degrees(np.arctan2(y-cy,x-cx)); return cv2.GaussianBlur(((np.abs((a-mid+180)%360-180)<half)&(r>r0)&(r<r1)).astype(np.float32),(0,0),soft)
def smooth(d,b,m=None,k=.9,grain=1.5,seed=11,s=1.):
    """flatten the relief under mask m (0..1, default: the box with a soft border) and leave a little grain (std in levels, s = size in texels)"""
    x0,y0,x1,y1=I(b); m=cv2.GaussianBlur(np.pad(np.ones((y1-y0-12,x1-x0-12),np.float32),6),(0,0),2.5) if m is None else m; n=d['normal'][y0:y1,x0:x1].astype(np.float32); g=np.stack([noise(y1-y0,x1-x0,s,seed+i,2)*grain for i in(0,1)]+[np.zeros((y1-y0,x1-x0),np.float32)],2); m=m[...,None]*k; d['normal'][y0:y1,x0:x1]=(n*(1-m)+(np.array([128,128,255.])+g)*m).clip(0,255).astype(np.uint8)
