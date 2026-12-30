"""Lettering font of the street-name plates: Latin subset of Overpass ExtraBold (SIL OFL 1.1) -> public/data/stream/letras.woff2"""
import os
from fontTools import subset
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..')); o=subset.Options(); o.flavor='woff2'; o.layout_features=['kern','liga']; F=subset.load_font(R+'/assets_src/props_custom/fonts/Overpass-800.ttf',o); s=subset.Subsetter(o)
s.populate(text=''.join(chr(c) for c in list(range(32,127))+list(range(0xa1,0x180)))+'–—·º°ª'); s.subset(F); subset.save_font(F,R+'/public/data/stream/letras.woff2',o); print(os.path.getsize(R+'/public/data/stream/letras.woff2'))
