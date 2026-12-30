"""public/models/veg/manifest.json from the shipped packs + facts.py"""
import os, sys, json, math, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..')); sys.path[:0]=[HERE,os.path.join(ROOT,'tools/common')]
from gbin import read_gbin; import facts
r2=lambda x:round(float(x),3)
LIT={'ficus':0,'jacaranda':1,'bougainvillea':2,'tipa':3}                                     # variant of fallen_leaves that belongs under the plant
MOD={'hedge':dict(size=[1,1,.6],axis='x',tiles=['x'],box=[0,1,2,3],low=[4],note='place every 1.0 m along X; v0-3 are interchangeable (same section 1.0 m high, 0.60 m deep, both ends closed); v4 = 0.45 m high, 0.40 m deep edging'),
 'ivy_wall':dict(size=[2,2,.12],step=[2,2],attach='wall',tiles=['x','y'],full=[0,1],top=[2],edge=[3],note='back plane z=0. Every piece is about 2.25 m wide and high with a ragged border on all sides: set side by side and stacked every 2.0 m the cover is closed. v0/v1 fill, v2 hangs from its upper edge (y=2), v3 climbs from its lower edge and thins out'),
 'geranium_bed':dict(size=[1,.4,1],tiles=['x','z']),'flower_patch_a':dict(size=[1,.3,1],tiles=['x','z']),'flower_patch_b':dict(size=[1,.3,1],tiles=['x','z']),'grass_blade_patch':dict(size=[1,.1,1],tiles=['x','z'],mown=[0,1],rough=[2],dry=[3]),
 'fallen_leaves':dict(size=[1,.03,1],tiles=['x','z']),'iceplant_mat':dict(size=[2.2,.2,2.2],step=[1.7,1.7],attach='slope',tiles=['x','z'],full=[0,1],patch=[2],hanging=[3],note='cushions with a ragged border: closed when set about every 1.7 m, any yaw; align +Y with the ground normal; v2 round patch 1.2 m; v3 hangs from its origin line y=0 down to -1.6 m, back z=0'),
 'salvia_red':dict(size=[1,.35,1],tiles=['x','z']),'alternanthera':dict(size=[1,.2,1],tiles=['x','z']),'lantana':dict(size=[1,.36,1],tiles=['x','z']),'agapanthus':dict(size=[1,.95,1],tiles=['x','z'],full=[0,1,2,3],single=[4]),
 'ficus_topiary':dict(ball=[4,0,5],cube=[6,1,7],cone=[2],three_balls=[3],column=[8],drum=[9],note='ball and cube: small, medium, large; drum = the big clipped trees round the fountain of Parque Kennedy'),
 'bougainvillea':dict(bush=[0,1,2,3],wall=[4,5,6],colours=['mag','org','wht','mag','mag','org','wht'],note='v0-3 free standing bushes; v4-6 climbers: back plane z=0 against a wall about 2.6-3 m high, flowers face +Z')}
NAMES={ # words of the plant names in the survey (lower case, part of a word is enough) -> this model
 'salvia_red':['salvia','sage'],'alternanthera':['alternanthera','iresine','escancel','coleus','plectranthus','jacobaea','senecio','cineraria','santolina','dusty miller','heuchera'],'agapanthus':['agapanthus','agapanto','liriope','ophiopogon','clivia','hemerocallis'],
 'lantana':['lantana'],'flower_patch_a':['tagetes','marigold','calendula','gazania','zinnia','chrysanthemum'],'flower_patch_b':['catharanthus','vinca','impatiens','petunia','begonia','lobularia','ageratum','verbena'],'geranium_bed':['pelargonium','geranium','geranio'],
 'iceplant_mat':['aptenia','mesembryanthemum','carpobrotus','lampranthus','ice plant','iceplant','wedelia','sphagneticola','rayito'],'hedge':['hedge','seto','myrsine','murraya','viburnum','dodonaea','buxus'],'shrub_a':['duranta','golden dewdrop'],
 'shrub_b':['tecomaria','ixora','plumbago','croton','codiaeum','acalypha','scaevola','coprosma'],'hibiscus':['hibiscus','cucarda'],'bougainvillea':['bougainvillea','buganvilla'],'banana':['banana','musa','strelitzia','heliconia','bird of paradise'],
 'reed_cliff':['arundo','phragmites','reed','carrizo'],'grass_clump_b':['pennisetum','cenchrus','festuca','stipa','ornamental grass'],'ivy_wall':['hedera','ivy','ficus pumila','creeping ficus'],'papyrus':['papyrus','cyperus'],'agave':['agave','yucca','aloe','sansevieria','furcraea']}
def main():
    from seen import OUT, hexa; out=[]; miss=[]; seen=json.load(open(OUT)) if os.path.exists(OUT) else {}
    for id,F in facts.FACTS.items():
        f=f'{ROOT}/public/models/veg/{id}.gmdl'
        if not os.path.exists(f): miss.append(id); continue
        meta,_=read_gbin(f); V=[]; imp=None; ip=f'{ROOT}/public/tex/veg/{id}_imp.gtex'
        if id in facts.IMP and os.path.exists(ip): im,_=read_gbin(ip); imp=im['imp']
        for m in meta['models']:
            t=m['meta']; b=m['bounds']; H=b['max'][1]; tr=t.get('trunkRadius',0.); cc=t.get('crownCentre',[0,H/2,0]); R=t.get('crownRadius',.5); woody=F['kind'] in('tree','palm','topiary') ; mass=t.get('woodVolume',0)*F['rho']*1.12+t.get('leafArea',0)*(.35 if F['kind']!='palm' else 1.1); 
            if F['kind'] in('shrub','climber','herb','succulent'): mass=max(mass,t.get('leafArea',2.)*.6+4*H)
            if F['kind']=='module' and id=='hedge': mass=40*H
            if F['kind']=='potted': mass=[9,22,48,30][ord(id[-1])-97]*[1,.8,1.3][min(2,int(m['name'][-1]))]
            v=dict(name=m['name'],height=r2(H),crownRadius=r2(R),trunkRadius=r2(tr),trunkHeight=r2(t.get('trunkHeight',0)),crownCentre=[r2(q) for q in cc],bounds=[b['min'],b['max']],mass=round(mass,1),tris=[l['tris'] for l in m['lods']],lodDist=[l.get('maxDist') for l in m['lods']])
            if t.get('form'): v['form']=t['form']
            if t.get('species'): v['species']=t['species']
            if t.get('colour'): v['colour']=t['colour']
            if m['name'] in seen: v['seen']=hexa(seen[m['name']])
            if tr>0 and woody: v['collider']=dict(type='capsule',r=r2(max(tr,.04)),y0=0.,y1=r2(max(t.get('trunkHeight',H*.4),.5)))
            elif F['kind']=='potted': v['collider']=dict(type='cyl',c=[0,.2,0],r=r2(max(.12,R*.55 if id!='potted_c' else .22)),hh=.2)
            elif id=='hedge': v['collider']=dict(type='box',c=[0,r2(H/2),0],h=[.5,r2(t['crownCentre'][1]),r2(.24 if m['name']!='hedge_v4' else .16)],soft=True)
            elif F['kind'] in('shrub','climber','succulent','herb') and id!='bougainvillea' or (id=='bougainvillea' and t.get('form')=='bush'): v['collider']=dict(type='cyl',c=[0,r2(H*.3),0],r=r2(min(R*.45,.5)),hh=r2(H*.3),soft=True)
            v['canopy']=dict(type='sphere',c=[r2(q) for q in cc],r=r2(R),ellipsoid=[r2(R),r2(max(.05,min(H-cc[1],cc[1]) if woody else H/2)),r2(R)])
            if woody: v['breaks']=dict(type='fell',material='wood',y=r2(min(.45,.25+tr*.5)),impulse=int(4e5*max(tr,.03)**2.3),stump=True,mass=round(mass,1),com=[0,r2(cc[1]*.72 if F['kind']!='palm' else H*.62),0])
            elif F['kind']=='potted': v['breaks']=dict(type='pot',material='ceramic',pieces=9,impulse=45)
            elif F['kind'] in('shrub','climber','succulent','herb'): v['breaks']=dict(type='crush',material='leaves',impulse=int(60+mass*6))
            elif id=='hedge': v['breaks']=dict(type='crush',material='leaves',impulse=900)
            if imp and m['name'] in imp['variants']: v['imp']=imp['variants'][m['name']]
            V.append(v)
        g=lambda k:r2(np.mean([v[k] for v in V])); e=dict(id=id,name=F['es'],latin=F['lat'],kind=F['kind'],file=f'models/veg/{id}.gmdl',files=[f'models/veg/{id}.gmdl']+sorted({q['set'] for q in meta['materials'] if q.get('set')}),height=g('height'),crownRadius=g('crownRadius'),trunkRadius=g('trunkRadius'),mass=round(float(np.mean([v['mass'] for v in V])),1),windStiffness=F['stiff'],castsShadow=F['shadow'],push=F['push'],tint=F['tint'],leafFall=F.get('leafFall',0) or 0,flowers=F.get('flowers'),litter=LIT.get(id,0) if F.get('leafFall') else None,impostor=dict(set=f'tex/veg/{id}_imp.gtex',kind='hemioct',n=imp['n']) if imp else None,variants=V)
        if id in MOD: e['module']=MOD[id]
        if id in NAMES: e['names']=NAMES[id]
        if id=='grass_blade_patch': gm,_=read_gbin(f'{ROOT}/public/tex/veg/{id}.gtex'); e['avgAlbedo']=gm.get('avgAlbedo')
        out.append({k:v for k,v in e.items() if v is not None})
    p=f'{ROOT}/public/models/veg/manifest.json'; json.dump(out,open(p+'.tmp','w'),separators=(',',':'),ensure_ascii=False); os.replace(p+'.tmp',p); print('manifest',len(out),'species',sum(len(e['variants']) for e in out),'variants','missing',miss,os.path.getsize(f'{ROOT}/public/models/veg/manifest.json')//1024,'KB')
if __name__=='__main__': main()
