"""Transparent product photos for label art, rendered by us from CC0 Poly Haven models -> assets_src/props_custom/pics/<name>.png
venv: foodpics.py  (downloads, then calls Blender on itself)"""
import sys, os, json
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
J=[('apple','food_apple_01',30,18),('avocado','food_avocado_01',25,30),('ginger','food_ginger_01',20,40),('kiwi','food_kiwi_01',25,30),('lime','food_lime_01',25,25),('lychee','food_lychee_01',25,30),('pear','food_pears_asian_01',25,20),('pomegranate','food_pomegranate_01',25,25),('banana','bananas',35,25),('lemon','lemon',30,30),('croissant','croissant',30,30),('carrotcake','carrot_cake',35,25),('choccake','strawberry_chocolate_cake',35,28),('buns','hamburger_buns',25,20),('camote','sweet_potato',30,25),('onion','yellow_onion',30,25),('duck','rubber_duck_toy',35,12),('watch','digital_wrist_watch',25,25),('flower','flower_gazania',10,50),('tea','tea_set_01',30,25),('fern','fern_02',10,20)]
D=os.path.abspath(HERE+'/../../..')+'/assets_src/props_custom'
if __name__=='__main__' and 'bpy' not in sys.modules and not any('blender' in a for a in sys.argv):
    try: import bpy; inb=True
    except ImportError: inb=False
else: inb=True
if not inb:
    import fetch, subprocess
    for n,i,_,_ in J:
        d=f'{D}/ph_models/{i}'; os.makedirs(d,exist_ok=True); g=f'{d}/{i}.gltf'
        if os.path.exists(g): continue
        try:
            q=json.loads(fetch.get(f'https://api.polyhaven.com/files/{i}'))['gltf']['1k']['gltf']
            for p,v in q['include'].items(): os.makedirs(os.path.dirname(f'{d}/{p}'),exist_ok=True); open(f'{d}/{p}','wb').write(fetch.get(v['url']))
            open(g,'wb').write(fetch.get(q['url']))
        except Exception as e: print(i,e)
    r=subprocess.run(['blender','-b','--factory-startup','-P',os.path.abspath(__file__)],capture_output=True,text=True); print((r.stdout+r.stderr)[-600:])
else:
    import bpy, math, numpy as np; from mathutils import Vector
    sc=bpy.context.scene; sc.render.engine='CYCLES'; pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='OPTIX'; pr.get_devices()
    for d in pr.devices: d.use=d.type!='CPU'
    sc.cycles.device='GPU'; sc.cycles.samples=64; sc.render.film_transparent=True; sc.render.resolution_x=sc.render.resolution_y=480; sc.view_settings.view_transform='Standard'
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    W=bpy.data.worlds.new('w'); sc.world=W; W.use_nodes=True; e=W.node_tree.nodes.new('ShaderNodeTexEnvironment'); e.image=bpy.data.images.load(D+'/hdri/photo_studio_loft_hall_1k.hdr'); W.node_tree.links.new(e.outputs[0],W.node_tree.nodes['Background'].inputs[0]); W.node_tree.nodes['Background'].inputs[1].default_value=1.1
    s=bpy.data.lights.new('s','SUN'); s.energy=2.2; s.angle=.2; so=bpy.data.objects.new('s',s); so.rotation_euler=(.7,.3,.6); sc.collection.objects.link(so)
    c=bpy.data.cameras.new('c'); c.lens=85; co=bpy.data.objects.new('c',c); sc.collection.objects.link(co); sc.camera=co
    for n,i,az,el in J:
        g=f'{D}/ph_models/{i}/{i}.gltf'; o=f'{D}/pics/{n}.png'
        if not os.path.exists(g) or os.path.exists(o): continue
        b=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=g); nw=[x for x in bpy.data.objects if x not in b]; P=[x.matrix_world@Vector(v) for x in nw if x.type=='MESH' for v in x.bound_box]; lo=np.min([p[:] for p in P],0);hi=np.max([p[:] for p in P],0); t=Vector((lo+hi)/2); R=np.linalg.norm(hi-lo)/2; a,l=math.radians(az),math.radians(el)
        d=Vector((math.sin(a)*math.cos(l),-math.cos(a)*math.cos(l),math.sin(l))); co.location=t+d*(R*1.02/math.sin(math.atan(18/85))); co.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler(); c.clip_start=.001; sc.render.filepath=o; bpy.ops.render.render(write_still=True)
        for x in nw: bpy.data.objects.remove(x)
