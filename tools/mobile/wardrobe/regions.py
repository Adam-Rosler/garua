"""Extract region IDs only. Skin, clothing and accessories use the desktop IDs."""
import sys
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'models'))
from atlas import surface

data = np.zeros((1024, 768), np.uint8)
for lead, y in [('maca', 0), ('teo', 512)]:
    for part, width, x in [('body', 512, 0), ('head', 256, 512)]:
        mask = surface('tex/chars/' + lead + '_' + part + '.gtex', width*2, regions=True)
        # Match the 8px padding on full-resolution lead atlas slots.
        points = np.floor((np.arange(width) - 4 + .5) * width / (width - 8)).astype(int)
        mask = mask[points.clip(0, width-1)[:, None], points.clip(0, width-1)]
        if part == 'head':
            mask[mask < 204] = 0
        # 0 means original eyes, teeth and metalwork; 1..5 are face, top,
        # trousers, shoes, hair. Hair cards get their ID from the vertex tag.
        region = np.select([mask < 31, mask < 95, mask < 161, mask < 204, mask < 240],
                           [1, 2, 3, 4, 5], default=0)
        data[y:y+width, x:x+width] = region
        if part == 'body':
            assert all(np.count_nonzero(region == i) > 500 for i in (1, 2, 3, 4))
sys.stdout.buffer.write(data.tobytes())
