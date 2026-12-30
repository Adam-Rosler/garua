"""CC0-only access to Freesound recordings through the FSD50K metadata (labels verified by humans, licence stored per clip).
  fsd.py find "Label1,Label2" "regex on title/tags/description" [-x "exclude regex"] [-n 40] [--max 30]
Clips are fetched one by one from the HF mirror of FSD50K into assets_src/audio/fsd/clips (never shipped as is)."""
import csv, json, os, re, sys, subprocess, html
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')); M = R + '/assets_src/audio/fsd'; C = M + '/clips'
_IDX = None


def index():
    global _IDX
    if _IDX is None:
        _IDX = {}
        for sp in ('dev', 'eval'):
            lab = {r['fname']: r['labels'].split(',') for r in csv.DictReader(open(f'{M}/meta/{sp}.csv'))}
            for i, v in json.load(open(f'{M}/meta/{sp}_clips_info_FSD50K.json')).items():
                if 'publicdomain/zero' in v['license']:
                    _IDX[i] = dict(id=i, split=sp, title=v['title'], tags=v['tags'], desc=re.sub('<[^>]+>', '', html.unescape(v['description'])), by=v['uploader'], labels=lab.get(i, []))
    return _IDX


def find(labels, rx='', ex='', n=40):
    L = [l for l in labels.split(',') if l]; out = []
    for v in index().values():
        if L and not any(l in v['labels'] for l in L): continue
        t = v['title'] + ' ' + ' '.join(v['tags']) + ' ' + v['desc']
        if rx and not re.search(rx, t, re.I): continue
        if ex and re.search(ex, t, re.I): continue
        out.append(v)
    return out[:n] if n else out


def fetch(i):
    i = str(i); v = index()[i]; p = f'{C}/{i}.wav'; os.makedirs(C, exist_ok=True)
    if not os.path.exists(p) or os.path.getsize(p) < 1000:
        u = f"https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/{v['split']}/{i}.wav"
        subprocess.run(['curl', '-sL', '--retry', '3', '-A', 'Mozilla/5.0', '-o', p, u], check=True)
    return p


def fetch_many(ids, jobs=6):
    from concurrent.futures import ThreadPoolExecutor
    index()                                          # load the table once, before the threads ask for it
    with ThreadPoolExecutor(jobs) as e: return list(e.map(fetch, ids))


if __name__ == '__main__':
    a = sys.argv[1:]; ex = a[a.index('-x') + 1] if '-x' in a else ''; n = int(a[a.index('-n') + 1]) if '-n' in a else 40
    for v in find(a[1], a[2] if len(a) > 2 and not a[2].startswith('-') else '', ex, n):
        print(v['id'], '|', v['title'][:70], '|', v['by'], '|', ','.join(v['labels'][:4]), '|', v['desc'][:90].replace('\n', ' '))
