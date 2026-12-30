"""Intermediate floors of Torre Farallón, laid out in the service core's frame.
Furniture is part of the streamed interior mesh. Small details never get their own
collision body or enter the city prop stream.
"""
from math import cos, pi, sin
import numpy as np
from shapely.geometry import Polygon, box
from kit import L0, L1
from market import num

# Department, public room, studio, eastern bay, accent. Order matches the lift.
DEPARTMENTS = [
    ('Ventas', 'Sales', 'model', 'desks', 'lounge', 'A75C37'),
    ('Atención al cliente', 'Client services', 'lounge', 'desks', 'meeting', '3D6967'),
    ('Archivo', 'Records', 'files', 'files', 'desks', '404F61'),
    ('Recursos humanos', 'Human resources', 'meeting', 'desks', 'files', '965036'),
    ('Contabilidad', 'Accounts', 'files', 'desks', 'desks', '36565F'),
    ('Cafetería', 'Cafeteria', 'cafe', 'cafe', 'lounge', '94533C'),
    ('Arquitectura', 'Architecture', 'model', 'model', 'desks', '3D6967'),
    ('Ingeniería', 'Engineering', 'desks', 'model', 'meeting', '404F61'),
    ('Obras', 'Construction', 'desks', 'meeting', 'model', 'A75C37'),
    ('Comunicaciones', 'Communications', 'lounge', 'desks', 'desks', '965036'),
    ('Asesoría legal', 'Legal', 'meeting', 'files', 'meeting', '36565F'),
    ('Finanzas', 'Finance', 'desks', 'desks', 'files', '404F61'),
    ('Proyectos', 'Project management', 'model', 'meeting', 'lounge', '3D6967'),
    ('Directorio', 'Boardroom', 'lounge', 'meeting', 'cafe', 'A75C37'),
]

OAK, DARK, IRON, WHITE = 'wood_oak', 'wood_dark', 'steel_dark', 'plaster#F4F1EA'
BRONZE, PAPER = 'metal_paint#5A4632', 'paper'


def planter(m, x, z, seed):
    """Glazed ceramic planter, soil and a fan of upright leaves."""
    with m.at(x, 0, z):
        m.wbox(-.22,.22,0,.61,-.22,.22,'ceramic')
        m.cyl(0,0,.18,0,.54,WHITE,n=10,r1=.25,cap=False)
        m.cyl(0,0,.258,.54,.57,BRONZE,n=10)
        m.cyl(0,0,.228,.571,.575,DARK,n=10)
        with m.lod(L0 | L1):
            for j in range(15):
                angle=2.4*j + seed
                dx,dz=cos(angle),sin(angle)
                r=.10+.061*(j%6)
                h=1.57-r*1.35+.035*(j%4)
                a=(.024*dx,.57,.024*dz)
                b=(.63*r*dx-.055*dz,h-.18,.63*r*dz+.055*dx)
                c=(r*dx,h,r*dz)
                d=(.68*r*dx+.055*dz,h-.16,.68*r*dz-.055*dx)
                m.quad(a,b,c,d,'leaf_ds',col=(.049,.114+.032*(j%4),.038))


def chair(m, x, z, yaw):
    with m.at(x, 0, z, yaw=yaw):
        m.wbox(-.24, .24, 0, .84, -.25, .25, 'cloth')
        m.box(-.24, .24, .39, .48, -.24, .24, 'leather')
        m.box(-.24, .24, .46, .87, -.245, -.19, 'leather')
        m.box(-.045, .045, .05, .39, -.045, .045, 'steel')
        with m.lod(L0 | L1):
            m.box(-.22, .22, .03, .06, -.028, .028, IRON)
            m.box(-.028, .028, .03, .06, -.22, .22, IRON)


def screen(m, x, z, yaw):
    with m.at(x, .76, z, yaw=yaw):
        m.box(-.32, .32, .14, .53, -.035, .03, 'plastic_black')
        m.box(-.04, .04, 0, .15, -.025, .025, IRON)
        with m.lod(L0 | L1):
            m.panel((-.299, .165, .299, .515), 'metal_paint#35546C', .032)
            m.box(-.215, .215, .002, .023, .255, .385, IRON)
            m.box(-.13, .13, 0, .014, -.075, .08, IRON)
        with m.lod(L0):
            for j in range(3):
                m.panel((-.256, .448 - .048*j, .18 - .126*j, .46 - .048*j), PAPER, .035)
            m.panel((.26, .146, .28, .152), 'em_green', .033)
            for j in range(4):
                z=.276+.027*j
                m.floor(box(-.195,z,.194,z+.016),.024,'plastic_black')
            m.box(.262,.321,.002,.034,.268,.36,'plastic_black')
            m.box(-.58,-.345,.001,.018,.226,.518,PAPER)
            m.box(-.58,-.562,.018,.021,.226,.518,BRONZE)
            for j in range(4):
                z=.263+.024*j
                m.floor(box(-.54,z,-.37-.02*j,z+.004),.019,IRON)


def table(m, w, d, mat=OAK):
    # w and d are half-extents. One closed proxy keeps feet clear of the legs.
    m.wbox(-w, w, 0, .76, -d, d, 'wood')
    m.box(-w, w, .70, .76, -d, d, mat)
    for x in (-w + .12, w - .12):
        m.box(x-.024, x+.024, .02, .70, -d+.09, d-.09, IRON, skip='yY')


def archive(m, x, accent, seed):
    with m.at(x, 0, 0, yaw=pi/2):
        m.wbox(-1.22, 1.22, 0, 1.89, -.21, .21, 'wood')
        m.box(-1.22, 1.22, 0, 1.88, -.21, -.18, DARK)
        for e in (-1.20, 0, 1.20):
            m.box(e-.02, e+.02, 0, 1.88, -.19, .21, OAK)
        for row in range(5):
            y = .05 + .45*row
            m.box(-1.22, 1.22, y, y+.03, -.20, .21, DARK, skip='z')
            if row == 4:
                break
            for col in range(8):
                k = (seed + 7*row + 5*col) % 13
                if k < 2:
                    continue
                a = -1.15 + .295*col
                b = a + .245
                m.box(a, b, y+.03, y+.34 + .014*(k%5), -.16, .15,
                      (PAPER, accent, 'metal_paint#35546C')[k % 3], skip='yz')
                with m.lod(L0):
                    m.panel((a+.05, y+.22, b-.05, y+.27), WHITE, .153)


def station(m, kind, accent, seed):
    """A 4 x 3.5 m work or meeting area. Seats face the table."""
    if kind == 'files':
        for j, x in enumerate((-1.43, .05, 1.53)):
            archive(m, x, accent, seed + j*3)
        return
    if kind == 'lounge':
        for z, yaw in ((-1.05, 0), (1.05, pi)):
            with m.at(0, 0, z, yaw=yaw):
                m.wbox(-1.28, 1.28, 0, .87, -.46, .42, 'cloth')
                m.box(-1.25, 1.25, .08, .38, -.40, .38, DARK)
                m.box(-1.26, 1.26, .32, .86, -.44, -.28, 'leather')
                for x in (-.57, .57):
                    m.box(x-.56, x+.56, .36, .46, -.28, .4, 'leather')
                for x in (-1.20, 1.20):
                    m.box(x-.07, x+.07, .19, .64, -.4, .4, 'leather')
        m.wbox(-.86, .86, 0, .4, -.33, .33, 'wood')
        m.box(-.86, .86, .33, .40, -.33, .33, OAK)
        m.box(-.49, .49, 0, .33, -.22, .22, BRONZE)
        m.box(-.55, -.22, .40, .419, -.1, .14, accent)
        with m.lod(L0):
            m.box(-.49,-.17,.419,.429,-.07,.165,PAPER)
            m.box(-.50,-.31,.429,.431,-.07,.165,accent)
            m.cyl(.39,.08,.061,.40,.496,PAPER,n=8)
        return
    if kind == 'model':
        table(m, 1.55, .81, DARK)
        # Stepped contour model with a different cluster of buildings on each floor.
        for j in range(4):
            m.box(-1.47 + .045*j, 1.47 - .045*j, .76 + .05*j, .81 + .05*j,
                  -.76 + .055*j, .75 - .1*j, PAPER, skip='y')
        for j in range(7):
            x = -.99 + j*.335
            z = .11 if j % 2 else -.26
            m.box(x-.126, x+.126, .96, 1.23 + ((7*j+seed)%11)*.057, z-.155, z+.155,
                  'glass_poly' if j % 3 == 1 else PAPER, skip='y')
        m.wbox(-1.4, 1.4, .76, 1.79, -.65, .65, 'glass')
        m.box(-1.42, 1.42, .80, 1.85, -.68, .68, 'glass', skip='y')
        return
    if kind == 'cafe':
        for x in (-1.04, 1.04):
            with m.at(x, 0, 0):
                table(m, .60, .42)
                chair(m, -.03, -.78, 0)
                chair(m, .02, .78, pi)
                m.cyl(.23, -.05, .056, .76, .87, 'paper', n=8)
                m.cyl(-.17,.12,.128,.76,.79,PAPER,n=10)
                m.cyl(-.17,.12,.089,.79,.82,'wood_paint#A75C37',n=8)
        return
    desks = kind == 'desks'
    table(m, 1.63 if desks else 1.88, .69, OAK if desks else DARK)
    if desks:
        m.box(-1.56, 1.56, .76, 1.16, -.018, .018, accent)
    for a in (-1, 1):
        for x in ((-.8, .8) if desks else (-1.3, 0, 1.3)):
            chair(m, x, a*1.03, 0 if a < 0 else pi)
            if desks:
                screen(m, x, a*.21, pi if a < 0 else 0)
            else:
                m.box(x-.137, x+.137, .76, .772, a*.39-.16, a*.39+.16,
                      accent if a*x > 1 else PAPER, skip='y')
                with m.lod(L0):
                    m.box(x+.166,x+.176,.76,.774,a*.39-.072,a*.39+.072,BRONZE)
                    m.cyl(x-.27,a*.31,.046,.76,.867,'glass_green',n=8)


def offices(B, m, face, tq, ring, core, y, fh, floor, cols):
    es, en, west, middle, east, color = DEPARTMENTS[floor-1]
    accent = 'wood_paint#' + color
    p = 'p' + str(floor)
    clear = fh - .33
    shell = Polygon(ring(y))
    slab = shell.difference(core.buffer(-.035, join_style=2))
    ceiling = Polygon(ring(y+clear)).difference(core.buffer(-.035, join_style=2))
    surface = 'w:floor_parquet_oak' if floor in (1, 6, 7, 11, 14) else 'carpet#73797B'
    with m.solid('wood' if surface.startswith('w:') else 'cloth'):
        m.floor(slab, y+.012, surface, grid=2.7)
    m.floor(ceiling, y+clear, WHITE, grid=3.5, down=True)
    B.zones.append(dict(id='oficina_'+p, kind='room', y=round(y, 2), h=round(clear, 2),
                        poly=np.asarray(shell.exterior.coords)[:-1].round(3).tolist()))
    # Keep the outward-facing curtain wall untouched. Its single-sided panes need
    # a separate inward glass face and mullions following the tapered prism.
    r0, r1 = ring(y), ring(y+clear)
    with m.nosolid():
        for j in range(len(r0)):
            j1 = (j+1) % len(r0)
            near, far = r0[j], r0[j1]
            up, over = r1[j], r1[j1]
            def point(t, h, depth=.065):
                a = near + t*(far-near)
                b = up + t*(over-up)
                u = (far-near)/np.linalg.norm(far-near)
                x, z = a + (b-a)*(h/clear) + depth*np.array([u[1], -u[0]])
                return x, y+h, z
            q = [point(1, 0), point(0, 0), point(0, clear), point(1, clear)]
            m.wtri(q, [(0,1,2), (0,2,3)], 'glass')
            m.quad(point(1, 0), point(0, 0), point(0, .55), point(1, .55), WHITE)
            m.quad(point(1, .55), point(0, .55), point(0, clear), point(1, clear), 'glass_tower')
            with m.lod(L0 | L1):
                # Recessed head track and bronze roller shades on selected panes.
                m.quad(point(1,clear-.15,.12), point(0,clear-.15,.12),
                       point(0,clear,.12), point(1,clear,.12), BRONZE)
                for c in range(cols[j]):
                    u, v = c/cols[j], (c+.045)/cols[j]
                    if (c + 2*floor + 3*j) % 7 in (1,2):
                        end=(c+1)/cols[j]
                        h=clear-.58-.19*((c+floor)%3)
                        m.quad(point(end,h,.13), point(v,h,.13),
                               point(v,clear-.15,.13), point(end,clear-.15,.13), 'glass_frost')
                    m.quad(point(v, .55, .09), point(u, .55, .09),
                           point(u, clear, .09), point(v, clear, .09), BRONZE)
                m.quad(point(1,.55,.09), point(0,.55,.09), point(0,.61,.09), point(1,.61,.09), BRONZE)

    with face(), m.at(0, y+.012, 0), m.nosolid():
        # Gallery from the lift to the emergency stair, with the floor number on
        # both sides. A 2 m cross-aisle leads to the glazed sea-facing offices.
        m.floor(box(4.15,-7.94,18.25,-5.40), .005, 'w:floor_marble', grid=2.5)
        for z in (-7.88, -5.53):
            m.floor(box(4.15,z,18.25,z+.035), .009, BRONZE)
        with m.at(13.32, 0, -5.42, yaw=pi):
            m.box(-.76,.76,0,clear-.02,-.015,.045,accent, skip='yYz')
            num(m, str(floor).zfill(2), 0, 1.06, 1.12, PAPER, .05)
            m.panel((-.55,.91,.55,.935), 'em_soft', .051)
        with m.at(16.9, 0, -3.18, yaw=pi):
            m.panel((-.56, .73, .56, 2.12), accent, .001)
            num(m, str(floor).zfill(2), 0, 1.03, .88, PAPER, .006)
        # Three floor-to-ceiling glazed dividers with clear ends and a central
        # opening. The west bay gets a short coffee counter against the core.
        for a,b in ((2.05, 7.32), (9.95, 12.78), (15.37, 20.47)):
            m.wbox(a, b, 0, clear, -8.26, -8.19, 'glass')
            m.box(a,b,0,.13,-8.26,-8.19, BRONZE)
            m.panel((a,.13,b,clear), 'glass_green', -8.22)
            m.panel((a,1.13,b,1.19), 'glass_frost', -8.21)
            for x in (a, (a+b)*.5, b):
                m.box(x-.026,x+.026,.125,clear,-8.26,-8.18, BRONZE,skip='yY')
        with m.at(3.65, 0, -3.19, yaw=-pi/2):
            m.wbox(-1.65, 1.65, 0, .97, -.34,.34,'wood')
            m.box(-1.65,1.65,0,.91,-.34,.30, accent, skip='zyY')
            m.box(-1.69,1.69,.91,.97,-.35,.37,'granite_dark')
            for x in (-.82,0,.82):
                m.box(x-.01,x+.01,.1,.91,.301,.309,DARK)
                m.box(x-.34,x-.15,.77,.79,.30,.33,'steel')
            m.box(-1.37,-.83,.97,1.4,-.24,.12,IRON)
            m.box(-1.27,-.93,1.06,1.26,.12,.16,'steel')
            m.box(-1.21,-.99,1.28,1.31,.123,.135,'em_teal')
            for x in (.55, .79):
                m.cyl(x,.14,.061,.97,1.1,PAPER,n=8)
        # The changing east facade gets a reading nook and an artwork in the
        # wide northern end. Leave the window perimeter and circulation clear.
        with m.at(20.94, 0, -3.36, yaw=pi/2):
            station(m, 'lounge' if floor%3 else 'cafe', accent, floor)
        for x,z,kind in ((5.32,-11.40,west), (11.50,-11.4,middle), (17.33,-10.34,east)):
            with m.at(x,0,z):
                station(m, kind, accent, floor+round(x))
        with m.at(18.32,0,-2.92,yaw=pi/2):
            m.box(-1.34,1.34,.76,2.40,-.08,0,DARK)
            m.panel((-1.3,.8,1.3,2.36), PAPER,.01)
            for j in range(6):
                a = -1.15 + j*.39
                m.panel((a,.98,a+.33,1.43 + ((floor+5*j)%7)*.12), BRONZE if j%3 else accent,.015)
        for x,z in ((4.68,-5.94), (2.64,-9.18), (14.29,-12.82), (21.08,-6.66)):
            planter(m,x,z,floor+x)
        with m.lod(L0|L1):
            # Acoustic ceiling seams and return-air slots line up with the work bays.
            for j in range(12):
                z=-13.26+.67*j
                m.floor(box(1.72,z,17.28,z+.014), clear-.022, 'metal_paint#8C8F8E', down=True)
            for x in (5.18,11.42,17.27):
                for j in range(4):
                    z=-9.43+.048*j
                    m.floor(box(x-.86,z,x+.86,z+.023),clear-.031,IRON,down=True)
        points = ((3,-4), (8.62,-6.56), (15.2,-6.55), (21,-3.5),
                  (5.25,-11.43), (11.54,-11.43), (17.5,-10.38))
        for x,z in points:
            m.box(x-.95, x+.95, clear-.18, clear-.11, z-.13,z+.13,IRON)
            m.box(x-.90, x+.90, clear-.19, clear-.178, z-.11,z+.11,'em_soft', skip='Y')
            q,r = tq(x,z)
            B.light(q,y+clear-.34,r,2900,(1,.91,.79),7.5,when='always')
    for key,x,z,links in (
        ('ascensor_',8.7,-6.38,['ascensor_pb' if floor == 1 else 'ascensor_p'+str(floor-1),'oficina_'+p,'escalera_'+p]),
        ('escalera_',15.5,-6.4,['escalera_pb' if floor == 1 else 'escalera_p'+str(floor-1),'ascensor_'+p]),
        ('oficina_',8.7,-11.26,['ascensor_'+p])):
        a,b = tq(x,z)
        B.np(key+p,a,y+.012,b,kind='stairs' if key=='escalera_' else 'path',links=links)
