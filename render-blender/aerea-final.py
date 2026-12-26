"""Closer aerial composition from the verified plan. Vegetation beyond measured plan is illustrative."""
import bpy, math, random, sys
from mathutils import Vector
from pathlib import Path
from math import sin,cos,pi
R=Path(__file__).resolve().parent;out=R/'aerea-final';out.mkdir(exist_ok=True)
s=bpy.context.scene;random.seed(479)
# Macro tonal variation: combine PBR scanned albedo with heterogeneous ground cover at several scales.
grass=bpy.data.materials['Pasto - Poly Haven'];n=grass.node_tree.nodes;l=grass.node_tree.links;p=n.get('Principled BSDF')
grade=next(x for x in n if x.type=='MIX_RGB')
geo=n.new('ShaderNodeNewGeometry')
noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=.19;noise.inputs['Detail'].default_value=3.0;noise.inputs['Roughness'].default_value=.68;l.new(geo.outputs['Position'],noise.inputs['Vector'])
r=n.new('ShaderNodeValToRGB');cr=r.color_ramp;cr.elements.remove(cr.elements[1]);cr.elements[0].position=.17;cr.elements[0].color=(.18,.34,.08,1)
for pos,col in [(.37,(.32,.52,.13,1)),(.56,(.55,.68,.26,1)),(.75,(.81,.77,.42,1)),(.92,(.92,.80,.53,1))]:cr.elements.new(pos).color=col
l.new(noise.outputs['Fac'],r.inputs[0]);l.new(r.outputs['Color'],grade.inputs[2])
# Secondary noise at 0.5 m scale gives varied patchiness across the turf.
noise2=n.new('ShaderNodeTexNoise');noise2.inputs['Scale'].default_value=1.7;noise2.inputs['Detail'].default_value=3;l.new(geo.outputs['Position'],noise2.inputs['Vector']);k=n.new('ShaderNodeMapRange');k.inputs['To Min'].default_value=.61;k.inputs['To Max'].default_value=1.08;l.new(noise2.outputs['Fac'],k.inputs['Value'])
mul=n.new('ShaderNodeMixRGB');mul.blend_type='MULTIPLY';mul.inputs[0].default_value=1;l.new(grade.outputs[0],mul.inputs[1]);l.new(k.outputs['Result'],mul.inputs[2]);l.new(mul.outputs[0],p.inputs['Base Color'])
# Earth tone: darker underneath closed maize, variable exposed ground at the other plots.
soil=bpy.data.materials['Suelo - Poly Haven'];n=soil.node_tree.nodes;l=soil.node_tree.links;p=n.get('Principled BSDF')
tex=p.inputs['Base Color'].links[0].from_socket;noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=.6;noise.inputs['Detail'].default_value=4;l.new(n.new('ShaderNodeNewGeometry').outputs['Position'],noise.inputs['Vector'])
r=n.new('ShaderNodeValToRGB');r.color_ramp.elements[0].color=(.34,.29,.19,1);r.color_ramp.elements[1].color=(.86,.80,.64,1);l.new(noise.outputs['Fac'],r.inputs[0]);mul=n.new('ShaderNodeMixRGB');mul.blend_type='MULTIPLY';mul.inputs[0].default_value=1;l.new(tex,mul.inputs[1]);l.new(r.outputs['Color'],mul.inputs[2]);l.new(mul.outputs[0],p.inputs['Base Color'])
# Increase *contextual* stand coverage in the six dark plots, while keep each experimental position untouched.
import json
G=json.loads((R/'geometry.json').read_text())
def reset_points(name,pts):
 ob=bpy.data.objects[name];m=bpy.data.meshes.new(name+' distribución visual');m.from_pydata(pts,[],[]);m.update();ob.data=m;return ob
def configure_scale(ob,lo,hi,xy):
 ng=ob.modifiers[0].node_group
 rng=next(x for x in ng.nodes if x.bl_idname=='FunctionNodeRandomValue' and x.inputs['Seed'].default_value==0)
 rng.inputs[0].default_value=(xy*.82,xy*.82,lo);rng.inputs[1].default_value=(xy*1.16,xy*1.16,hi)
dense=[];sparse=[]
for p in G['CONTEXT_PLOTS']:
 rows,plants=(13,40) if p['row']<=2 else (9,28)
 for r in range(rows):
  for k in range(plants):
   point=(p['x']+(r+.5)*p['w']/rows+random.uniform(-.10,.10),p['z']+.10+(k+.5)*(p['l']-.2)/plants+random.uniform(-.04,.04),0)
   (dense if p['row']<=2 else sparse).append(point)
configure_scale(reset_points('Parcelas delanteras - ilustración',dense),.88,1.40,.63)
configure_scale(reset_points('Parcelas traseras - ilustración',sparse),.16,.55,.25)
# Natural-looking leafy crowns at the boundary suggested by the low resolution aerial reference.
# Entirely contextual, outside experimental plots and paths; no inferred tree locations/species in the scientific model.
coll=bpy.data.collections.new('Contexto vegetal ilustrativo fuera de la parcela');s.collection.children.link(coll)
def mat(name,color,rough):
 m=bpy.data.materials.new(name);m.use_nodes=True;bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=rough;return m
leafm=[mat('Follaje '+str(i),c,.82) for i,c in enumerate([(.032,.085,.021),(.046,.131,.025),(.075,.17,.037),(.11,.20,.039),(.16,.24,.049)])];bark=mat('Madera contextual',(.13,.085,.038),.95)
def mesh_obj(name,verts,faces,mats,mi=None):
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
 ob=bpy.data.objects.new(name,mesh);coll.objects.link(ob)
 for m in mats:mesh.materials.append(m)
 if mi:
  for poly,index in zip(mesh.polygons,mi):poly.material_index=index
 return ob
for it,(x,y,H,spread) in enumerate([(13.5,-29.9,6.2,2.75),(15.7,-34.5,7.5,3.6),(10.2,-37.1,6.4,3.1),(4.9,-39.6,7,3.65),(19,-24.2,5.2,2.8),(-33.6,-34.8,3.6,2.0)]):
 v=[];f=[];mi=[];branches=[]
 def twig(a,b,ra,rb):
  u=(Vector(b)-Vector(a)).normalized();q=u.cross(Vector((0,1,0)))
  if q.length<.1:q=u.cross(Vector((1,0,0)))
  q.normalize();r=u.cross(q)
  j=len(v)
  for c,rr in [(a,ra),(b,rb)]:
   for n in range(7):
    t=2*pi*n/7;v.append(tuple(Vector(c)+rr*(q*cos(t)+r*sin(t))))
  for n in range(7):
   k=(n+1)%7;f.append((j+n,j+k,j+7+k,j+7+n));mi.append(0)
 twig((x,y,0),(x+.2,y,H*.67),.17,.05)
 for k in range(17):
  a=k*2.39996;z=H*(.65+.32*random.random());r=spread*(.37+.57*random.random());a0=(x,y,H*(.32+random.random()*.25));b=(x+cos(a)*r,y+sin(a)*r,z);twig(a0,b,.045,.010);branches.append((b,.62+random.random()*.72))
 mesh_obj('Tronco contextual '+str(it),v,f,[bark],mi)
 v=[];f=[];mi=[]
 for center,rad in branches:
  for k in range(550):
   phi=random.uniform(0,2*pi);u=random.uniform(-1,1);r=rad*random.random()**(1/3);xx=center[0]+r*math.sqrt(1-u*u)*cos(phi);yy=center[1]+r*math.sqrt(1-u*u)*sin(phi);zz=center[2]+r*u*.72
   angle=random.uniform(0,2*pi);length=random.uniform(.065,.17);width=length*random.uniform(.30,.57);tilt=random.uniform(-.5,.5);d=(cos(angle),sin(angle));side=(-d[1],d[0])
   j=len(v);v.extend([(xx-d[0]*length,yy-d[1]*length,zz-tilt*length),(xx+side[0]*width,yy+side[1]*width,zz+.015),(xx+d[0]*length,yy+d[1]*length,zz+tilt*length),(xx-side[0]*width,yy-side[1]*width,zz+.015)])
   f.append((j,j+1,j+2,j+3));mi.append(random.randrange(len(leafm)))
 mesh_obj('Copa de borde ilustrativa '+str(it),v,f,leafm,mi)
# Convert the viewer's right-handed (x, up, depth) coordinates to Blender (x, -depth, up).
# Previous preview used (x, depth, up); fix the visualization's handedness, never the scientific coordinates/IDs.
for ob in s.objects:
 if ob.type=='MESH':
  for v in ob.data.vertices:v.co.y=-v.co.y
  if len(ob.data.polygons):ob.data.flip_normals()
  ob.data.update();ob.location.y=-ob.location.y
# Re-key the three noncrossing shots in the corrected coordinate convention.
def key_camera(name,frames,locs,targets,lenses):
 c=bpy.data.objects[name];c.animation_data_clear();c.data.animation_data_clear()
 for frame,loc,target,lens in zip(frames,locs,targets,lenses):
  loc=(loc[0],-loc[1],loc[2]);target=(target[0],-target[1],target[2]);c.location=loc;c.rotation_euler=(Vector(target)-c.location).to_track_quat('-Z','Y').to_euler();c.data.lens=lens
  c.keyframe_insert(data_path='location',frame=frame);c.keyframe_insert(data_path='rotation_euler',frame=frame);c.data.keyframe_insert(data_path='lens',frame=frame)
 return c
key_camera('A nivel humano',(97,192),[(-15,-4.6,1.67),(-10.55,-4.6,1.67)],[(-3,-9.5,1.38),(-3,-10,1.38)],[25,25])
key_camera('Pasillo central',(193,288),[(-7.22,-4.98,1.75),(-7.22,-8.15,1.75)],[(-7.22,-13,1.0),(-7.22,-13.25,1.05)],[30,30])
# New drone framing: plots left, tunnels right, matching reference viewpoint; no invented buildings in shot.
cam=bpy.data.objects['Aérea'];cam.animation_data_clear();cam.data.animation_data_clear()
def aim(frame,loc,target,lens):
 cam.location=loc;cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=lens
 cam.keyframe_insert(data_path='location',frame=frame);cam.keyframe_insert(data_path='rotation_euler',frame=frame);cam.data.keyframe_insert(data_path='lens',frame=frame)
aim(1,(-12,-8,47),(-10.7,14,0),35)
aim(96,(-8,-4,43),(-10.7,14,0),35)
s.frame_set(1);s.camera=cam
# Slightly warmer photograph-like tonal balance; preserve the light direction and all geometry.
sun=bpy.data.objects['Sol auxiliar'].data;sun.energy=1.65;sun.color=(1,.90,.74);sun.angle=math.radians(2)
s.view_settings.exposure=-.40;s.view_settings.look='AgX - Medium High Contrast'
s.render.resolution_x=1280;s.render.resolution_y=1060;s.render.resolution_percentage=100;s.cycles.samples=24;s.cycles.use_denoising=True;s.cycles.adaptive_threshold=.055;s.render.image_settings.file_format='PNG'
s['contexto']='Vegetación externa ilustrativa inspirada en referencia aérea; ninguna medida o estado nuevo.'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'DalbuBacter-Aerea-mejorada.blend'))
s.render.filepath=str(out/'Aerea-fotografica-preview.png');bpy.ops.render.render(write_still=True)
