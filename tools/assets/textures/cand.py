"""look-dev: flat lit previews of candidate scans at 1k (choice of sources). usage: cand.py out.jpg cols id id acg:Id@metres ...   labels show metres, mean linear albedo, roughness"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from txlib import *
import concurrent.futures as cf
def one(s):
    try:
        if s.startswith('acg:'):
            i,_,m=s[4:].partition('@'); L=acg(i,float(m or 2),'1K',W=1024)
        else: L=ph(s,'1k',W=1024)
        a=L.alb.mean((0,1)); im=cv2.resize(preview(L,1024,exposure=min(3,0.45/max(float(lum(a[None])[0]),0.05))),(380,380),interpolation=cv2.INTER_AREA); hr=(np.percentile(L.h,99.8)-np.percentile(L.h,0.2))*1000
        t=np.full((34,380,3),25,np.uint8); cv2.putText(t,s[-34:],(4,13),cv2.FONT_HERSHEY_SIMPLEX,0.42,(255,255,255),1,cv2.LINE_AA); cv2.putText(t,f'{L.m:.2f}m rgb {a[0]:.2f} {a[1]:.2f} {a[2]:.2f} r{L.rough.mean():.2f} h{hr:.1f}mm c{L.info.get("corr",0):.2f}',(4,28),cv2.FONT_HERSHEY_SIMPLEX,0.38,(120,210,255),1,cv2.LINE_AA)
        return np.concatenate([im,t],0)
    except Exception as e: print('FAIL',s,repr(e)[:150]); return np.full((414,380,3),90,np.uint8)
if __name__=='__main__':
    out,cols,ids=sys.argv[1],int(sys.argv[2]),sys.argv[3:]
    with cf.ProcessPoolExecutor(6) as ex: T=list(ex.map(one,ids))
    while len(T)%cols: T.append(np.zeros_like(T[0]))
    jpg(out,np.concatenate([np.concatenate(T[i:i+cols],1) for i in range(0,len(T),cols)],0),86); print(out,len(ids))
