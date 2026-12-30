"""repaint the skins of the big vehicles without rebuilding the geometry (the atlas layout only depends on numbers in the scripts).
   ./run.sh repaint.py <id> [keys] [--view dir]     ids: van_rutero bus_costanero minibus truck_carguero garbage_truck ambulance police_van delivery_van"""
import sys,re,types,importlib
from vk.livery import *
MOD=dict(van_rutero='v_van_rutero',bus_costanero='v_bus_costanero',minibus='v_minibus',truck_carguero='v_trucks',garbage_truck='v_trucks',ambulance='v_vans',police_van='v_vans',delivery_van='v_vans')
def stub(id):
    m=importlib.import_module(MOD[id]); K=types.SimpleNamespace(id=id); env=dict(m.__dict__); K.lv=None
    if MOD[id]=='v_vans': c=m.CFG[id]; FZ,RZ=c['wb']/2,-c['wb']/2; zt=RZ-c['rear']; K.c=c; K.z=(FZ,RZ,zt); env.update(FZ=FZ,RZ=RZ,zt=zt,hh=c['h'])
    if MOD[id]=='v_trucks': c=m.CFG[id]; hv=id=='garbage_truck'; FZ=c['wb']/2; zf=FZ+c['nose']; K.c,K.FZ,K.RZ,K.zf,K.zb=c,FZ,-FZ,zf,(-4.50 if hv else -3.86); env.update(yb=c['yb'],zf=zf)
    env.update(K=K,Livery=Livery); src=open(m.__file__).read(); K.lv=eval(f"Livery('{id}',{re.search(r'lv=K[.]livery[(](.*?)[)](?=;|\n)',src).group(1)})",env); env['lv']=K.lv
    for a in re.findall(r'lv[.]aux[(](.*?)[)](?=;|\n)',src): eval(f'lv.aux({a})',env)
    S=getattr(m,'SCH',None) or getattr(m,'SCHEMES',None) or 'ab'; S=S[id] if isinstance(S,dict) and id in S else S; return m,K,list(S)
if __name__=='__main__':
    a=sys.argv[1:]; out=a[a.index('--view')+1] if '--view' in a else None; a=a[:a.index('--view')] if out else a; m,K,S=stub(a[0])
    for k in (a[1].split(',') if len(a)>1 else S):
        m.livery(K,a[0],k) if MOD[a[0]]=='v_vans' else m.livery(K,k)
        if out: q=K.lv.last; al=q[...,3:]/255.; im=(q[...,:3]*al+np.array([204,204,200])*(1-al)).astype(np.uint8); cv2.imwrite(f'{out}/skin_{a[0]}_{k}.jpg',cv2.resize(im[...,::-1],(1400,1400),interpolation=cv2.INTER_AREA),[1,92])
