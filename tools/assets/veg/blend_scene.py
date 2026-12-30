"""Runs inside Blender, see blend.py: args = data prefix, output png, width, samples, kind"""
import bpy, sys, json, math, time, numpy as np
from mathutils import Vector, Matrix
pre,out,W,S,kind=sys.argv[sys.argv.index('--')+1:][:5]; W=int(W); S=int(S); t0=time.time(); J=json.load(open(pre+'.json')); Z=np.load(pre+'.npz'); bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; wall=lambda m:kind=='wall' or m['min'][2]>-.12 and kind=='climber'
def yup(p): return np.stack([p[:,0],-p[:,2],p[:,1]],1)          # game (Y up, Z south) -> Blender (Z up)
def img(path,cs): i=bpy.data.images.load(path,check_existing=True); i.colorspace_settings.name=cs; return i
M={}
def material(p):
    k=p['mat']
    if k in M: return M[k]
    m=bpy.data.materials.new(k); m.use_nodes=True; N,L=m.node_tree.nodes,m.node_tree.links; N.clear(); o=N.new('ShaderNodeOutputMaterial'); b=N.new('ShaderNodeBsdfPrincipled'); b.inputs['Specular IOR Level'].default_value=.4
    if p['tex']:
        a=N.new('ShaderNodeTexImage'); a.image=img(p['tex']+'_albedo.png','sRGB'); a.image.alpha_mode='CHANNEL_PACKED'; mul=N.new('ShaderNodeMix'); mul.data_type='RGBA'; mul.blend_type='MULTIPLY'; mul.inputs['Factor'].default_value=1; L.new(a.outputs['Color'],mul.inputs[6]); vc=N.new('ShaderNodeVertexColor'); vc.layer_name='col'; sp=N.new('ShaderNodeSeparateColor'); L.new(vc.outputs['Color'],sp.inputs[0]); hue=N.new('ShaderNodeMix'); hue.data_type='RGBA'; L.new(sp.outputs[1],hue.inputs['Factor']); bc=p['base']
        hue.inputs[6].default_value=(.86*bc[0],.94*bc[1],.80*bc[2],1) if p['veg']=='leaf' else (*bc[:3],1); hue.inputs[7].default_value=(1.10*bc[0],1.04*bc[1],.92*bc[2],1) if p['veg']=='leaf' else (*bc[:3],1); L.new(hue.outputs[2],mul.inputs[7]); al=mul.outputs[2]
        n=N.new('ShaderNodeTexImage'); n.image=img(p['tex']+'_normal.png','Non-Color'); nm=N.new('ShaderNodeNormalMap'); nm.uv_map='uv'; nm.inputs['Strength'].default_value=p['ns']; L.new(n.outputs['Color'],nm.inputs['Color']); L.new(nm.outputs['Normal'],b.inputs['Normal'])
        r=N.new('ShaderNodeTexImage'); r.image=img(p['tex']+'_orm.png','Non-Color'); rs=N.new('ShaderNodeSeparateColor'); L.new(r.outputs['Color'],rs.inputs[0]); L.new(rs.outputs[1],b.inputs['Roughness']); L.new(al,b.inputs['Base Color'])
        if p['veg']=='leaf':
            tr=N.new('ShaderNodeBsdfTranslucent'); y=N.new('ShaderNodeMix'); y.data_type='RGBA'; y.blend_type='MULTIPLY'; y.inputs['Factor'].default_value=1; L.new(al,y.inputs[6]); y.inputs[7].default_value=(1.0,1.1,.4,1); L.new(y.outputs[2],tr.inputs['Color']); L.new(nm.outputs['Normal'],tr.inputs['Normal'])
            ad=N.new('ShaderNodeAddShader'); L.new(b.outputs[0],ad.inputs[0]); L.new(tr.outputs[0],ad.inputs[1]); cut=N.new('ShaderNodeMath'); cut.operation='GREATER_THAN'; cut.inputs[1].default_value=.5; L.new(a.outputs['Alpha'],cut.inputs[0]); tp=N.new('ShaderNodeBsdfTransparent'); mx=N.new('ShaderNodeMixShader'); L.new(cut.outputs[0],mx.inputs[0]); L.new(tp.outputs[0],mx.inputs[1]); L.new(ad.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],o.inputs[0])
        else: L.new(b.outputs[0],o.inputs[0])
    else: b.inputs['Base Color'].default_value=(*p['base'][:3],1); b.inputs['Roughness'].default_value=p['rough']; L.new(b.outputs[0],o.inputs[0])
    M[k]=m; return m
def mesh(name,P,I,N=None,U=None,C=None,mat=None,x=0.,y=0.):
    me=bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co',P.astype(np.float32).ravel()); me.loops.add(I.size); me.loops.foreach_set('vertex_index',I.ravel().astype(np.int32)); me.polygons.add(len(I)); me.polygons.foreach_set('loop_start',np.arange(0,I.size,3,dtype=np.int32)); me.polygons.foreach_set('use_smooth',np.ones(len(I),bool)); me.update(calc_edges=True)
    if U is not None: l=me.uv_layers.new(name='uv'); u=U[I.ravel()].copy(); u[:,1]=1-u[:,1]; l.data.foreach_set('uv',u.astype(np.float32).ravel())
    if C is not None: c=me.color_attributes.new('col','FLOAT_COLOR','POINT'); c.data.foreach_set('color',C.astype(np.float32).ravel())
    if N is not None: me.normals_split_custom_set_from_vertices(N.astype(np.float32).tolist())
    if mat: me.materials.append(mat)
    o=bpy.data.objects.new(name,me); o.location=(x,y,0); sc.collection.objects.link(o); return o
def plain(n,c,r=.8):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; return m
H=max(max(m['max'][1] for m in J['models']),1.9); G=.10*H+.12; x=1.1; items=[]
for m in J['models']: w0,w1=-m['min'][0],m['max'][0]; x+=w0; items.append((m,x)); x+=w1+G
width=x; hang=min(m['min'][1] for m in J['models']); lift=-hang if hang<-.6 else 0.
for m,x0 in items:
    for p in m['parts']:
        k=p['key']; P=yup(Z[k+'_p']); P[:,2]+=lift if m['min'][1]<-.6 else 0
        mesh(k,P,Z[k+'_i'],yup(Z[k+'_n']) if p['veg']=='bark' else None,Z[k+'_u'],Z[k+'_c'],material(p),x0)
    if wall(m): a=m['min'][0]-G*.45; b=m['max'][0]+G*.45; h=m['max'][1]+.25; mesh('wall',np.array([[a,.10,0],[b,.10,0],[b,.10,h],[a,.10,h]])*np.array([1,.05,1]),np.array([[0,1,2],[0,2,3]]),mat=plain('wall',(.52,.47,.38)),x=x0)
prof=[(0,.0),(.10,.02),(.105,.10),(.085,.45),(.115,.52),(.15,.85),(.16,.98),(.155,1.15),(.20,1.38),(.17,1.45),(.06,1.50),(.062,1.55),(.095,1.60),(.10,1.68),(.06,1.74),(0,1.75)]; A=np.linspace(0,2*np.pi,25); P=np.array([[r*math.cos(t),r*math.sin(t)*.62,y] for r,y in prof for t in A]); I=np.array([q for j in range(len(prof)-1) for i in range(24) for q in((j*25+i,j*25+i+1,j*25+i+25),(j*25+i+1,j*25+i+26,j*25+i+25))]); mesh('figure',P,I,mat=plain('fig',(.30,.27,.25)),x=.35,y=-.3)
gm=plain('ground',(.23,.22,.20),.9); N,L=gm.node_tree.nodes,gm.node_tree.links; nz=N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=1.7; nz.inputs['Detail'].default_value=9; cr=N.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color=(.17,.16,.145,1); cr.color_ramp.elements[1].color=(.30,.285,.26,1); tc=N.new('ShaderNodeTexCoord'); L.new(tc.outputs['Object'],nz.inputs['Vector']); L.new(nz.outputs[0],cr.inputs[0]); L.new(cr.outputs[0],N['Principled BSDF'].inputs['Base Color'])
mesh('ground',np.array([[-400,-400,0],[400,-400,0],[400,400,0],[-400,400,0]],float),np.array([[0,1,2],[0,2,3]]),mat=gm)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; n=w.node_tree.nodes; bg=n.get('Background') or n.new('ShaderNodeBackground'); sk=n.new('ShaderNodeTexSky')
for k,v in(('sky_type','MULTIPLE_SCATTERING'),('sun_disc',False),('sun_elevation',math.radians(48)),('sun_rotation',math.radians(140)),('air_density',1.),('aerosol_density',1.6)):
    try: setattr(sk,k,v)
    except Exception as e: print('sky',k,e)
w.node_tree.links.new(sk.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=.075
sd=bpy.data.lights.new('sun','SUN'); sd.energy=5.2; sd.angle=math.radians(.53); sd.color=(1,.93,.82); so=bpy.data.objects.new('sun',sd); sc.collection.objects.link(so); so.rotation_euler=(math.radians(42),0,math.radians(38))
asp=1.0*W; fov=math.radians(34 if H>4 else 28); y1=H*1.06+.05; y0=-.10*H-.05; hh=y1-y0; Hpx=int(min(W*.62,max(W*.34,W*hh/width))); Hpx-=Hpx%2; asp=W/Hpx; vw=max(width,hh*asp); d=vw/2/math.tan(fov/2); eye=1.6 if H>3 else max(.55,H*1.0)
cd=bpy.data.cameras.new('c'); cd.sensor_width=36; cd.lens=18/math.tan(fov/2); cd.clip_end=3000; c=bpy.data.objects.new('c',cd); sc.collection.objects.link(c); sc.camera=c
tilt=0. if H>3 else math.atan2(eye-H*.45,d); c.location=(width/2-.3,-d,eye); c.rotation_euler=(math.pi/2-tilt,0,0); cd.shift_y=((y0+y1)/2-eye)/vw if H>3 else 0.
r=sc.render; r.engine='CYCLES'; r.resolution_x=W; r.resolution_y=Hpx; r.filepath=out; r.image_settings.file_format='PNG'; cy=sc.cycles; cy.device='CPU'; cy.samples=S; cy.use_adaptive_sampling=True; cy.adaptive_threshold=.03; cy.max_bounces=7; cy.diffuse_bounces=3; cy.transmission_bounces=5; cy.transparent_max_bounces=48; cy.sample_clamp_indirect=6; cy.use_denoising=True
try: cy.denoiser='OPENIMAGEDENOISE'
except Exception: pass
sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast' if 'AgX - Medium High Contrast' in [l.name for l in bpy.types.ColorManagedViewSettings.bl_rna.properties['look'].enum_items] else 'None'; sc.view_settings.exposure=.15
bpy.ops.render.render(write_still=True); print('VEG',J['id'],f'{len(items)} variants {W}x{Hpx} {time.time()-t0:.0f} s')
