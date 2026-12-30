"""ambientCG (CC0) material index -> assets_src/textures/index/acg.json  {assetId:{type,method,tags,cat,dim[cm],dl:{attr:[url,size]}}}"""
import requests, json, os, sys
H={'User-Agent':'garua-asset-build/1.0'}
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../..')); OUT=os.path.join(ROOT,'assets_src/textures/index/acg.json')
def main():
    if os.path.exists(OUT) and '--force' not in sys.argv: print('cached',OUT); return
    os.makedirs(os.path.dirname(OUT),exist_ok=True); r={}; off=0
    while True:
        d=requests.get('https://ambientcg.com/api/v2/full_json',params={'limit':200,'offset':off,'include':'tagData,displayData,dimensionsData,downloadData'},headers=H,timeout=60).json()
        fa=d['foundAssets']
        for a in fa:
            dl={}
            for f in (a.get('downloadFolders') or {}).values():
                for z in (f.get('downloadFiletypeCategories') or {}).values() if isinstance(f.get('downloadFiletypeCategories'),dict) else []:
                    for x in z['downloads']: dl[x['attribute']]=[x['downloadLink'],x['size']]
            r[a['assetId']]={'type':a['dataType'],'method':a.get('creationMethod'),'tags':a.get('tags'),'cat':a.get('displayCategory'),'dim':[a.get('dimensionX'),a.get('dimensionY'),a.get('dimensionZ')],'dl':dl,'dc':a.get('downloadCount')}
        off+=len(fa); print(off,d['numberOfResults'],flush=True)
        if not fa or off>=d['numberOfResults']: break
    json.dump(r,open(OUT,'w'))
main()
