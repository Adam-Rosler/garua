"""docs/credits/landmarks.json from the sources named in the headers of public/tex/landmarks/*.gtex, the fonts used in the atlases and the survey data."""
import sys,os,re,json,glob,time,urllib.request
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(f'{HERE}/../../..'); sys.path.insert(0,f'{ROOT}/tools/common')
from gbin import read_gbin
PH=f'{ROOT}/assets_src/landmarks/ph'
FONTS=[ # name, designer, licence (SIL OFL 1.1 unless noted), Google Fonts slug
 ('Abril Fatface','TypeTogether','OFL','Abril+Fatface'),('Archivo Black','Omnibus-Type','OFL','Archivo+Black'),('Barlow Condensed','Jeremy Tribby','OFL','Barlow+Condensed'),('Bebas Neue','Ryoichi Tsunekawa','OFL','Bebas+Neue'),
 ('Bungee','David Jonathan Ross','OFL','Bungee'),('Cinzel Decorative','Natanael Gama','OFL','Cinzel+Decorative'),('DM Serif Display, DM Serif Text','Colophon Foundry, Frank Griesshammer','OFL','DM+Serif+Display'),('Fjalla One','Sorkin Type','OFL','Fjalla+One'),
 ('Great Vibes','Robert Leuschke','OFL','Great+Vibes'),('Kaushan Script','Impallari Type','OFL','Kaushan+Script'),('Limelight','Nicole Fally, Sorkin Type','OFL','Limelight'),('Lobster','Impallari Type, Cyreal','OFL','Lobster'),('Monoton','Vernon Adams','OFL','Monoton'),
 ('Pacifico','Vernon Adams, Jacques Le Bailly, Botjo Nikoltchev, Ani Petrova','OFL','Pacifico'),('Permanent Marker','Font Diner','Apache-2.0','Permanent+Marker'),('Poppins','Indian Type Foundry, Jonny Pinhorn, Ninad Kale','OFL','Poppins'),('Righteous','Astigmatic','OFL','Righteous'),
 ('Saira Stencil One','Omnibus-Type, Hector Gatti','OFL','Saira+Stencil+One'),('Special Elite','Astigmatic','Apache-2.0','Special+Elite'),('Yeseva One','Jovanny Lemonad','OFL','Yeseva+One')]
def info(i):
    f=f'{PH}/{i}/info.json'
    if not os.path.exists(f):
        os.makedirs(os.path.dirname(f),exist_ok=True); r=urllib.request.Request(f'https://api.polyhaven.com/info/{i}',headers={'User-Agent':'open-geodata-research/1.0'}); open(f,'wb').write(urllib.request.urlopen(r,timeout=40).read()); time.sleep(.4)
    return json.load(open(f))
def main():
    use={}
    for f in sorted(glob.glob(f'{ROOT}/public/tex/landmarks/*.gtex')):
        for i in re.findall(r'polyhaven:([a-z0-9_]+)',str(read_gbin(f)[0].get('source') or '')): use.setdefault(i,set()).add(os.path.basename(f)[:-5])
    out=[]
    for i in sorted(use):
        d=info(i); out.append(dict(name=d.get('name') or i,author=', '.join(d.get('authors') or {}) or 'Poly Haven',license='CC0-1.0',url=f'https://polyhaven.com/a/{i}',use='landmark textures (reworked): '+', '.join(sorted(use[i]))))
    for n,a,l,s in FONTS: out.append(dict(name=n,author=a,license='SIL OFL 1.1' if l=='OFL' else 'Apache-2.0',url=f'https://fonts.google.com/specimen/{s}',use='font: lettering on the signs of the landmarks (baked into the sign atlases or as solid letters)'))
    out+=[dict(name='OpenStreetMap: outlines and positions of the landmarks',author='OpenStreetMap contributors',license='ODbL 1.0',url='https://www.openstreetmap.org/copyright',use='ids and outlines of the places the models replace (public/data/landmarks.json)'),
      dict(name='GeoCatastro / GeoServer de la Municipalidad de Miraflores',scope='municipal',author='Municipalidad Distrital de Miraflores – GeoServer / GeoCatastro',license='public open map service (no fees, no access constraints stated)',url='https://geoserver.miraflores.gob.pe',use='position, outline and height of the landmarks; the aerial photo served for measuring only and is not part of the game'),
      dict(name='All landmark models, sign, picture and stained-glass atlases, mosaics, sculptures and invented brands',author='GARÚA project',license='original work',url='',use='public/models/landmarks, public/tex/landmarks'),
      dict(name='embreex / Embree, trimesh, manifold3d, Pillow',author='the respective project teams',license='MIT, Apache-2.0, MIT, Apache-2.0, MIT-CMU',url='https://github.com/trimesh/embreex',use='offline tools only (ray tracing of the baked occlusion, previews); nothing of them is shipped')]
    p=f'{ROOT}/docs/credits/landmarks.json'; json.dump(out,open(p,'w'),ensure_ascii=False,indent=1); print(p,len(out),'entries')
if __name__=='__main__': main()
