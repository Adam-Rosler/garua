#!/usr/bin/env python
"""Looks for writing on the SHIPPED albedo maps and puts every find on contact sheets, so that no foreign brand or text slips through.  textscan.py out_prefix [regex of set names] [--jobs 3 --most 9] [--relief | --fine]
--relief: embossed words, looks at the normal maps      --fine: letters of 4 to 7 shipped texels, looks at the 2048 px originals with the painters of labels.py applied (sets of 1024 px and more)
Detector: PP-OCRv3 text detection from the OpenCV model zoo (Apache-2.0), kept in assets_src/props_ph/_ocr, only used as a tool."""
import sys, os, re, glob, json, argparse, numpy as np, cv2
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import shipped as S
MODEL=S.ROOT+'/assets_src/props_ph/_ocr/text_detection_en_ppocrv3_2023may.onnx'; URL='https://github.com/opencv/opencv_zoo/raw/main/models/text_detection_ppocr/text_detection_en_ppocrv3_2023may.onnx'; D=None
def model():
    global D
    if D is None:
        cv2.setNumThreads(1); D=cv2.dnn.TextDetectionModel_DB(cv2.dnn.readNet(MODEL)); D.setBinaryThreshold(.3); D.setPolygonThreshold(.55); D.setMaxCandidates(120); D.setUnclipRatio(1.7); D.setInputParams(1/255.,(1088,1088),(122.67891434,116.66876762,104.00698793))
    return D
def relief(n):
    """normal map lit from the upper left, slopes exaggerated"""
    x,y=n[...,0].astype(np.float32)/127.5-1,n[...,1].astype(np.float32)/127.5-1; q=(-x+y); q-=cv2.GaussianBlur(q,(0,0),24); return np.repeat((128+q/max(float(np.percentile(np.abs(q),99.5)),.06)*110).clip(0,255).astype(np.uint8)[...,None],3,2)
def original(f):
    """albedo of a set at 2048 px before it is reduced"""
    import tex as T, labels; j=[q for q in json.load(open(S.ROOT+'/assets_src/props_ph/_work/tex_jobs.json')) if q['out']==f][0]
    if int(j.get('size') or 512)<1024 or not j.get('albedo'): return None
    al=T.fit(T.rd(j['albedo']),2048).copy()
    if j.get('key') in labels.FIX: d=dict(albedo=al,normal=T.fit(T.rd(j['normal']),2048).copy() if j.get('normal') else None,orm=T.fit(T.rd(j['arm']),2048).copy() if j.get('arm') else None,op=None); labels.FIX[j['key']](d); al=d['albedo']
    return al
def scan(a):
    f,mode=a; rel=mode=='relief'; lo,hi=(8,14) if mode=='fine' else (7,1e9)
    try:
        a=original(f) if mode=='fine' else S.gtex(f,2048)['normal' if rel else 'albedo']
        if a is None: return f,[],None
        im=np.ascontiguousarray(relief(a) if rel else a[...,2::-1]); n=im.shape[0]; k=2048/n; im=cv2.resize(im,(2048,2048),interpolation=cv2.INTER_CUBIC) if k!=1 else im; l=cv2.createCLAHE(3.,(16,16)); lab=cv2.cvtColor(im,cv2.COLOR_BGR2LAB); lab[...,0]=l.apply(lab[...,0]); e=cv2.cvtColor(lab,cv2.COLOR_LAB2BGR); out=[]
        for y in(0,960):
            for x in(0,960):
                q,c=model().detect(e[y:y+1088,x:x+1088])
                for p,s in zip(q,c):
                    r=cv2.minAreaRect((np.array(p,np.float32)+[x,y]).astype(np.float32)); (cx,cy),(w,h),an=r
                    if min(w,h)<lo*k or min(w,h)>hi*k or max(w,h)<16*k: continue
                    if any(np.hypot(cx-o[1][0],cy-o[1][1])<.5*max(h,w,20) for o in out): continue
                    out.append((float(s),(cx,cy),(w,h),an))
        R=[]
        for s,(cx,cy),(w,h),an in out:
            if w<h: w,h,an=h,w,an+90
            an=(an+90)%180-90; z=64/(h*1.25); M=cv2.getRotationMatrix2D((cx,cy),an,z); W=int(min(w*1.12*z,420)); M[:,2]+=[W/2-cx,32-cy]; R.append((s,(int(cx/k),int(cy/k)),cv2.warpAffine(im,M,(W,64),flags=cv2.INTER_AREA if z<1 else cv2.INTER_CUBIC)))
        return f,R,None
    except Exception as x: return f,[],repr(x)
if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('rx',nargs='?',default='.'); ap.add_argument('--jobs',type=int,default=3); ap.add_argument('--most',type=int,default=9); ap.add_argument('--relief',action='store_true'); ap.add_argument('--fine',action='store_true'); a=ap.parse_args()
    if not os.path.exists(MODEL): import urllib.request; os.makedirs(os.path.dirname(MODEL),exist_ok=True); open(MODEL,'wb').write(urllib.request.urlopen(urllib.request.Request(URL,headers={'User-Agent':'asset-pipeline/1.0'}),timeout=100).read())
    F=[os.path.relpath(f,S.PUB) for f in sorted(glob.glob(S.PUB+'/tex/props_ph/*.gtex')) if re.search(a.rx,f)]; import multiprocessing as mp; rows=[]
    with mp.get_context('spawn').Pool(a.jobs) as P:
        for f,R,x in P.imap(scan,[(f,'relief' if a.relief else 'fine' if a.fine else 'albedo') for f in F],chunksize=2):
            if x: print(f,x,flush=True)
            if not R: continue
            R.sort(key=lambda r:-r[0]*r[2].shape[1]); row=np.zeros((86,1900,3),np.uint8); cv2.putText(row,f'{os.path.basename(f)[:-5]}   {len(R)}: '+' '.join(str(r[1]) for r in R[:a.most]),(4,14),0,.42,(0,255,255),1,cv2.LINE_AA); X=4
            for s,_,c in R[:a.most]:
                if X+c.shape[1]>1896: break
                row[20:84,X:X+c.shape[1]]=c; X+=c.shape[1]+8
            rows.append(row)
    for i in range(0,len(rows),22): o=f'{a.out}_{i//22:02d}.jpg'; cv2.imwrite(o,np.concatenate(rows[i:i+22]),[1,88]); print(o,flush=True)
    print(len(F),'textures,',len(rows),'with something that looks like writing')
