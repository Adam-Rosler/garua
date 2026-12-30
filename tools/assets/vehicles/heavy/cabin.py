"""cabin.py [ids] - looks from the eye points of the first three seats in all directions with back-face culling, like the cockpit camera of the game.
Prints the share of the sphere where one looks through the back of a one-sided surface (= out of the car where there should be a wall) and the parts that cause it. Exit code 1 above 1 %.   ./run.sh cabin.py van_rutero"""
import sys,json,numpy as np
from preview import OUT
from backs import load
from vk.twoside import holes
IDS=['van_rutero','bus_costanero','minibus','truck_carguero','garbage_truck','ambulance','police_van','delivery_van','news_heli','police_heli']; W=360
def sphere():
    u=(np.arange(W)+.5)/W*2*np.pi; v=(.5-(np.arange(W//2)+.5)/(W//2))*np.pi; A,E=np.meshgrid(u,v); D=np.stack([np.cos(E)*np.sin(A),np.sin(E),np.cos(E)*np.cos(A)],-1).reshape(-1,3); w=np.cos(E).ravel(); return D,w/w.sum()
def check(id,D,w):
    T,own,ds=load(f'{OUT}/{id}.gmdl',0); clear=np.char.startswith(own[:,1],'glass')|np.char.startswith(own[:,1],'lens'); worst=0
    for i,s in enumerate(json.load(open(f'{OUT}/{id}.json'))['seats'][:3]):
        o=np.array(s['pos'],float)+np.array([0,.70,.02]); p,_,b=holes(T,ds,clear,np.broadcast_to(o,D.shape),D,.002); k={}
        for j,x in zip(p,w[b]): k[tuple(own[j])]=k.get(tuple(own[j]),0)+x*100
        q=w[b].sum()*100; worst=max(worst,q); print(f"{id:16s} seat {i} {s.get('role',''):7s} see-through {q:.2f} %  "+', '.join(f'{a}/{m} {v:.2f}' for (a,m),v in sorted(k.items(),key=lambda x:-x[1])[:4]),flush=True)
    return worst
if __name__=='__main__': D,w=sphere(); m=max(check(i,D,w) for i in (sys.argv[1:] or IDS)); print(f'worst {m:.2f} %'); sys.exit(int(m>1))
