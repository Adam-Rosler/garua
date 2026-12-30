"""vk.draw - skia canvas + procedural texture helpers"""
import os, math, numpy as np, cv2, skia
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../../../..')); FONT=ROOT+'/assets_src/vehicles/heavy/fonts'
def noise(n,lo,hi,seed=0,ax=1.0,ay=1.0,slope=0.0):
    """periodic band-limited noise, unit variance; lo/hi cycles per tile, ax/ay stretch"""
    from scipy import fft as sf
    r=np.random.default_rng(seed); f=np.fft.fftfreq(n)*n; q=np.sqrt((f[:n//2+1]*ax)[None]**2+(f*ay)[:,None]**2).astype(np.float32); m=np.exp(-(np.maximum(q-hi,0)/(hi*.25+1e-6))**2)*(1-np.exp(-(q/max(lo,.5))**4))
    if slope: m=m*np.where(q>0,np.maximum(q,.5)**-slope,0)
    a=sf.irfft2(sf.rfft2(r.standard_normal((n,n)).astype(np.float32),workers=2)*m,s=(n,n),workers=2); return ((a-a.mean())/a.std()).astype(np.float32)
def h2n(h,sx=1.0,sy=None):
    """height (px units scaled by s) -> OpenGL normal uint8, periodic"""
    sy=sx if sy is None else sy; dx=(np.roll(h,-1,1)-np.roll(h,1,1))*.5*sx; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*.5*sy; n=np.stack([-dx,dy,np.ones_like(h)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True); return np.clip(n*127.5+128,0,255).astype(np.uint8)
def srgb(l): l=np.clip(l,0,1); return (np.where(l<=.0031308,l*12.92,1.055*np.maximum(l,1e-9)**(1/2.4)-.055)*255+.5).astype(np.uint8)
def lin(s): s=np.asarray(s,np.float32); return np.where(s<=.04045,s/12.92,((s+.055)/1.055)**2.4)
def u8(a): return (np.clip(a,0,1)*255+.5).astype(np.uint8)
def rgb(l,shape): return np.broadcast_to(np.asarray(l,np.float32),(*shape,3)).copy()
# ------------------------------------------------------------------ skia helpers
class Cv:
    def __init__(s,w,h,bg=None): s.sf=skia.Surface.MakeRasterN32Premul(w,h); s.c=s.sf.getCanvas(); s.w,s.h=w,h; s.c.clear(skia.Color4f(*(bg or (0,0,0,0))))
    def P(s,col,a=1.0,stroke=0,blur=0,aa=True,cap=False):
        p=skia.Paint(AntiAlias=aa,Color=skia.Color4f(col[0],col[1],col[2],a)); 
        if stroke: p.setStyle(skia.Paint.kStroke_Style); p.setStrokeWidth(stroke)
        if cap: p.setStrokeCap(skia.Paint.kRound_Cap); p.setStrokeJoin(skia.Paint.kRound_Join)
        if blur: p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle,blur))
        return p
    def font(s,f,size):
        p=f'{FONT}/{f}.ttf'; assert os.path.exists(p),('missing font',f); return skia.Font(skia.Typeface.MakeFromFile(p),size)
    def text(s,t,x,y,f,size,col,a=1.0,align='c',stroke=0,sx=1.0,skew=0,blur=0,track=0):
        F=s.font(f,size); F.setScaleX(sx); F.setSkewX(skew); 
        if track:
            w=sum(F.measureText(c)+track for c in t)-track; x0=x-(w/2 if align=='c' else w if align=='r' else 0)
            for c in t: s.c.drawString(c,x0,y,F,s.P(col,a,stroke,blur,cap=stroke>0)); x0+=F.measureText(c)+track
            return w
        w=F.measureText(t); s.c.drawString(t,x-(w/2 if align=='c' else w if align=='r' else 0),y,F,s.P(col,a,stroke,blur,cap=stroke>0)); return w
    def rect(s,x0,y0,x1,y1,col,a=1.0,r=0,stroke=0,blur=0): s.c.drawRoundRect(skia.Rect.MakeLTRB(x0,y0,x1,y1),r,r,s.P(col,a,stroke,blur))
    def circle(s,x,y,r,col,a=1.0,stroke=0,blur=0): s.c.drawCircle(x,y,r,s.P(col,a,stroke,blur))
    def line(s,x0,y0,x1,y1,col,w=1,a=1.0,cap=True): s.c.drawLine(x0,y0,x1,y1,s.P(col,a,w,cap=cap))
    def poly(s,pts,col,a=1.0,stroke=0,close=True,smooth=False,cap=True,blur=0):
        p=skia.Path(); p.moveTo(*map(float,pts[0]))
        if smooth:
            q=[np.asarray(x,float) for x in pts]; n=len(q)
            for i in range(n if close else n-1):
                a0,a1,a2,a3=q[(i-1)%n] if close or i>0 else q[0],q[i],q[(i+1)%n],q[(i+2)%n] if close or i<n-2 else q[-1]; c1=a1+(a2-a0)/6; c2=a2-(a3-a1)/6; p.cubicTo(*c1,*c2,*a2)
        else:
            for x in pts[1:]: p.lineTo(*map(float,x))
        if close: p.close()
        s.c.drawPath(p,s.P(col,a,stroke,blur,cap=cap and stroke>0))
    def arc(s,x,y,r,a0,a1,col,w,a=1.0,cap=False): p=skia.Path(); p.addArc(skia.Rect.MakeLTRB(x-r,y-r,x+r,y+r),a0,a1-a0); s.c.drawPath(p,s.P(col,a,w,cap=cap))
    def arr(s):
        """float RGBA, unpremultiplied"""
        a=s.sf.makeImageSnapshot().toarray(colorType=skia.kRGBA_8888_ColorType,alphaType=skia.kUnpremul_AlphaType) if hasattr(skia,'kUnpremul_AlphaType') else np.array(s.sf.makeImageSnapshot()); return a.astype(np.float32)/255
