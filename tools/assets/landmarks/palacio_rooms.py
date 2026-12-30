"""Public rooms behind Palacio Municipal's three existing street entrances.

The survey determines the shell, door positions and street levels. The room
layout is original. Coordinates here are in the building's Larco-aligned plan.
"""
from math import atan2, pi, sin
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
from kit import MID, L0
from parts import art, leaf, opening, shield, text3d
from rooms import D_, partition, cornice_room, picture, pendant, rug, table

FLOOR, HEIGHT = .30, 3.82
LIME, CREAM = 'plaster#EFE4CE', 'plaster#FFF5DF'
OAK, WALNUT, TEAL = 'wood_brown', 'wood_dark', 'wood_paint#244E52'
TRIM, INK = 'stone_white', 'granite_dark'


def _word(m, text, x, y, z, size, width, mat='brass'):
    text3d(m, text, 'Poppins-SemiBold', x, y, size, .006, mat, z=z,
           track=.07, maxw=width, seg=2, flat_lod=False)


def _bench(m, x, z, yaw, w):
    """Backed benches. A single continuous collision hull avoids catching on legs."""
    with m.at(x, 0, z, yaw=yaw), m.nosolid():
        r = w / 2
        m.wbox(-r, r, 0, .93, -.27, .24, 'wood')
        m.box(-r, r, .38, .46, -.25, .24, OAK, bevel=.016)
        m.box(-r, r, .51, .88, -.265, -.20, OAK, bevel=.012)
        m.box(-r, r, .87, .94, -.28, -.18, WALNUT, bevel=.015)
        with m.lod(MID):
            for s in (-1, 1):
                a = s * (r - .075)
                m.box(a-.045, a+.045, 0, .89, -.25, -.17, WALNUT)
                m.box(a-.045, a+.045, 0, .64, .115, .195, WALNUT)
                m.box(a-.055, a+.055, .63, .69, -.225, .23, OAK, bevel=.012)
            for k in range(round(w/.57)):
                a = -r + (k+.5)*w/round(w/.57)
                m.box(a-.225, a+.225, .46, .495, -.15, .215, 'leather#386664', bevel=.012)


def _counter(m, x, z, yaw, n):
    """Panelled service desk with clerk stations and small brass reading lamps."""
    with m.at(x, 0, z, yaw=yaw), m.nosolid():
        w = .82*n
        m.wbox(-w, w, 0, 1., -.42, .42, 'wood')
        m.box(-w, w, .08, .92, -.38, .38, WALNUT)
        m.box(-w-.02, w+.02, 0, .12, -.40, .4, INK)
        m.box(-w-.06, w+.06, .92, 1., -.44, .44, 'granite', bevel=.014)
        m.box(-w, w, .85, .869, .38, .395, 'brass')
        for k in range(n):
            with m.at((k-(n-1)/2)*1.64, 0, 0):
                m.box(-.75, .75, .19, .78, .38, .41, OAK, bevel=.014)
                m.box(-.65, .65, .26, .71, .41, .42, WALNUT)
                with m.lod(MID):
                    m.box(-.28, .16, 1.14, 1.43, -.17, -.105, 'plastic_black', bevel=.01)
                    m.box(-.11, -.015, 1., 1.2, -.17, -.13, 'steel_dark')
                    m.box(-.20, .08, 1., 1.023, -.27, -.04, 'steel_dark')
                    m.box(.30, .56, 1., 1.035, -.025, .30, 'paper')
                    m.cyl(-.5, .1, .085, 1., 1.03, 'brass', n=10)
                    m.cyl(-.5, .1, .014, 1.03, 1.33, 'brass', n=6)
                    m.box(-.64, -.36, 1.28, 1.37, .02, .18, TEAL, bevel=.027)
                    m.box(-.62, -.38, 1.27, 1.28, .04, .16, 'em_soft')


def _records(m, x, z, yaw):
    with m.at(x, 0, z, yaw=yaw), m.nosolid():
        m.wbox(-1.3, 1.3, 0, 2.16, -.19, .21, 'wood')
        m.box(-1.3, 1.3, 0, 2.15, -.18, -.14, WALNUT)
        for a in (-1.28, 0, 1.28):
            m.box(a-.025, a+.025, 0, 2.15, -.18, .19, WALNUT)
        for k in range(6):
            y = .07 + k*.405
            m.box(-1.32, 1.32, y, y+.05, -.18, .2, OAK)
            if k == 5:
                break
            with m.lod(MID):
                for j in range(16):
                    a = (-1.22 if j < 8 else .05) + (j%8)*.147
                    h = .32 - .018 * ((j+3*k)%3)
                    c = (TEAL, 'fabric#964939', 'fabric#D6B775', 'fabric#28446A')[(j//3+k)%4]
                    m.box(a, a+.136, y+.05, y+.05+h, -.10, .155, c)
                    with m.lod(L0):
                        m.box(a+.023, a+.113, y+.19, y+.29, .155, .16, 'paper')


def _flag(m, x, z):
    """Pleated red-white-red banner hung from a brass rod."""
    with m.at(x, 0, z), m.nosolid():
        m.tube([(-.6, 3.13, 0), (.6, 3.13, 0)], .019, 'brass', n=8)
        for k in range(18):
            a, b = (k-9)/18, (k-8)/18
            def p(u, y):
                return u, y, .05*sin(u*24)
            c = 'fabric#AC2338' if k<6 or k>=12 else 'fabric#F4EEE3'
            m.quad(p(a,.8),p(b,.8),p(b,3.13),p(a,3.13),c, nv=3)


def _rooms(B, m, at, fP, fE, fS, windows):
    # Follow the actual chamfer so the main doors, reveals and inner arch
    # share an axis. The long gallery stays in front of both light courts.
    l, r = [at(fP, 3.22+s*2.48, -1.18) for s in (-1,1)]
    east = at(fE, 20.10)[0]
    south = at(fS, fS[3]-2.42)[1]
    left, front, back = -20.04, -.50, -5.55
    hall = Polygon([(18,back),(18,-11.6),(28.2,-11.6),(28.2,-3.48),r,l,
                    (21.5,front),(18,front)])
    wing = box(left,back,18,front)
    council = box(18,-20.6,28.2,-11.6)
    archive = box(-4.65,-11.6,2.48,back)
    rooms = dict(salon=hall, galeria=wing, concejo=council, archivo=archive)
    plan = unary_union(list(rooms.values()))
    assert plan.is_valid and plan.geom_type == 'Polygon' and not plan.interiors
    assert B.foot().buffer(.04).covers(plan), "Municipal public rooms exceed the surveyed footprint"
    for name, p in rooms.items():
        B.zones.append(dict(id=name, kind='room', y=FLOOR, h=HEIGHT,
                            poly=[[round(x,3),round(z,3)] for x,z in list(p.exterior.coords)[:-1]]))
    with m.solid('tile'):
        m.floor(plan, 0, 'terrazzo', grid=1.1)
    # Close the slab above as well. A floating ceiling sheet is visible
    # from the upper shell and can be turned away by the visibility bake.
    with m.solid('stone'):
        m.extrude(plan, HEIGHT, HEIGHT+.14, 'concrete_floor', bot='ceiling', grid=1.1)
    with m.nosolid():
        for p in rooms.values():
            cornice_room(m, p, HEIGHT, CREAM, h=.19, p=.18)
            for d, w, mat in ((.19,.115,INK),(.345,.028,'mosaic_brown')):
                m.floor(p.buffer(-d,join_style=2).difference(p.buffer(-d-w,join_style=2)),.006,mat)
        # Articulated plaster bays punctuate the long gallery.
        for x in (-16.06,-11.75,-7.43,-2.62,2.62,7.43,11.75,16.06):
            m.box(x-.12,x+.12,HEIGHT-.17,HEIGHT,back,front,CREAM,bevel=.014)
            for z in (back+.1,front-.1):
                m.box(x-.19,x+.19,2.94,HEIGHT-.16,z-.1,z+.1,CREAM)
                m.box(x-.24,x+.24,3.39,3.53,z-.155,z+.155,TRIM,bevel=.014)

    def wall(a,b,*ops,t=.15):
        partition(m,a,b,HEIGHT,t=t,A=LIME,ops=ops,trim=OAK,skirt=WALNUT,
                  wains=(TEAL,.88),arw=.115)
    with m.solid('stone'):
        # Recessed glazing and grille openings are aligned with the survey facade.
        ops = [opening(21.5-x-.875,21.5-x+.875,.70,3.0) for x in windows]
        wall((21.5,front),(left,front),D_(21.5-east,1.75,2.95),*ops,t=.052)
        wall((left,front),(left,back),D_(front-south,1.50,2.85),t=.075)
        wall(l,(21.5,front))
        wall(r,l,D_(2.48,2.95,3.63),t=.055)
        wall((28.2,-3.48),r)
        wall((28.2,-20.6),(28.2,-3.48))
        wall((18,-20.6),(28.2,-20.6))
        wall((18,back),(18,-20.6))
        wall((left,back),(18,back),D_(east-left,2.5,2.35,.82))
        wall((-4.65,back),(-4.65,-11.6))
        wall((-4.65,-11.6),(2.48,-11.6))
        wall((2.48,-11.6),(2.48,back))
        wall((18,-11.6),(28.2,-11.6),D_(5.1,3.0,2.37,.94))
        wall((18,front),(18,back),D_(2.525,2.9,2.35,.95))
    with m.nosolid():
        # The exterior windows already include solid glass and spear grilles.
        for x in windows:
            m.box(x-.94,x+.94,.62,.705,front-.22,front+.09,TRIM,bevel=.012)
            for d in (-.84,.84):
                m.box(x+d-.037,x+d+.037,.70,3.,front,-.29,WALNUT)
        for x,yaw in ((18.03,pi/2),(28.17,-pi/2)):
            for z in (-14.52,-17.6):
                picture(m,'retrato_'+str((2 if x>25 else 0)+(1 if z<-16 else 0)),x,2.05,z,yaw,
                        w=1.06,frame='gold_leaf',fw=.08)
        for k,x in enumerate((-17.85,-13.9,-9.55,-5.24,5.24,9.55,13.9)):
            if k == 6:
                picture(m,'art_mar',x,1.97,back+.015,0,w=2.9,frame=WALNUT,fw=.075)
            else:
                art(m,f'foto_{k}',x,2.04,back+.04,h=1.12,frame=WALNUT,box_=.032,boxmat=OAK)
            m.box(x-.23,x+.23,1.21,1.3,back,back+.04,'brass')
        _word(m,'ARCHIVO',east,3.39,back+.02,.15,2.4,WALNUT)
        _word(m,'SALÓN DE SESIONES',23.1,3.42,-11.56,.15,3.2,WALNUT)


def _furniture(B,m):
    # A continuous aisle from the corner to the council chamber, and a
    # perpendicular aisle along Larco, stay clear of furniture and door arcs.
    _counter(m,26.58,-7.90,-pi/2,3)
    _bench(m,18.58,-8.42,pi/2,3.65)
    with m.at(28.17,0,-7.9,yaw=-pi/2):
        _word(m,'INFORMES',0,2.08,0,.24,3.2,WALNUT)
        shield(m,0,2.56,0,.50,.62,.08,'brass',inner=TEAL)
    with m.nosolid():
        for x in (19.54,26.66):
            m.box(x-.205,x+.205,0,2.86,-11.62,-11.25,TRIM,bevel=.025)
            for y in (0.,2.83):
                m.box(x-.275,x+.275,y,y+.2,-11.62,-11.18,TRIM,bevel=.018)
    for x in (-14.,-5.2,5.2,13.9):
        _bench(m,x,-5.04,0,2.28)
    _counter(m,-.72,-9.32,0,2)
    _records(m,-2.78,-11.25,0)
    _records(m,.21,-11.25,0)
    _records(m,-4.31,-7.57,pi/2)
    _bench(m,1.93,-7.65,-pi/2,2.05)
    # Public gallery and horseshoe council desks. Side aisles reach the dais.
    rug(m,23.1,-17.10,7.9,5.43,0,'carpet#723344','carpet#CCAB68')
    for x in (20.94,25.26):
        for z in (-12.97,-14.09):
            _bench(m,x,z,pi,2.56)
    for x, yaw in ((20.95,pi/2),(25.25,-pi/2)):
        _bench(m,x-1.0*sin(yaw),-16.52,yaw,2.48)
        table(m,x,-16.52,2.58,.84,.79,top=OAK,yaw=yaw)
        m.wbox(x-.41,x+.41,0,.79,-17.81,-15.23,'wood')
    _counter(m,23.1,-18.38,0,3)
    _bench(m,23.1,-19.45,0,4.48)
    for x in (19.14,27.06):
        _flag(m,x,-20.41)
    with m.nosolid():
        m.box(20.36,25.84,1.03,3.45,-20.61,-20.54,WALNUT)
        m.box(20.45,25.75,1.13,3.35,-20.54,-20.5,TEAL)
        shield(m,23.1,2.12,-20.5,.67,.88,.095,'brass',inner='wood_paint#A32B38')
        _word(m,'MIRAFLORES',23.1,1.54,-20.48,.255,3.86)
    for x,z in ([(x,-3.02) for x in (-18.1,-13.9,-9.55,-5.2,0,5.2,9.55,13.9)]
                +[(x,z) for x in (20.79,25.26) for z in (-4.15,-8.36,-14.1,-18.04)]
                +[(-2.82,-8.14),(.57,-8.14)]):
        pendant(m,x,z,HEIGHT,.63,.21)
        B.light(x,FLOOR+2.84,z,4450,(1,.86,.69),6.5,when='always')


def public_floor(B, at, fP, fE, fS, windows):
    B.more['interior'] = True
    m = B.i
    with m.at(0,FLOOR,0):
        _rooms(B,m,at,fP,fE,fS,windows)
        _furniture(B,m)
    # Paired leaves use the runtime's _l/_r door convention. All three
    # entrances use physical doors in Free Roam, with no scripted locks.
    for name,f,x,w,h,hinges in (('larco',fE,20.10,.863,2.92,('left','right')),
                                ('sur',fS,fS[3]-2.42,1.47,2.82,('left',))):
        for hinge in hinges:
            sign = -1 if hinge == 'left' else 1
            p = at(f,x+sign*(w*len(hinges)/2+.004),-.245)
            key = name+'_'+hinge[0] if len(hinges)==2 else name
            mesh = leaf('door_palacio_'+key,w,h,'wood_paint~A0562B' if name!='portal' else 'wood_paint~6B3A22',style='panel',
                        t=.065,hinge=hinge,rows=(1.,1.,1.),cols=2 if len(hinges)==1 else 1,fr=.093)
            B.door(key,p[0],FLOOR+.01,p[1],atan2(*f[2]),w,h,mesh,
                   hinge=hinge,open=-sign*1.5)
    nodes = {'vestibulo': (23.1,-3.02,['portal','informes','galeria_n']),
             'informes': (23.1,-8.3,['vestibulo','sesiones']),
             'sesiones': (23.1,-15.8,['informes']),
             'galeria_n': (15,-3.02,['vestibulo','galeria']),
             'galeria': (0,-3.02,['galeria_n','larco_m','archivo','galeria_s']),
             'archivo': (0,-7.85,['galeria']),
             'galeria_s': (-17.15,-2.61,['galeria','south'])}
    for name,(x,z,links) in nodes.items():
        B.np(name,x,FLOOR,z,links=links)
    for p in B.nav:
        if p['id'] in ('portal','larco_m','south'):
            p['links'].append(dict(portal='vestibulo',larco_m='galeria',south='galeria_s')[p['id']])
    B.cam('vestibulo',(25.1,2.12,-2.84),(22.5,1.98,-10.2),75)
    B.cam('sesiones',(23.1,2.18,-12.15),(23.1,2.34,-19.84),73)
