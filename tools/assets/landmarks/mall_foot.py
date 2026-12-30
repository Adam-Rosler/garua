"""freezes the footprint of the mall (world coordinates) for sites.py: run after a change of mall_plan.json or of the areas in mall_site.py"""
import json,os,numpy as np
from lm import *; import mall_site as MS
A=MS.areas(); F=unary_union([A['hole'],LineString(MS.RIMW).buffer(.3),LineString(MS.RIME).buffer(.3),A['struct']]).buffer(.05); g=max(polys(F),key=lambda q:q.area); R=[g]+[q for q in polys(F) if q.area<g.area and q.area>20]
w=[[[round(float(a),2),round(float(b),2)] for a,b in sites.l2w(sites.S['farallon_plaza'],np.asarray(orient(q.simplify(.04),-1).exterior.coords)[:-1])] for q in R]
json.dump(w,open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'mall_foot.json'),'w'),separators=(',',':')); print([len(r) for r in w],[round(q.area) for q in R]); print({k:(round(v.area),v.geom_type,[round(b,1) for b in v.bounds]) for k,v in A.items() if hasattr(v,'area')})
