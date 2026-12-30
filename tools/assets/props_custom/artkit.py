"""Tiny SVG helpers for label / sign / poster artwork (all art original, OFL fonts)."""
import math, random, html
from fetch import SRC
ATL={}      # atlas -> list of items
_id=[0]
def uid(): _id[0]+=1; return f'i{_id[0]}'
def item(atlas,key,w,h,svg,rough=.55,metal=0.,relief=None,noise=1.): ATL.setdefault(atlas,[]).append(dict(key=key,w=int(w),h=int(h),svg=svg,rough=rough,metal=metal,relief=relief,noise=noise))
def T(s,x,y,sz,f='#111',font='Barlow Condensed',w=700,a='middle',L=None,ex='',sp=None):
    return f"<text x='{x}' y='{y}' font-size='{sz}' fill='{f}' font-family=\"'{font}'\" font-weight='{w}' text-anchor='{a}'"+(f" textLength='{L}' lengthAdjust='spacingAndGlyphs'" if L else '')+(f" letter-spacing='{sp}'" if sp is not None else '')+f" {ex}>{html.escape(str(s))}</text>"
def R(x,y,w,h,f,rx=0,ex=''): return f"<rect x='{x}' y='{y}' width='{w}' height='{h}' fill='{f}' rx='{rx}' {ex}/>"
def C(x,y,r,f,ex=''): return f"<circle cx='{x}' cy='{y}' r='{r}' fill='{f}' {ex}/>"
def EL(x,y,rx,ry,f,ex=''): return f"<ellipse cx='{x}' cy='{y}' rx='{rx}' ry='{ry}' fill='{f}' {ex}/>"
def P(d,f='none',ex=''): return f"<path d='{d}' fill='{f}' {ex}/>"
def PG(pts,f,ex=''): return "<polygon points='"+' '.join(f'{x:.2f},{y:.2f}' for x,y in pts)+f"' fill='{f}' {ex}/>"
def LN(x1,y1,x2,y2,c,w=1,ex=''): return f"<line x1='{x1}' y1='{y1}' x2='{x2}' y2='{y2}' stroke='{c}' stroke-width='{w}' {ex}/>"
def GR(s,tr='',ex=''): return f"<g transform='{tr}' {ex}>{s}</g>"
def LG(stops,x2=0,y2=1):
    i=uid(); return f"<defs><linearGradient id='{i}' x1='0' y1='0' x2='{x2}' y2='{y2}'>"+''.join(f"<stop offset='{o}' stop-color='{c}'/>" for o,c in stops)+"</linearGradient></defs>",f'url(#{i})'
def RG(stops,cx=.5,cy=.5,r=.6):
    i=uid(); return f"<defs><radialGradient id='{i}' cx='{cx}' cy='{cy}' r='{r}'>"+''.join(f"<stop offset='{o}' stop-color='{c}'/>" for o,c in stops)+"</radialGradient></defs>",f'url(#{i})'
def IM(n,x,y,w,h,ex=''): return f"<image href='file://{SRC}/pics/{n}.png' x='{x}' y='{y}' width='{w}' height='{h}' preserveAspectRatio='xMidYMid meet' {ex}/>"
def CLIP(shape,s): i=uid(); return f"<defs><clipPath id='{i}'>{shape}</clipPath></defs><g clip-path='url(#{i})'>{s}</g>"
def ARC(s,cx,cy,r,sz,f,font='Oswald',w=700,a0=-90,span=120,ex=''):
    """text on a circular arc centred at angle a0 (deg, svg)"""
    i=uid(); A=math.radians(a0-span/2);B=math.radians(a0+span/2); d=f"M{cx+r*math.cos(A):.2f},{cy+r*math.sin(A):.2f} A{r},{r} 0 {1 if span>180 else 0} 1 {cx+r*math.cos(B):.2f},{cy+r*math.sin(B):.2f}"
    return f"<defs><path id='{i}' d='{d}'/></defs><text font-size='{sz}' fill='{f}' font-family=\"{font}\" font-weight='{w}' text-anchor='middle' {ex}><textPath href='#{i}' startOffset='50%'>{html.escape(s)}</textPath></text>"
def BURST(cx,cy,r,n,f,ex=''): return P(''.join(f"M{cx},{cy}L{cx+r*math.cos(2*math.pi*(i-.25)/n):.1f},{cy+r*math.sin(2*math.pi*(i-.25)/n):.1f}L{cx+r*math.cos(2*math.pi*(i+.25)/n):.1f},{cy+r*math.sin(2*math.pi*(i+.25)/n):.1f}Z" for i in range(n)),f,ex)
def STAR(cx,cy,r,r2,n,f,ex=''): return PG([(cx+(r if i%2==0 else r2)*math.sin(math.pi*i/n),cy-(r if i%2==0 else r2)*math.cos(math.pi*i/n)) for i in range(2*n)],f,ex)
def BARCODE(x,y,w,h,seed=1,bg='#fff'):
    r=random.Random(seed); o=R(x,y,w,h,bg); u=w*.08; X=x+u
    while X<x+w-u: b=r.choice((1,1,2,3))*w/95; o+=R(round(X,2),y+h*.08,round(b,2),h*.68,'#111'); X+=b+r.choice((1,1,2))*w/95
    return o+T(''.join(str(r.randint(0,9)) for _ in range(13)),x+w/2,y+h*.95,h*.2,'#111','Overpass Mono',400,L=w*.8)
def LINES(x,y,w,n,dy,c='#333',sw=.8,seed=1,ragged=.3):
    r=random.Random(seed); return ''.join(LN(x,round(y+i*dy,2),round(x+w*(1-ragged*r.random()),2),round(y+i*dy,2),c,sw) for i in range(n))
def WAVE(x,y,w,a,n,c,sw,ex=''): return P('M'+' L'.join(f'{x+w*i/60:.1f},{y+a*math.sin(i/60*n*2*math.pi):.1f}' for i in range(61)),'none',f"stroke='{c}' stroke-width='{sw}' {ex}")
def NUTRI(x,y,w,h,seed=1,c='#111',bg='#fff'):
    """fake nutrition table"""
    r=random.Random(seed); o=R(x,y,w,h,bg,0,f"stroke='{c}' stroke-width='.6'")+T('Información nutricional',x+w/2,y+h*.09,h*.075,c,'Archivo Narrow',700,L=w*.9); n=9
    for i in range(n): yy=y+h*(.17+.09*i); o+=T(('Energía','Proteína','Grasa total','Saturada','Carbohidratos','Azúcares','Fibra','Sodio','Calcio')[i],x+w*.05,yy,h*.066,c,'Archivo Narrow',400,'start')+T(f'{r.randint(0,99)} g',x+w*.95,yy,h*.066,c,'Archivo Narrow',400,'end')+LN(x,yy+h*.02,x+w,yy+h*.02,c,.3)
    return o
def OCT(x,y,s,txt): 
    """front-of-pack warning octagon (generic)"""
    return PG([(x+s*math.cos(math.radians(22.5+45*i)),y+s*math.sin(math.radians(22.5+45*i))) for i in range(8)],'#111',"stroke='#fff' stroke-width='1.2'")+T('ALTO EN',x,y-s*.12,s*.36,'#fff','Archivo Narrow',700)+T(txt,x,y+s*.36,s*.42,'#fff','Archivo Narrow',700,L=s*1.35)
# ---- small pictograms (origin centre, unit size s)
def LLAMA(x,y,s,f): return GR(P('M-22,40 L-20,6 C-26,-2 -20,-10 -8,-10 L14,-10 L16,-40 L12,-50 L18,-47 L21,-54 L24,-46 C34,-44 38,-38 36,-34 L26,-33 L25,-2 C25,6 21,9 20,12 L20,40 L14,40 L12,14 L-8,14 L-14,40 Z',f),f'translate({x},{y}) scale({s/100})')
def PELICAN(x,y,s,f,b=None): return GR(P('M-6,44 L-4,24 C-26,22 -40,6 -44,-12 C-30,-4 -20,-6 -8,-12 C-2,-20 -4,-30 4,-38 C12,-46 24,-42 26,-34 C38,-32 48,-20 54,-2 C44,-8 34,-14 24,-20 C22,-8 26,2 20,12 C14,22 6,24 2,24 L4,44 Z',f)+P('M26,-34 C38,-32 48,-20 54,-2 C44,-4 34,-12 24,-20 Z',b or f)+C(19,-35,2.4,'#fff'),f'translate({x},{y}) scale({s/100})')
def FISH(x,y,s,f): return GR(P('M-46,0 C-24,-26 18,-26 34,-4 L52,-20 L48,2 L52,22 L34,6 C18,28 -24,26 -46,0Z',f)+C(-28,-4,3.4,'#fff')+P('M-10,-14 C-4,-4 -4,6 -10,16','none',"stroke='#fff' stroke-width='2.4'"),f'translate({x},{y}) scale({s/100})')
def CUP(x,y,s,f): return GR(P('M-28,-10 L24,-10 C24,16 14,30 -2,30 C-18,30 -28,16 -28,-10Z M24,-6 C42,-10 42,14 20,14 L22,8 C32,8 32,-2 24,0Z',f)+P('M-14,-18 C-20,-28 -6,-32 -12,-44 M0,-18 C-6,-28 8,-32 2,-44 M14,-18 C8,-28 22,-32 16,-44','none',f"stroke='{f}' stroke-width='4' stroke-linecap='round'"),f'translate({x},{y}) scale({s/100})')
def LEAF(x,y,s,f,rot=0): return GR(P('M0,-48 C30,-24 30,18 0,48 C-30,18 -30,-24 0,-48Z',f)+LN(0,-40,0,46,'rgba(255,255,255,.55)',3),f'translate({x},{y}) rotate({rot}) scale({s/100})')
def SUN(x,y,s,f): return GR(BURST(0,0,50,16,f)+C(0,0,28,f,"stroke='#fff' stroke-width='3'"),f'translate({x},{y}) scale({s/100})')
def COW(x,y,s,f='#222'): return GR(P('M-34,-18 C-46,-28 -48,-14 -36,-10 C-34,16 -20,40 0,40 C20,40 34,16 36,-10 C48,-14 46,-28 34,-18 C26,-30 -26,-30 -34,-18Z','#fff',f"stroke='{f}' stroke-width='3'")+EL(0,24,20,13,'#f2b8a8')+C(-8,24,3,f)+C(8,24,3,f)+C(-15,-4,4,f)+C(15,-4,4,f)+P('M8,-26 C20,-24 30,-16 30,2 C18,4 8,-8 8,-26Z',f),f'translate({x},{y}) scale({s/100})')
def WHEAT(x,y,s,f): return GR(LN(0,50,0,-30,f,3)+''.join(EL(-8 if i%2 else 8,-34+i*7,5,10,f,f"transform='rotate({-30 if i%2 else 30} {-8 if i%2 else 8} {-34+i*7})'") for i in range(9))+EL(0,-44,5,11,f),f'translate({x},{y}) scale({s/100})')
def BIKE(x,y,s,f): return GR(f"<g fill='none' stroke='{f}' stroke-width='5' stroke-linecap='round' stroke-linejoin='round'><circle cx='-28' cy='14' r='19'/><circle cx='28' cy='14' r='19'/><path d='M-28,14 L-12,-16 L16,-16 L28,14 M-12,-16 L0,14 L16,-16 M0,14 L-28,14 M-16,-24 L-8,-24 M16,-16 L13,-27 L22,-27'/></g>",f'translate({x},{y}) scale({s/100})')
def BUS(x,y,s,f,bg): return GR(R(-44,-26,88,46,f,8)+R(-37,-19,18,17,bg,2)+R(-15,-19,18,17,bg,2)+R(7,-19,18,17,bg,2)+R(29,-19,10,30,bg,2)+C(-24,22,9,f,f"stroke='{bg}' stroke-width='4'")+C(24,22,9,f,f"stroke='{bg}' stroke-width='4'"),f'translate({x},{y}) scale({s/100})')
def MAN(x,y,s,f,walk=True): 
    b="M0,-22 L2,8 M0,-18 L-14,-2 L-20,8 M0,-18 L13,-6 L20,4 M2,8 L-10,24 L-18,44 M2,8 L14,24 L18,44" if walk else "M0,-22 L0,8 M0,-20 L-13,-14 L-13,8 M0,-20 L13,-14 L13,8 M-5,8 L-6,44 M5,8 L6,44"
    return GR(C(0,-36,8.5,f)+P(b,'none',f"stroke='{f}' stroke-width='9.5' stroke-linecap='round' stroke-linejoin='round'"),f'translate({x},{y}) scale({s/100})')
def CAT(x,y,s,f): return GR(P('M-18,40 C-30,20 -22,-4 -14,-10 L-16,-34 L-6,-24 C-2,-26 4,-26 8,-24 L18,-34 L16,-8 C28,4 28,28 20,40 C34,40 38,24 34,10 C44,22 40,48 20,48 L-14,48Z',f)+C(-5,-14,2.4,'#fff')+C(8,-14,2.4,'#fff'),f'translate({x},{y}) scale({s/100})')
def ANDEAN(x,y,w,h,cs,n=8,seed=0):
    """original stepped-diamond textile band"""
    o=R(x,y,w,h,cs[0]); u=w/n; k=6; s=h/(2*k)
    for i in range(n):
        cx=x+u*(i+.5)
        for j in range(k): ww=u*(1-j/k)*.96; o+=R(round(cx-ww/2,2),round(y+h/2-s*(k-j)*0+0-s*(j+1)+0,2),round(ww,2),round(s*2*(j+1) if False else s,2),cs[1+(j//2)%(len(cs)-1)])+R(round(cx-ww/2,2),round(y+h/2+s*j,2),round(ww,2),round(s,2),cs[1+(j//2)%(len(cs)-1)])
    return o
