"""Material table: names are the runtime shader contract (docs/specs/vehicles.md, src/vehicles/mesh.ts kindOf/lampOf).
em_* emissive = colour with peak ~1 (the vehicle shader multiplies it by the luminance of its lamp channel); NITS = what a generic renderer should use when the lamp is on."""
T = 'tex/vehicles/cars/'
def M(base, rough, metal=0., set=None, alpha='opaque', emissive=(0, 0, 0), coat=0., trans=0., ds=False, shading='default', ns=1.):
    return dict(baseColor=[*base, 1.] if len(base) == 3 else list(base), roughness=rough, metalness=metal, set=T + set if set else None, alphaMode=alpha, alphaCutoff=.5, emissive=list(emissive), clearcoat=coat, transmission=trans, doubleSided=ds, shading=shading, normalScale=ns)
EM = lambda base, rough, em, metal=0.: M(base, rough, metal, emissive=em, shading='emissive')
LV = lambda *c: M(c, .42, 0., coat=1., shading='carpaint')
MATS = {
 'paint': M((.80, .80, .78), .38, .35, coat=1., shading='carpaint'), 'paint2': M((.012, .012, .014), .38, .1, coat=1., shading='carpaint'),
 'glass': M((.80, .86, .83, .18), .02, alpha='blend', trans=.9, ds=True, shading='glass'), 'glass_tint': M((.16, .18, .18, .72), .02, alpha='blend', trans=.6, ds=True, shading='glass'),
 'chrome': M((.78, .78, .79), .07, 1.), 'mirror': M((.88, .89, .90), .02, 1.), 'alu': M((.62, .63, .65), .28, 1.), 'plastic_black': M((.022, .022, .023), .58, set='plastic_grain.gtex'), 'plastic_gloss': M((.008, .008, .009), .10, coat=1.),
 'rubber': M((.014, .014, .014), .72), 'tyre': M((.024, .024, .025), .86, set='tyre.gtex'), 'leather': M((.045, .042, .040), .50, set='leather.gtex'), 'fabric': M((.075, .076, .080), .92, set='fabric.gtex', shading='cloth'), 'carpet': M((.028, .028, .030), .96, set='carpet.gtex', shading='cloth'),
 'screen': M((1, 1, 1), .12, set='screen.gtex', emissive=(1.4, 1.4, 1.4), shading='emissive'), 'lens_clear': M((.96, .97, .98, .06), .02, alpha='blend', trans=.95, ds=True, shading='glass'), 'lens_red': M((.62, .012, .010, .55), .03, alpha='blend', trans=.7, ds=True, shading='glass'), 'lens_amber': M((.85, .30, .015, .55), .03, alpha='blend', trans=.7, ds=True, shading='glass'), 'lens_blue': M((.015, .075, .62, .60), .03, alpha='blend', trans=.6, ds=True, shading='glass'),
 'em_head': EM((.88, .90, .93), .16, (1., .97, .92), .2), 'em_head_refl': EM((.80, .80, .81), .09, (.10, .097, .090), 1.), 'em_high': EM((.88, .90, .93), .16, (1., .97, .92), .2), 'em_drl': EM((.86, .88, .90), .18, (1., .98, .95)), 'em_fog': EM((.84, .85, .86), .16, (1., .92, .78), .2),
 'em_tail': EM((.42, .012, .010), .22, (1., .030, .020)), 'em_brake': EM((.46, .014, .010), .22, (1., .040, .020)), 'em_ind': EM((.72, .30, .05), .22, (1., .42, .030)), 'em_rev': EM((.80, .81, .82), .2, (1., .98, .93)),
 'em_taxi': EM((.86, .84, .76), .34, (1., .80, .36)), 'em_blue': EM((.03, .10, .55), .12, (.04, .20, 1.)), 'em_red': EM((.55, .015, .012), .12, (1., .030, .020)), 'em_lamp': EM((.84, .83, .79), .3, (1., .90, .74)),
 'disc': M((.42, .42, .43), .34, 1., set='disc.gtex'), 'under': M((.020, .020, .021), .85), 'plate': M((.86, .87, .85), .38, set='plate.gtex'),
 # team extras: steel (kind metal), rust decal (alpha blended), light roof lining, liveries (lacquer in a fixed colour, never recoloured)
 'rust': M((1, 1, 1), 1., set='rust.gtex', alpha='blend'), 'interior_light': M((.30, .29, .27), .92, set='fabric.gtex', shading='cloth'), 'steel': M((.30, .30, .31), .42, .9),
 'livery_black': LV(.010, .010, .011), 'livery_white': LV(.80, .80, .78), 'livery_teal': LV(.006, .125, .118), 'livery_navy': LV(.010, .026, .085), 'livery_yellow': LV(.80, .44, .012), 'livery_red': LV(.42, .016, .014),
}
NITS = dict(em_head=90000, em_head_refl=90000, em_high=160000, em_drl=5000, em_fog=30000, em_tail=1500, em_brake=9000, em_ind=12000, em_rev=9000, em_taxi=1500, em_blue=42000, em_red=42000, em_lamp=900, screen=260)
