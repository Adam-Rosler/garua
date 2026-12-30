"""Shared tiling material sets for props_custom (all sources CC0: Poly Haven `ph:` / ambientCG `acg:`).
T[name] = (source, size px, metres per repeat, dict(options))
 options: neutral=target linear mean (desaturate -> tintable), mean=target linear luminance (keeps hue), sat=saturation factor, flat=0..1 low-frequency flattening, con=contrast around mean,
          rough=(min,max) remap or float add, rmul, metal=float|None(use map), nrm=normal strength, rot=True rotate 90deg, crop=0..1 crop fraction, scr/smudge = extra roughness breakup, chips=amount"""
T={
# --- metals
'paint':        ('proc:paint',      1024,1.0,{}),
'paint_aged':   ('proc:paint_aged', 1024,1.0,{}),
'galv':         ('acg:Metal014',    512,0.6,dict(neutral=.52,con=.8,flat=.7,rough=(.32,.62),metal=1.0)),
'steel_brushed':('acg:Metal009',    512,0.5,dict(neutral=.60,con=.7,flat=.9,rough=(.24,.42),metal=1.0)),
'steel_smooth': ('acg:Metal049C',   512,0.7,dict(neutral=.62,con=.6,flat=.9,rough=(.13,.30),metal=1.0)),
'alu':          ('acg:Metal061A',   512,0.5,dict(neutral=.66,con=.7,flat=.9,rough=(.28,.46),metal=1.0)),
'brass':        ('acg:Metal048B',   512,0.5,dict(mean=.42,flat=.8,rough=(.14,.36),metal=1.0)),
'iron_cast':    ('acg:Metal046B',   512,0.6,dict(mean=.10,sat=.5,flat=.6,rough=(.42,.75),metal=.85,nrm=1.4)),
'rust':         ('acg:Rust009',     512,0.8,dict(mean=.085,flat=.5,rough=(.62,.95),metal=.15)),
'metal_dark':   ('acg:Metal046A',   512,0.5,dict(mean=.13,sat=.4,flat=.8,rough=(.26,.5),metal=1.0)),
'diamond_plate':('acg:DiamondPlate008C',512,0.5,dict(neutral=.42,flat=.6,rough=(.3,.6),metal=1.0)),
# --- plastics / rubber
'plastic':      ('acg:Plastic013A', 512,0.25,dict(neutral=.80,flat=1,con=.5,rough=(.38,.55),metal=0.)),
'plastic_gloss':('proc:gloss',      512,0.4,{}),
'plastic_aged': ('acg:Plastic018B', 512,0.6,dict(neutral=.66,con=.8,flat=.6,rough=(.45,.8),metal=0.)),
'rubber':       ('acg:Rubber004',   512,0.3,dict(mean=.022,sat=.2,flat=1,rough=(.62,.9),metal=0.)),
# --- wood
'wood_oak':     ('ph:oak_veneer_01',1024,0.9,dict(tone=(.46,.31,.18),flat=.5,rough=(.38,.6))),
'wood_walnut':  ('ph:black_walnut_veneer_02',1024,0.9,dict(tone=(.135,.078,.046),flat=.5,rough=(.32,.55),rot=True)),
'wood_cedar':   ('ph:sapele_veneer',1024,0.9,dict(tone=(.235,.105,.052),flat=.5,rough=(.32,.55))),
'wood_light':   ('ph:ash_veneer',   1024,0.9,dict(tone=(.58,.46,.33),flat=.5,rough=(.4,.6),rot=True)),
'wood_pine':    ('ph:coated_pine_02',1024,1.0,dict(tone=(.56,.37,.20),mono=True,con=.8,flat=.5,rough=(.4,.65),rot=True)),
'wood_ext':     ('ph:rough_wood',   1024,1.2,dict(mean=.17,flat=.5,rough=(.6,.95))),
'wood_paint':   ('acg:PaintedWood006C',512,0.8,dict(neutral=.76,flat=.8,con=.8,rough=(.4,.7),metal=0.,rot=True)),
'plywood':      ('ph:plywood',      512,1.2,dict(tone=(.50,.35,.20),flat=.5,rough=(.55,.8),rot=True)),
# --- mineral
'concrete':     ('ph:concrete_wall_008',1024,1.8,dict(tone=(.36,.335,.30),flat=.5,rough=(.72,.95))),
'concrete_agg': ('ph:granular_concrete',512,1.0,dict(mean=.27,sat=.6,flat=.7,rough=(.8,.98))),
'granito':      ('ph:granular_concrete',512,0.62,dict(tone=(.60,.405,.300),flat=.75,rough=(.70,.95))),      # washed salmon terrazzo of the park furniture
'terrazzo':     ('acg:Terrazzo013', 512,0.8,dict(mean=.45,flat=.8,rough=(.18,.4),metal=0.)),
'marble':       ('acg:Marble012',   1024,1.4,dict(mean=.66,sat=.7,flat=.4,rough=(.10,.28),metal=0.)),
'granite':      ('acg:Granite004A', 512,0.8,dict(mean=.045,flat=.8,rough=(.10,.3),metal=0.)),
'porcelain':    ('acg:Porcelain001',512,0.6,dict(neutral=.80,flat=1,con=.4,rough=(.06,.20),metal=0.)),
'brick':        ('ph:red_brick_03', 512,1.2,dict(mean=.17,flat=.5,rough=(.7,.95))),
# --- textiles / soft
'linen':        ('ph:rough_linen',  512,0.35,dict(neutral=.62,flat=1,con=.9,rough=(.8,.98))),
'boucle':       ('acg:Fabric045',   512,0.25,dict(neutral=.62,flat=1,con=.9,rough=(.85,1.),metal=0.)),
'velvet':       ('ph:velour_velvet',512,0.4,dict(neutral=.55,flat=1,con=.8,rough=(.6,.9))),
'canvas':       ('acg:Fabric062',   512,0.25,dict(neutral=.66,flat=1,con=.9,rough=(.78,.96),metal=0.)),
'cotton':       ('ph:cotton_jersey',512,0.2,dict(neutral=.72,flat=1,con=.7,rough=(.82,.98))),
'terry':        ('ph:terry_cloth',  512,0.2,dict(neutral=.72,flat=1,con=.9,rough=(.9,1.))),
'denim':        ('ph:denim_fabric_04',512,0.3,dict(neutral=.50,flat=1,rough=(.8,.95))),
'leather':      ('ph:leather_white',512,0.45,dict(neutral=.70,flat=1,con=.9,rough=(.34,.60))),
'nylon':        ('proc:ripstop',    512,0.12,{}),
'mesh_fabric':  ('acg:Fabric085',   512,0.10,dict(neutral=.55,flat=1,rough=(.7,.9),metal=0.)),
'carpet':       ('acg:Carpet016',   512,0.5,dict(neutral=.50,flat=1,rough=(.9,1.),metal=0.)),
'wicker':       ('acg:Wicker010A',  512,0.3,dict(mean=.24,flat=.8,rough=(.55,.8),metal=0.)),
'rope':         ('acg:Rope001',     512,0.12,dict(mean=.36,flat=.8,rough=(.8,.95),metal=0.)),
# --- paper / misc
'cardboard':    ('acg:Cardboard004',512,0.6,dict(mean=.30,sat=.75,flat=.8,rough=(.75,.92),metal=0.)),
'paper':        ('acg:Paper001',    512,0.4,dict(neutral=.78,flat=1,con=.7,rough=(.72,.9),metal=0.)),
'cork':         ('acg:Cork003',     512,0.35,dict(tone=(.42,.24,.11),flat=.8,rough=(.8,.95),metal=0.)),
'soil':         ('ph:brown_mud_dry',512,0.6,dict(mean=.06,flat=.6,rough=(.85,1.))),
}
T.update({
# --- alpha-tested
'mesh_wire':    ('proc:grid',       256,0.20,{}),
'net':          ('proc:net',        256,0.40,{}),
'steel_perf':   ('proc:perf',       512,0.16,{}),
'mosaic':       ('proc:mosaic',    1024,1.30,{}),
'leaf':         ('proc:leaf',       256,0.10,{}),
# --- food
'crust':        ('proc:crust',      512,0.16,{}),
'meat':         ('proc:meat',       512,0.10,{}),
'greens':       ('proc:greens',     512,0.14,{}),
})
def sources():
    return {v[0] for v in T.values() if not v[0].startswith('proc:')}|{'acg:Scratches004','acg:Scratches002','acg:SurfaceImperfections013','acg:SurfaceImperfections007','acg:Fingerprints001','acg:PaintedMetal012','acg:PaintedMetal006','acg:SurfaceImperfections009','acg:Metal053C','ph:rusty_metal_02','acg:SheetMetal002','ph:beige_wall_001'}
