"""Build repeatable surface tiles and masked architectural details for one sampler."""
from PIL import Image, ImageDraw
import numpy as np
from common import DEST, texture

# These offsets are shared with world/materials.ts. One texel channel distinguishes
# wall tint, unpainted trim and reflective panes, independent of the masonry colour.
SURFACES = [
    'asphalt_worn','asphalt_patched','concrete_road','sidewalk_slab_old',
    'pavers_red','pavers_grey','pavers_herringbone','plaza_granite',
    'kerb_concrete','grass_lawn','grass_wild','soil','sand','pebbles',
    'cliff_conglomerate','cliff_vegetated','bike_lane','wood_deck',
    'pool_tile','gravel','tactile_yellow','concrete_weathered','roof_concrete_dusty',
    'roof_tile_clay','plaster_medium','plaster_weathered','brick_red','metal_corrugated',
    'wood_panel','garage_panel','shutter_rolling','hedge_leaves',
]
SIZE = 256
MARGIN = 5
PANE = 64
TRIM = 151


def base(name, folder='world'):
    rgb = np.asarray(texture(f'tex/{folder}/{name}.gtex',SIZE)).astype(float)[:,:,:3]
    gray = rgb.mean(axis=2)
    # Neutral average. The shader tints this by the measured colour of the face.
    strength = 1.52 if name.startswith(('asphalt', 'concrete','sidewalk','bark_')) else 1.16
    d = (gray / max(1,gray.mean())) ** strength
    norm = rgb / np.maximum(rgb.mean(axis=(0,1)),1)
    paint = np.clip((.78*d[:,:,None] + .22*norm)*183, 25, 254).astype('uint8')
    return Image.fromarray(paint).convert('RGBA')


def architectural(kind):
    im = base('plaster_medium').copy()
    draw = ImageDraw.Draw(im)
    rng = np.random.default_rng(1970+kind)
    def box(x,y,a,b,rgb,alpha=TRIM):
        if x>=a or y>=b: return
        draw.rectangle((x,y,a-1,b-1), fill=(*rgb,alpha))
    def strip(x,y,a,b,c,alpha=255):
        box(x,y,a,b,(c,c,c),alpha)
    def gradient(x,y,a,b,top,bot,alpha=TRIM):
        for j in range(y,b):
            t = (j-y)/max(1,b-y-1)
            rgb = tuple(round(u*(1-t) + v*t) for u,v in zip(top,bot))
            box(x,j,a,j+1,rgb,alpha)
    if kind in (32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47):
        # opening, vertical panes, cross rails, frame, depth
        x,y,a,b,cols,rows,frame,thick = [
            (38,52,218,177,2,1,54,5), (15,47,241,191,3,1,192,5),
            (42,34,214,203,3,2,67,5), (5,30,251,172,3,1,88,4),
            (0,57,256,189,3,1,57,4), (0,0,256,256,2,2,42,3),
            (0,24,256,237,2,2,153,4), (10,29,246,252,3,1,75,5),
            (63,38,193,203,2,3,69,6), (51,40,205,205,2,2,208,6),
            (44,41,212,207,2,1,46,6), (32,41,224,188,3,1,224,6),
            (28,36,228,226,2,2,60,7), (30,52,226,192,2,1,127,5),
            (0,0,256,256,3,1,61,4), (0,0,256,256,2,1,151,5),
        ][kind-32]
        if kind in (33,35,36,37,38,39):
            strip(0,0,256,4,134)
            strip(0,4,256,8,208)
            gradient(0,8,256,21,(120,120,120),(183,183,183),255)
        if kind in (40,41,42,44):
            for i,c in enumerate([118,216,149,228,202,216,124]):
                strip(x-13+i*2,y-13+i*2,a+13-i*2,b+13-i*2,c)
            strip(x-19,y-19,a+19,y-14,227)
            strip(x-19,y-14,a+19,y-8,119)
            strip(x-17,y-8,a+17,y-5,201)
        if y:
            strip(x-3,y-3,a+3,b+4,102)
            strip(x,y,a,b,49,TRIM)
            gradient(x+2,b+5,a+5,min(256,b+21),(105,103,100),(183,182,181),255)
            strip(x-6,b,a+6,b+4,224)
            strip(x-6,b+4,a+6,b+6,135)
        strip(x+1,y+2,a-1,b-1,frame)
        if frame<110:
            strip(x+2,y+thick,a-2,b-2,frame,TRIM)
        for col in range(cols):
            l=x+round(col*(a-x)/cols)+thick
            r=x+round((col+1)*(a-x)/cols)-2
            box(l-2,y+3,l,b-2,(30,32,32))
            strip(r+1,y+4,r+2,b-3,min(frame+65,255),TRIM)
            for row in range(rows):
                frac = [0, .74,1] if kind in (37,38) else [i/rows for i in range(rows+1)]
                t=y+round(frac[row]*(b-y))+thick
                u=y+round(frac[row+1]*(b-y))-2
                c=int(rng.integers(-9,10))
                top = (56+c,90+c,112+c) if kind in (37,38,39) else (44+c,65+c,79+c)
                bot = (99+c,139+c,154+c) if kind in (37,38,39) else (83+c,107+c,112+c)
                gradient(l,t,r,u,top,bot,PANE)
                strip(l,t,r,t+3,28,TRIM)
                box(l,t+3,l+2,u,(34,40,42))
                box(l,u-2,r,u,(111,115,113))
                if kind in (37,38,46,47) and row==0:
                    box(l+3,u-6,r-4,u-5,(153,176,181),PANE)
                # Blinds, linen curtains and the recess behind the sill.
                if rng.uniform() < .52 and kind not in (37,38,46):
                    h=int((u-t)*rng.uniform(.2,.62))
                    gradient(l+2,t+4,r,t+h,(99,103,100),(159,158,143),PANE)
                    for j in range(t+7,t+h,5):box(l+2,j,r,j+1,(97,101,98),PANE)
                if col in (0,cols-1) and kind in (32,33,39,40,41,43,44):
                    for k in range(9):
                        w=(r-l)*.037
                        f = l+3+k*w if col==0 else r-(k+1)*w
                        c=round(128+np.cos(k*2)*22)
                        box(f,t+5,f+w,u-2,(c,c+5,c+3),PANE)
        if kind in (42,45):
            for j in range(y+16,b,15):
                strip(x,j,a,j+2,38,TRIM)
            for i in range(x+9,a-3,13): strip(i,y,i+3,b,37,TRIM)
        if kind==40:
            for i in range(11):
                strip(x-8+i*14,b-32,x-5+i*14,b,49,TRIM)
            strip(x-10,b-34,a+10,b-29,47,TRIM)
    elif 48<=kind<=53:
        # Windows with backlit retail shelving and overlaid street reflections.
        gradient(0,0,256,256,(26,37,42),(65,85,94),PANE)
        palette = [(195,80,48),(220,189,113),(221,220,194),(93,139,151),
                   (63,98,104),(150,66,43),(88,120,85),(189,145,80)]
        for x in (22,149): box(x,34,x+86,39,(245,226,180),TRIM)
        for j in range(2 if kind%3 else 1):
            x=6+130*j
            if kind % 3 == 0: x=118*j + 20
            for k in range(3 if kind%3 else 2):
                t=166-k*35
                strip(x,t,x+103,t+5,62,TRIM)
                box(x,t,x+103,t+2,(144,132,116))
                for i in range(10):
                    c=palette[int(rng.integers(len(palette)))]
                    wid=int(rng.integers(4,10))
                    off=int(rng.integers(10,28))
                    rgb=tuple(round(a*.65+18) for a in c)
                    box(x+3+i*10,t-off,x+3+i*10+wid,t,rgb,PANE)
                    box(x+3+i*10,t-off+2,x+3+i*10+wid,t-off+5,(166,163,132),PANE)
        if kind in (48,50,53):
            x=149 if kind!=50 else 27
            strip(x,63,x+76,103,201,TRIM)
            box(x+4,67,x+72,100,palette[kind%5])
            for j in [0,8,16]:strip(x+9,73+j,x+42+j,76+j,238,TRIM)
        # Broad dark reflections of the avenue inherited from the glass layer.
        for i in range(6):
            x=int(rng.integers(0,232))
            box(x,186+rng.integers(3,15),x+20,213,(52,71,79),PANE)
        for y in (0,49,218):
            strip(0,y,256,y+7,36,TRIM)
            strip(0,y+6,256,y+7,116,TRIM)
        for x in ([0,125,250] if kind%2==0 else [0,79,174,250]):
            strip(x,0,x+6,256,47,TRIM)
            strip(x+1,0,x+2,256,134,TRIM)
        if kind%2==0:
            for x in [110,139]:
                strip(x,130,x+4,176,199,TRIM)
                strip(x+4,130,x+5,176,44,TRIM)
        strip(0,224,256,256,54,TRIM)
        strip(0,225,256,230,131,TRIM)
    elif kind in (54,55):
        im = base('door_wood_dark' if kind==54 else 'wood_slats')
        draw = ImageDraw.Draw(im)
        for i,c in enumerate([55,196,130,220,92]):
            strip(i*4,i*3,256-i*4,256,c)
        for y in (18,133):
            strip(24,y,232,y+106,154)
            strip(31,y+5,225,y+101,185)
            strip(34,y+7,222,y+98,134)
            if kind==55 and y==18:
                gradient(34,y+7,222,y+98,(53,72,83),(101,120,123),PANE)
                for i in range(50,222,31): strip(i,y+7,i+4,y+98,60,TRIM)
        box(195,124,211,157,(65,54,33))
        box(200,127,208,152,(224,196,124))
    elif kind in (56,57):
        im=base('shutter_rolling' if kind==56 else 'garage_wood')
        draw = ImageDraw.Draw(im)
        for i in range(4):strip(i*4,i*2,256-i*4,256-i*2,69+i*23)
        for y in range(10,254,5 if kind==56 else 32):
            strip(12,y,244,y+1,110)
            strip(12,y+1,244,y+2,199)
        strip(110,229,146,233,77,TRIM)
    elif kind == 58:
        for i in range(0,256,32):
            strip(i,0,i+16,256,235,TRIM)
            strip(i+16,0,i+32,256,191)
            strip(i+29,0,i+32,256,166)
    return im


def finishes():
    atlas=Image.new('RGBA',(SIZE*8,SIZE*8))
    for k in range(64):
        if k < 32: tile=base(SURFACES[k])
        elif k<59: tile=architectural(k)
        elif k==59: tile=base('bark_molle','veg')
        elif k==60: tile=base('plaster_stained')
        elif k==61: tile=base('tile_facade_large')
        elif k==62: tile=base('concrete_board_formed')
        else: tile=Image.new('RGBA',(SIZE,SIZE),(183,183,183,255))
        # Guard bands are actual wraps, including at the corners.
        tile=tile.resize((SIZE-2*MARGIN,)*2,Image.Resampling.LANCZOS)
        bordered=np.pad(np.asarray(tile),((MARGIN,MARGIN),(MARGIN,MARGIN),(0,0)),mode='wrap')
        atlas.paste(Image.fromarray(bordered), (k%8*SIZE,k//8*SIZE))
    atlas.save(DEST/'surfaces.webp',quality=85,method=5)
    atlas.resize((1024,1024),Image.Resampling.LANCZOS).save(DEST/'surfaces-lite.webp',quality=84,method=4)
    print('Surfaces', (DEST/'surfaces.webp').stat().st_size)
