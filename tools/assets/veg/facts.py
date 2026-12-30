"""Facts per species for the manifest: names, LOD distances, stiffness, densities, seasons, placement."""
T=('tree',); 
D=dict(kind='tree',lod=[25,62,180,4000],stiff=.6,rho=900,shadow=True,push=False,flex=1.,tint=None,fall=None)
def e(**k): return {**D,**k}
FACTS={
 'ficus':e(es='Ficus',lat='Ficus benjamina / F. microcarpa',stiff=.75,rho=950,flex=.70,leafFall=.25,tint=[[.96,1.,.96],[1.06,1.03,.90]]),
 'ficus_topiary':e(kind='topiary',es='Ficus podado',lat='Ficus benjamina (clipped)',lod=[15,38,90,400],stiff=.8,rho=950,flex=.35,leafFall=.05,tint=[[.96,1.,.96],[1.06,1.03,.92]]),
 'molle_costeno':e(es='Molle costeño',lat='Schinus terebinthifolia',lod=[20,50,150,4000],stiff=.6,rho=1000,flex=.80,leafFall=.15,tint=[[.95,1.,.95],[1.08,1.02,.88]]),
 'tipa':e(es='Tipa',lat='Tipuana tipu',lod=[26,65,156,4000],stiff=.65,rho=900,flex=.85,leafFall=.55,tint=[[.98,1.,.95],[1.22,1.08,.66]]),
 'jacaranda':e(es='Jacarandá',lat='Jacaranda mimosifolia',stiff=.6,rho=750,flex=.85,leafFall=.45,tint=[[.98,1.,1.],[1.14,1.05,.80]],flowers=[10,1]),
 'ponciana':e(es='Ponciana',lat='Delonix regia',stiff=.6,rho=800,flex=.80,leafFall=.50,tint=[[.98,1.,.98],[1.15,1.05,.78]],flowers=[12,4]),
 'ceibo':e(es='Ceibo (palo borracho)',lat='Ceiba speciosa',lod=[26,60,150,4000],stiff=.8,rho=600,flex=.65,leafFall=.55,tint=[[.98,1.,.98],[1.20,1.06,.72]],flowers=[2,6]),
 'grevillea':e(es='Grevillea',lat='Grevillea robusta',lod=[26,65,156,4000],stiff=.55,rho=850,flex=.90,leafFall=.2,tint=[[.96,1.,.98],[1.08,1.02,.90]]),
 'eucalyptus':e(es='Eucalipto',lat='Eucalyptus globulus',lod=[28,70,168,4000],stiff=.45,rho=1050,flex=1.,leafFall=.2,tint=[[.97,1.,1.02],[1.10,1.02,.86]]),
 'olive':e(es='Olivo',lat='Olea europaea',lod=[20,45,150,4000],stiff=.85,rho=1100,flex=.55,leafFall=.1,tint=[[.98,1.,1.],[1.05,1.02,.94]]),
 'tecoma':e(es='Huaranhuay',lat='Tecoma stans',lod=[18,40,150,4000],stiff=.5,rho=800,flex=.80,leafFall=.2,tint=[[.97,1.,.97],[1.08,1.03,.88]],flowers=[1,12]),
 'cypress':e(es='Ciprés',lat='Cupressus sempervirens',lod=[22,55,150,4000],stiff=.75,rho=800,flex=.55,leafFall=.02,tint=[[.95,1.,.97],[1.08,1.02,.90]]),
 'araucaria':e(es='Araucaria',lat='Araucaria heterophylla',lod=[26,65,168,4000],stiff=.8,rho=800,flex=.60,leafFall=.02,tint=[[.96,1.,.98],[1.06,1.02,.92]]),
 'palm_phoenix':e(kind='palm',es='Palmera canaria',lat='Phoenix canariensis',lod=[24,60,156,4000],stiff=.75,rho=1000,flex=.60,leafFall=.02,tint=[[.97,1.,.97],[1.10,1.03,.86]]),
 'palm_washingtonia':e(kind='palm',es='Washingtonia',lat='Washingtonia robusta',lod=[22,55,156,4000],stiff=.4,rho=950,flex=1.,leafFall=.02,tint=[[.97,1.,.97],[1.10,1.03,.86]]),
 'palm_royal':e(kind='palm',es='Palmera real',lat='Roystonea regia',lod=[24,60,156,4000],stiff=.55,rho=1000,flex=.90,leafFall=.02,tint=[[.97,1.,.97],[1.10,1.03,.86]]),
 'banana':e(kind='herb',es='Plátano',lat='Musa × paradisiaca',lod=[15,40,100,500],stiff=.3,rho=900,flex=.75,leafFall=.02,push=False,tint=[[.97,1.,.95],[1.12,1.05,.80]]),
 'young_tree':e(kind='tree',es='Arbolito',lat='Ficus / Schinus / Tipuana (sapling)',lod=[14,36,85,600],stiff=.25,rho=850,flex=.55,leafFall=.1,tint=[[.96,1.,.96],[1.12,1.04,.84]]),
 'bougainvillea':e(kind='climber',es='Buganvilla',lat='Bougainvillea glabra / spectabilis',lod=[16,42,110,600],stiff=.45,rho=800,flex=.55,leafFall=.35,tint=[[.97,1.,.97],[1.06,1.02,.94]],flowers=[1,12]),
 'hibiscus':e(kind='shrub',es='Cucarda',lat='Hibiscus rosa-sinensis',lod=[12,34,150],stiff=.5,rho=800,flex=.55,push=True,leafFall=.1,tint=[[.96,1.,.96],[1.06,1.03,.90]],flowers=[1,12]),
 'shrub_a':e(kind='shrub',es='Duranta',lat='Duranta erecta',lod=[11,30,130],stiff=.55,rho=800,flex=.50,push=True,leafFall=.05,tint=[[.96,1.,.96],[1.08,1.03,.88]]),
 'shrub_b':e(kind='shrub',es='Tecomaria',lat='Tecomaria capensis',lod=[11,30,120],stiff=.45,rho=800,flex=.55,push=True,leafFall=.05,tint=[[.96,1.,.96],[1.08,1.03,.88]],flowers=[1,12]),
 'hedge':e(kind='module',es='Seto',lat='Myrtus / Ligustrum (box-cut)',lod=[9,24,160],stiff=.85,rho=250,flex=1.,push=False,leafFall=.02,tint=[[.95,1.,.95],[1.10,1.04,.84]]),
 'ivy_wall':e(kind='wall',es='Hiedra',lat='Hedera helix',lod=[10,26,180],stiff=.9,rho=0,flex=1.,leafFall=.05,tint=[[.95,1.,.95],[1.06,1.02,.90]]),
 'agave':e(kind='succulent',es='Agave',lat='Agave americana / attenuata',lod=[10,28,110],stiff=1.,rho=950,flex=.4,tint=[[.97,1.,1.],[1.05,1.02,.95]]),
 'papyrus':e(kind='herb',es='Papiro',lat='Cyperus papyrus',lod=[10,28,150],stiff=.15,rho=500,flex=.70,push=True,tint=[[.97,1.,.95],[1.12,1.04,.82]]),
 'geranium_bed':e(kind='module',es='Geranios',lat='Pelargonium × hortorum',lod=[7,18,90],stiff=.6,rho=0,flex=1.,push=True,shadow=True,tint=[[.97,1.,.97],[1.05,1.02,.92]],flowers=[1,12]),
 'flower_patch_a':e(kind='module',es='Marigold',lat='Tagetes patula',lod=[6,16,75],stiff=.6,rho=0,flex=1.,push=True,shadow=False,tint=[[.97,1.,.97],[1.04,1.02,.95]],flowers=[1,12]),
 'flower_patch_b':e(kind='module',es='Chavelita',lat='Catharanthus roseus',lod=[6,16,75],stiff=.6,rho=0,flex=1.,push=True,shadow=False,tint=[[.97,1.,.97],[1.04,1.02,.95]],flowers=[1,12]),
 'salvia_red':e(kind='module',es='Salvia roja',lat='Salvia splendens',lod=[6,16,85],stiff=.6,rho=0,flex=1.,push=True,shadow=False,tint=[[.97,1.,.97],[1.04,1.02,.95]],flowers=[1,12]),
 'alternanthera':e(kind='module',es='Escancel',lat='Alternanthera ficoidea',lod=[6,15,75],stiff=.6,rho=0,flex=1.,push=True,shadow=False,tint=[[.96,1.,.97],[1.05,1.02,.94]]),
 'lantana':e(kind='module',es='Lantana',lat='Lantana camara / montevidensis',lod=[8,20,95],stiff=.7,rho=0,flex=1.,push=True,shadow=False,flowers=[1,12],tint=[[.96,1.,.96],[1.08,1.03,.88]]),
 'agapanthus':e(kind='module',es='Agapanto',lat='Agapanthus praecox',lod=[7,20,110],stiff=.5,rho=0,flex=1.,push=True,shadow=True,tint=[[.97,1.,.97],[1.05,1.02,.92]],flowers=[1,12]),
 'iceplant_mat':e(kind='module',es='Rayito de sol / uña de gato',lat='Carpobrotus / Aptenia',lod=[7,18,160],stiff=.95,rho=0,flex=1.,push=False,shadow=False,tint=[[.95,1.,.97],[1.16,1.02,.80]],flowers=[8,12]),
 'reed_cliff':e(kind='herb',es='Caña brava',lat='Arundo donax',lod=[12,30,260],stiff=.1,rho=400,flex=.90,push=True,tint=[[.98,1.,.95],[1.22,1.08,.70]]),
 'grass_clump_a':e(kind='grass',es='Mata de pasto',lat='Paspalum / Cynodon',lod=[7,16,60],stiff=.1,rho=0,flex=1.,push=True,shadow=False,tint=[[.95,1.,.92],[1.30,1.10,.70]]),
 'grass_clump_b':e(kind='grass',es='Cola de zorro',lat='Pennisetum setaceum',lod=[8,18,90],stiff=.05,rho=0,flex=1.,push=True,shadow=False,tint=[[.98,1.,.95],[1.20,1.06,.76]]),
 'grass_clump_c':e(kind='grass',es='Mata seca',lat='Festuca / Stipa',lod=[7,16,60],stiff=.1,rho=0,flex=1.,push=True,shadow=False,tint=[[.98,1.,.95],[1.20,1.06,.76]]),
 'grass_blade_patch':e(kind='lawn',es='Césped',lat='Stenotaphrum / Cynodon',lod=[6,14,30],stiff=.3,rho=0,flex=1.,push=True,shadow=False,tint=[[.92,1.,.88],[1.28,1.12,.70]]),
 'weeds':e(kind='grass',es='Maleza',lat='Taraxacum, Sonchus, Geranium',lod=[5,12,40],stiff=.3,rho=0,flex=1.,push=True,shadow=False,tint=[[.95,1.,.92],[1.20,1.06,.76]]),
 'fallen_leaves':e(kind='litter',es='Hojarasca',lat='mixed litter',lod=[6,16,60],stiff=1.,rho=0,flex=1.,push=False,shadow=False,tint=[[.95,.95,.95],[1.05,1.02,1.]]),
 'potted_a':e(kind='potted',es='Geranio en maceta',lat='Pelargonium × hortorum',lod=[5,12,65],stiff=.6,rho=0,flex=1.,push=False,tint=[[.97,1.,.97],[1.05,1.02,.92]]),
 'potted_b':e(kind='potted',es='Sansevieria en maceta',lat='Dracaena trifasciata',lod=[6,14,85],stiff=.95,rho=0,flex=1.,push=False,tint=[[.97,1.,.97],[1.05,1.02,.95]]),
 'potted_c':e(kind='potted',es='Areca en macetero',lat='Dypsis lutescens',lod=[9,26,140],stiff=.35,rho=0,flex=.75,push=False,tint=[[.97,1.,.97],[1.08,1.03,.86]]),
 'potted_d':e(kind='potted',es='Sábila / caucho en macetero',lat='Aloe vera / Ficus elastica',lod=[6,14,85],stiff=.9,rho=0,flex=1.,push=False,tint=[[.97,1.,.97],[1.05,1.02,.95]]),
}
IMP=['ficus','molle_costeno','tipa','jacaranda','ponciana','ceibo','grevillea','eucalyptus','olive','tecoma','cypress','araucaria','palm_phoenix','palm_washingtonia','palm_royal','banana','ficus_topiary','young_tree','bougainvillea']
def F(id): return FACTS[id]
def lod_dist(id,m=None):
    """switch distances in metres; trees scale with the height of the variant relative to a 10 m tree"""
    d=list(FACTS[id]['lod'])
    if m is not None and FACTS[id]['kind'] in('tree','palm') and id!='young_tree': h=m['bounds']['max'][1]; k=max(.75,min(1.25,(h/11)**.4)); d=[round(x*k) for x in d[:3]]+d[3:]
    return d
