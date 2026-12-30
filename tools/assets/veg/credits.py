"""docs/credits/veg.json : every third-party source that ended up in shipped vegetation textures (all CC0)."""
import os, re, json, time, requests
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..')); H={'User-Agent':'garua-asset-build/1.0'}
def main():
    out=[]; lv=open(HERE+'/leaves.py').read(); bk=open(HERE+'/bark.py').read(); C=ROOT+'/assets_src/veg/ph_authors.json'; A=json.load(open(C)) if os.path.exists(C) else {}
    for i in sorted(set(re.findall(r"'((?:LeafSet|Foliage)\d{3})'",lv))): out.append(dict(name=i,author='ambientCG (Lennart Demes)',license='CC0-1.0',url=f'https://ambientcg.com/a/{i}',use='veg: leaf scans re-lit, re-coloured and arranged into twig cards (public/tex/veg/*.gtex)'))
    for i in sorted(set(re.findall(r"acg:(\w+)",bk))): out.append(dict(name=i,author='ambientCG (Lennart Demes)',license='CC0-1.0',url=f'https://ambientcg.com/a/{i}',use='veg: bark_*.gtex'))
    for i in sorted(set(re.findall(r"ph:(\w+)",bk))|set(re.findall(r"ph_tex/(\w+)",lv))):
        if i not in A: A[i]=requests.get('https://api.polyhaven.com/info/'+i,headers=H,timeout=60).json(); A[i]={k:A[i][k] for k in('name','authors')}; time.sleep(.3)
        out.append(dict(name=A[i]['name'],author=', '.join(A[i]['authors']),license='CC0-1.0',url='https://polyhaven.com/a/'+i,use='veg: bark_*.gtex'))
    json.dump(A,open(C,'w')); os.makedirs(ROOT+'/docs/credits',exist_ok=True); json.dump(out,open(ROOT+'/docs/credits/veg.json','w'),indent=1,ensure_ascii=False); print('credits',len(out))
if __name__=='__main__': main()
