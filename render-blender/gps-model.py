"""Render illustrative DalbuBacter geometry; no observations or record mutations."""
import bpy, csv, json, math, random, sys, os, _cycles
from pathlib import Path
from mathutils import Vector
from math import pi, sin, cos
ROOT=Path(__file__).resolve().parent
OUT=ROOT/'gps-base';OUT.mkdir(exist_ok=True)
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
quality='final' if '--final' in args else 'preview'
G=json.loads((ROOT/'gps-geometry.json').read_text())
assert len(G['blocks'])==4 and len(G['OTHER_TUNNELS'])==8 and len(G['CONTEXT_PLOTS'])==12
assert G['ROWS']*G['PLANTS']*len(G['blocks'])==784
W,L,H,S=[G[k] for k in ('WIDTH','LENGTH','ROOF_HEIGHT','SHOULDER_HEIGHT')]
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
random.seed(76009)
sc=bpy.context.scene
static=bpy.data.collections.new('01 Predio - geometría del visor');sc.collection.children.link(static)
vegetation=bpy.data.collections.new('02 Vegetación ilustrativa - no observaciones');sc.collection.children.link(vegetation)
sources=bpy.data.collections.new('03 Mallas botánicas compartidas');sc.collection.children.link(sources)
cameras=bpy.data.collections.new('04 Cámaras y luces');sc.collection.children.link(cameras)
# Mesh buffers: static geometry merged by material, reducing draw calls.
buffers={}
def mat(name,color,rough=.65,metal=0):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
 return m
def image_node(m,file,noncolor=False):
 p=ROOT/'assets'/file
 if not p.exists():raise FileNotFoundError(p)
 im=bpy.data.images.load(str(p),check_existing=True)
 if noncolor:im.colorspace_settings.name='Non-Color'
 node=m.node_tree.nodes.new('ShaderNodeTexImage');node.image=im;node.interpolation='Linear';return node
def pbr(name,asset,scale=1.0,bump=.05,metal=0):
 m=mat(name,(.5,.5,.5),.8,metal);n=m.node_tree.nodes;l=m.node_tree.links;p=n.get('Principled BSDF')
 uv=n.new('ShaderNodeTexCoord');mapping=n.new('ShaderNodeMapping');mapping.inputs['Scale'].default_value=(scale,scale,scale);l.new(uv.outputs['UV'],mapping.inputs['Vector'])
 def load(kind,nc=False):
  t=image_node(m,asset+'_'+kind+'.jpg',nc);l.new(mapping.outputs['Vector'],t.inputs['Vector']);return t
 l.new(load('diff').outputs['Color'],p.inputs['Base Color']);l.new(load('rough',True).outputs['Color'],p.inputs['Roughness'])
 nm=n.new('ShaderNodeNormalMap');l.new(load('nor_gl',True).outputs['Color'],nm.inputs['Color']);l.new(nm.outputs['Normal'],p.inputs['Normal'])
 # In Cycles, the displacement map contributes micro relief. Use bump (not geometric displacement) to keep the plan exact.
 bn=n.new('ShaderNodeBump');bn.inputs['Distance'].default_value=bump;bn.inputs['Strength'].default_value=.45;l.new(nm.outputs['Normal'],bn.inputs['Normal']);l.new(load('disp',True).outputs['Color'],bn.inputs['Height']);l.new(bn.outputs['Normal'],p.inputs['Normal'])
 return m
grass=pbr('Pasto - Poly Haven','leafy_grass',.55,.032)
nt=grass.node_tree;pp=nt.nodes.get('Principled BSDF');diff=pp.inputs['Base Color'].links[0].from_socket
grade=nt.nodes.new('ShaderNodeMixRGB');grade.blend_type='MULTIPLY';grade.inputs[0].default_value=1;grade.inputs[2].default_value=(.35,.49,.22,1);nt.links.new(diff,grade.inputs[1]);nt.links.new(grade.outputs[0],pp.inputs['Base Color'])
soil=pbr('Suelo - Poly Haven','dirt_aerial_03',.7,.045)
path=pbr('Camino - Poly Haven','grass_path_2',.6,.022)
nt=path.node_tree;pp=nt.nodes.get('Principled BSDF');diff=pp.inputs['Base Color'].links[0].from_socket;grade=nt.nodes.new('ShaderNodeMixRGB');grade.blend_type='MULTIPLY';grade.inputs[0].default_value=1;grade.inputs[2].default_value=(.44,.47,.31,1);nt.links.new(diff,grade.inputs[1]);nt.links.new(grade.outputs[0],pp.inputs['Base Color'])
roof=pbr('Chapa - Poly Haven','corrugated_iron',.6,.025,.75)
wall=pbr('Mampostería - Poly Haven','concrete_wall_003',.7,.014)
cev_roof=mat('Cubierta plana CEV (color observado)',(.61,.48,.29),.89)
cev_wall=mat('Fachada CEV (volumen aproximado)',(.62,.54,.40),.83)
annex_roof=mat('Techo anexo menor',(.46,.24,.13),.78)
metal=mat('Acero galvanizado',( .32,.35,.34),.37,.78)
foot=mat('Bases de hormigón',(.26,.24,.21),.88)
film=mat('Polietileno traslúcido',(.94,.90,.80),.34)
nodes=film.node_tree.nodes;links=film.node_tree.links;pbs=nodes.get('Principled BSDF');pbs.inputs['Transmission Weight'].default_value=.18;pbs.inputs['IOR'].default_value=1.46;pbs.inputs['Coat Weight'].default_value=.1
noise=nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=35;noise.inputs['Detail'].default_value=3
ramp=nodes.new('ShaderNodeMapRange');ramp.inputs['To Min'].default_value=.12;ramp.inputs['To Max'].default_value=.42;links.new(noise.outputs['Fac'],ramp.inputs['Value']);links.new(ramp.outputs['Result'],pbs.inputs['Roughness'])
bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.12;bump.inputs['Distance'].default_value=.002;links.new(noise.outputs['Fac'],bump.inputs['Height']);links.new(bump.outputs['Normal'],pbs.inputs['Normal'])
# Film is a thin sheet with transparent component to avoid treating a single surface as an infinite water volume.
transparent=nodes.new('ShaderNodeBsdfTransparent');mix=nodes.new('ShaderNodeMixShader');mix.inputs[0].default_value=.27;links.new(pbs.outputs[0],mix.inputs[1]);links.new(transparent.outputs[0],mix.inputs[2])
translucent=nodes.new('ShaderNodeBsdfTranslucent');translucent.inputs['Color'].default_value=(.91,.87,.76,1)
diffuseFilm=nodes.new('ShaderNodeMixShader');diffuseFilm.inputs[0].default_value=.28;links.new(mix.outputs[0],diffuseFilm.inputs[1]);links.new(translucent.outputs[0],diffuseFilm.inputs[2]);links.new(diffuseFilm.outputs[0],nodes.get('Material Output').inputs['Surface'])
screen=mat('Malla lateral de protección',(.16,.18,.10),.85);sn=screen.node_tree.nodes;sl=screen.node_tree.links;sp=sn.get('Principled BSDF');transparentScreen=sn.new('ShaderNodeBsdfTransparent');sm=sn.new('ShaderNodeMixShader');sm.inputs[0].default_value=.81;sl.new(sp.outputs[0],sm.inputs[1]);sl.new(transparentScreen.outputs[0],sm.inputs[2]);sl.new(sm.outputs[0],sn.get('Material Output').inputs['Surface'])
# fine visible longitudinal weave; remains a descriptive render, not measured mesh density.
tex=sn.new('ShaderNodeTexCoord');wv=sn.new('ShaderNodeTexWave');wv.wave_type='BANDS';wv.bands_direction='X';wv.inputs['Scale'].default_value=125;sl.new(tex.outputs['UV'],wv.inputs['Vector']);r=sn.new('ShaderNodeMapRange');r.inputs['To Min'].default_value=.72;r.inputs['To Max'].default_value=.92;sl.new(wv.outputs['Fac'],r.inputs['Value']);sl.new(r.outputs['Result'],sm.inputs[0])
leaf=mat('Maíz - lámina y nervadura',(.10,.24,.032),.4)
n=leaf.node_tree.nodes;l=leaf.node_tree.links;p=n.get('Principled BSDF');p.inputs['Subsurface Weight'].default_value=.12;p.inputs['Roughness'].default_value=.51
uv=n.new('ShaderNodeTexCoord');sep=n.new('ShaderNodeSeparateXYZ');l.new(uv.outputs['UV'],sep.inputs[0]);wave=n.new('ShaderNodeTexWave');wave.wave_type='BANDS';wave.bands_direction='X';wave.inputs['Scale'].default_value=20;wave.inputs['Distortion'].default_value=.4;l.new(uv.outputs['UV'],wave.inputs['Vector'])
cr=n.new('ShaderNodeValToRGB');cr.color_ramp.elements[0].position=.10;cr.color_ramp.elements[0].color=(.035,.105,.012,1);cr.color_ramp.elements[1].position=.95;cr.color_ramp.elements[1].color=(.17,.34,.045,1);l.new(wave.outputs['Color'],cr.inputs[0]);l.new(cr.outputs['Color'],p.inputs['Base Color']);bb=n.new('ShaderNodeBump');bb.inputs['Distance'].default_value=.0015;bb.inputs['Strength'].default_value=.16;l.new(wave.outputs['Color'],bb.inputs['Height']);l.new(bb.outputs['Normal'],p.inputs['Normal'])
stem=mat('Maíz - tallo y nervio',(.21,.36,.067),.55)
grassblade=mat('Pasto - briznas',(.12,.22,.047),.86)

def add(m,verts,faces):
 a,b=buffers.setdefault(m,([],[]));start=len(a);a.extend(verts);b.extend(tuple(start+i for i in f) for f in faces)
def plane(m,x0,x1,y0,y1,z):
 add(m,[(x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z)],[(0,1,2,3)])
def box(m,x,y,z,w,d,h):
 a=w/2;b=d/2;c=h/2
 v=[(x+i*a,y+j*b,z+k*c) for i,j,k in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
 add(m,v,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
def rod_vertices(points,r,segments=7):
 vs=[];fs=[]
 for i,pt in enumerate(points):
  a=Vector(pt);axis=(Vector(points[min(i+1,len(points)-1)])-Vector(points[max(i-1,0)])).normalized();u=axis.cross(Vector((0,1,0)))
  if u.length<.01:u=axis.cross(Vector((1,0,0)))
  u.normalize();v=axis.cross(u)
  for j in range(segments):
   t=2*pi*j/segments;vs.append(tuple(a+r*(u*cos(t)+v*sin(t))))
  if i:
   for j in range(segments):
    k=(j+1)%segments;fs.append(((i-1)*segments+j,(i-1)*segments+k,i*segments+k,i*segments+j))
 return vs,fs
def rod(m,pts,r=.022):
 v,f=rod_vertices(pts,r);add(m,v,f)
def surf(m,name,verts,faces,coll=static,uv=None):
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update();ob=bpy.data.objects.new(name,mesh);coll.objects.link(ob);mesh.materials.append(m)
 layer=mesh.uv_layers.new(name='UVMap')
 for poly in mesh.polygons:
  axis=max(range(3),key=lambda j:abs(poly.normal[j]));axes=[j for j in range(3) if j!=axis]
  for li in poly.loop_indices:
   v=mesh.loops[li].vertex_index;co=mesh.vertices[v].co
   layer.data[li].uv=uv[v] if uv else (co[axes[0]],co[axes[1]])
 return ob
site=G['SITE']
# Blender coordinates (x,y,z) = existing viewer (x,z,y). All plan dimensions inherited.
plane(grass,site['left'],site['right'],site['rear'],site['front'],-.06)
for k,(x0,x1,y0,y1) in enumerate(G['SITE_PATHS']):plane(path,x0,x1,y0,y1,-.042+k*.0008)
for b in G['BUILDINGS']:
 x,y,w,d,h=b['x'],b['z'],b['w'],b['d'],b['h'];rise=h*.18;e=h-rise
 # Flat, pale main CEV roof visible in the supplied satellite image. Height is illustrative.
 if b['name'].startswith('CEV'):
  box(cev_wall,x,y,h/2,w,d,h)
  box(cev_roof,x,y,h+.06,w+.12,d+.12,.12)
  # Roof stain/raised perimeter are visual details, not measured architectural elements.
  for side in [-1,1]:
   box(cev_wall,x+side*w/2,y,h+.18,.11,d,.25);box(cev_wall,x,y+side*d/2,h+.18,w,.11,.25)
  continue
 if b['name'].startswith('Anexo'):
  box(wall,x,y,h/2,w,d,h);box(annex_roof,x,y,h+.05,w+.15,d+.15,.12);continue
 box(wall,x,y,e/2,w,d,e)
 for t in [-1,1]:
  add(wall,[(x-w/2,y+t*d/2,e),(x,y+t*d/2,h),(x+w/2,y+t*d/2,e)],[(0,1,2)] if t<0 else [(2,1,0)])
  add(roof,[(x+t*w/2,y-d/2,e),(x,y-d/2,h),(x,y+d/2,h),(x+t*w/2,y+d/2,e)],[(0,1,2,3)] if t<0 else [(3,2,1,0)])
 rod(metal,[(x,y-d/2,h+.025),(x,y+d/2,h+.025)],.035)
# Large contextual fields at left in wide satellite view, no experimental status assigned.
plane(soil,-58,-38,-22,9,-.05)
plane(grass,-55,-39,-13,4,-.04)
arch=[(-W/2*cos(i*pi/40),S+(H-S)*sin(i*pi/40)) for i in range(41)]
def tunnel(x,y,covered):
 plane(soil,x-W/2,x+W/2,y-L/2,y+L/2,-.02)
 for i in range(9):
  yy=y-L/2+i;rod(metal,[(x-W/2,yy,0)]+[(x+a,yy,b) for a,b in arch]+[(x+W/2,yy,0)])
  for side in [-1,1]:box(foot,x+side*(W/2-.05),yy,.034,.12,.12,.068)
 for k in [0,10,20,30,40]:rod(metal,[(x+arch[k][0],y-L/2,arch[k][1]),(x+arch[k][0],y+L/2,arch[k][1])],.018)
 for t in [-1,1]:
  rod(metal,[(x+t*W/2,y-L/2,.65),(x+t*W/2,y+L/2,.65)],.016)
  for end in [-1,1]:
   yy=y+end*L/2;rod(metal,[(x+t*.46,yy,0),(x+t*.46,yy,2.4)],.022)
   rod(metal,[(x+t*W/2,yy,.14),(x+t*.46,yy,1.8)],.014)
 if covered:
  # Gentle deformation along the existing envelope; no change to structure dimensions.
  verts=[];faces=[]
  for j in range(81):
   yy=y-L/2+j/10
   for i,(a,b) in enumerate(arch):
    stretch=.012*sin(pi*(j%10)/10)*sin(i*pi/40)**2
    verts.append((x+a,yy,b-stretch))
   if j:
    for i in range(40):
     n=j*41+i;faces.append((n-41,n-40,n+1,n))
  add(film,verts,faces)
  for t in [-1,1]:
   add(screen,[(x+t*W/2,y-L/2,.02),(x+t*W/2,y+L/2,.02),(x+t*W/2,y+L/2,S),(x+t*W/2,y-L/2,S)],[(0,1,2,3)])
   # End film divided around a narrow access opening, allowing camera to see individual vegetation.
   for side in [-1,1]:
    a=[(u,v) for u,v in arch if u*side>=.46];vs=[(x+a[0][0],y+t*L/2,S)]+[(x+u,y+t*L/2,v) for u,v in a]+[(x+a[-1][0],y+t*L/2,S)]
    add(film,vs,[tuple(range(len(vs)))])
    u0,u1=sorted((side*.46,side*W/2));add(screen,[(x+u0,y+t*L/2,.02),(x+u1,y+t*L/2,.02),(x+u1,y+t*L/2,S),(x+u0,y+t*L/2,S)],[(0,1,2,3)])
 for r in range(G['ROWS']):
  if covered:
   xx=x-W/2+G['ROW_MARGIN']+r*G['ROW_GAP'];plane(soil,xx-.11,xx+.11,y-L/2+.20,y+L/2-.20,-.008)
for b in G['OTHER_TUNNELS']:tunnel(b['x'],b['z'],False)
for b in G['blocks']:tunnel(b['x'],b['z'],True)
for p in G['CONTEXT_PLOTS']:
 x,y,w,d=p['x'],p['z'],p['w'],p['l'];plane(soil,x,x+w,y,y+d,-.025)
 for r in range(9):
  xx=x+(r+.5)*w/9;plane(soil,xx-.10,xx+.10,y+.1,y+d-.10,-.009)
for m,(v,f) in buffers.items():
 ob=surf(m,m.name,v,f);ob['geometria']='Modelo existente; no relevamiento nuevo'
 if m in (metal,film):
  for face in ob.data.polygons:face.use_smooth=True
background=surf(grass,'Continuidad visual del terreno (no exportada)',[(-250,-250,-.09),(250,-250,-.09),(250,250,-.09),(-250,250,-.09)],[(0,1,2,3)],vegetation)
# Shared maize leaf mesh: natural curvature, curl, ripple and a raised midrib.
def plant_proto(name,N=7):
 verts=[];faces=[];uv=[];veinverts=[];veinfaces=[]
 for i in range(N):
  base=.12+.63*i/(N-1);a=i*pi+(.25*sin(i*1.3));reach=.32+.50*sin(pi*(i+.7)/(N+1));peak=.23;tip=max(.08,base+.15-.27*(1-i/N))
  width=.041+.048*sin(pi*(i+1)/(N+1))
  start=len(verts);steps=20;cols=11;mid=[]
  for j in range(steps+1):
   t=j/steps;length=reach*(.15*t+.85*t*t);z=base+(tip-base)*t+peak*sin(pi*t);ang=a+.25*t*t*sin(i)
   half=width*(.20+.8*sin(pi*t)**.7)*(1-t**6)
   mid.append((length*cos(ang),length*sin(ang),z+.001))
   for k in range(cols):
    u=2*k/(cols-1)-1;dr=half*u;zz=z+half*(.16*abs(u)+.12*sin(t*19+i+u)*abs(u)**2)+.018*t*u*sin(17*t+i)
    verts.append((length*cos(ang)-dr*sin(ang),length*sin(ang)+dr*cos(ang),zz));uv.append(((u+1)/2,t))
    if j and k:
     q=start+j*cols+k;faces.append((q-cols-1,q-cols,q,q-1))
  vv,ff=rod_vertices(mid,.0025,4);s=len(veinverts);veinverts.extend(vv);veinfaces.extend(tuple(s+k for k in f) for f in ff)
 vv,ff=rod_vertices([(0,0,0),(0,0,.82),(0,0,.98)],.012,8);s=len(veinverts);veinverts.extend(vv);veinfaces.extend(tuple(s+k for k in f) for f in ff)
 leafob=surf(leaf,name,verts,faces,sources,uv);veinob=surf(stem,name+' nervios',veinverts,veinfaces,sources)
 # Join objects so GN keeps both submaterials. Move source outside the scene, reset the input transform in Object Info.
 bpy.ops.object.select_all(action='DESELECT');leafob.select_set(True);veinob.select_set(True);bpy.context.view_layer.objects.active=leafob;bpy.ops.object.join();leafob.location=(0,0,-50)
 for poly in leafob.data.polygons:poly.use_smooth=True
 return leafob
proto=plant_proto('Maíz botánico ilustrativo')
def scatter(name,points,proto,lo,hi,xy):
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(points,[],[]);mesh.update();ob=bpy.data.objects.new(name,mesh);vegetation.objects.link(ob)
 ng=bpy.data.node_groups.new(name+' GN','GeometryNodeTree');ng.interface.new_socket(name='Geometry',in_out='INPUT',socket_type='NodeSocketGeometry');ng.interface.new_socket(name='Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
 n=ng.nodes;l=ng.links;inp=n.new('NodeGroupInput');out=n.new('NodeGroupOutput');inst=n.new('GeometryNodeInstanceOnPoints');info=n.new('GeometryNodeObjectInfo');info.inputs['Object'].default_value=proto;info.inputs['As Instance'].default_value=True
 l.new(inp.outputs['Geometry'],inst.inputs['Points']);l.new(info.outputs['Geometry'],inst.inputs['Instance'])
 rng=n.new('FunctionNodeRandomValue');rng.data_type='FLOAT_VECTOR';rng.inputs[0].default_value=(xy*.82,xy*.82,lo);rng.inputs[1].default_value=(xy*1.12,xy*1.12,hi);l.new(rng.outputs[0],inst.inputs['Scale'])
 rot=n.new('FunctionNodeRandomValue');rot.data_type='FLOAT_VECTOR';rot.inputs[0].default_value=(0,0,0);rot.inputs[1].default_value=(0,0,2*pi);rot.inputs['Seed'].default_value=17;l.new(rot.outputs[0],inst.inputs['Rotation']);l.new(inst.outputs['Instances'],out.inputs['Geometry']);mod=ob.modifiers.new('Instancias botánicas','NODES');mod.node_group=ng
 return ob
def pointset(p,rows=9,plants=28):
 return [(p['x']+(r+.5)*p['w']/rows+random.uniform(-.04,.04),p['z']+.16+(k+.5)*(p['l']-.32)/plants+random.uniform(-.018,.018),0) for r in range(rows) for k in range(plants)]
dense=[];sparse=[]
for p in G['CONTEXT_PLOTS']:(dense if p['row']<=2 else sparse).extend(pointset(p))
scatter('Parcelas delanteras - ilustración',dense,proto,1.02,1.32,.47)
scatter('Parcelas traseras - ilustración',sparse,proto,.55,.82,.32)
# Demonstration only. Exact plant positions, no implied recorded stage/height/state.
positions=[]
for b in G['blocks']:
 for r in range(G['ROWS']):
  for k in range(G['PLANTS']):
   x=b['x']-W/2+G['ROW_MARGIN']+r*G['ROW_GAP'];y=b['z']-L/2+G['PLANT_MARGIN']+k*G['POSITION_GAP']
   positions.append((b['block'],r+1,k+1,x,y,0))
assert len(set((b,r,p) for b,r,p,*_ in positions))==784
with (OUT/'posiciones-ilustrativas.csv').open('w',newline='') as f:
 w=csv.writer(f);w.writerow(['bloque','hilera','planta','x_modelo','z_modelo','altura_suelo']);w.writerows(positions)
demo=scatter('784 posiciones - MAIZ ILUSTRATIVO NO DATOS',[(x,y,z) for _,_,_,x,y,z in positions],proto,1.05,1.27,.36);demo['tipo']='Visualización ilustrativa; sin datos ni estadios reales'
# Sparse grass instances at edges, avoiding all defined paths and plot footprints.
v=[];f=[]
for i in range(21):
 a=i*2.399963; r=.04*random.random(); h=random.uniform(.025,.105); 
 for j in range(5):
  t=j/4;reach=r+.035*t*t; mid=(reach*cos(a),reach*sin(a),h*t*(1-.20*t)); width=.0028*(1-.88*t);start=len(v)
  v += [(mid[0]-width*sin(a),mid[1]+width*cos(a),mid[2]),(mid[0]+width*sin(a),mid[1]-width*cos(a),mid[2])]
  if j:f.append((start-2,start-1,start+1,start))
gproto=surf(grassblade,'Briznas',v,f,sources);gproto.location=(0,0,-50)
def occupied(x,y):
 for x0,x1,y0,y1 in G['SITE_PATHS']:
  if x0-.10<=x<=x1+.10 and y0-.10<=y<=y1+.10:return True
 for p in G['CONTEXT_PLOTS']:
  if p['x']<=x<=p['x']+p['w'] and p['z']<=y<=p['z']+p['l']:return True
 for p in G['blocks']+G['OTHER_TUNNELS']:
  if abs(x-p['x'])<=W/2 and abs(y-p['z'])<=L/2:return True
 for p in G['BUILDINGS']:
  if abs(x-p['x'])<=p['w']/2 and abs(y-p['z'])<=p['d']/2:return True
 return False
pts=[]
for _ in range(175000):
 x=random.uniform(site['left'],site['right']);y=random.uniform(site['rear'],site['front'])
 if not occupied(x,y):pts.append((x,y,-.045))
scatter('Pasto contextual',pts,gproto,.70,1.35,1.0)
# Natural HDRI, supplemental broad sunlight; no claim about recorded weather/date.
world=bpy.data.worlds.new('Exterior HDRI - Kloppenheim 05');sc.world=world;world.use_nodes=True;n=world.node_tree.nodes;l=world.node_tree.links
env=n.new('ShaderNodeTexEnvironment');env.image=bpy.data.images.load(str(ROOT/'assets/sky.hdr'),check_existing=True);l.new(env.outputs['Color'],n.get('Background').inputs['Color']);n.get('Background').inputs['Strength'].default_value=.65
sun=bpy.data.lights.new('Sol auxiliar','SUN');sun.energy=1.1;sun.color=(1.0,.86,.68);sun.angle=math.radians(3);ob=bpy.data.objects.new('Sol auxiliar',sun);cameras.objects.link(ob);ob.rotation_euler=(math.radians(30),math.radians(-24),math.radians(-15))
def camera(name,loc,target,lens):
 d=bpy.data.cameras.new(name);o=bpy.data.objects.new(name,d);cameras.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler();d.lens=lens;d.clip_end=300;return o
aerial=camera('Aérea',(27,53,65),(-6,7,0),35)
human=camera('A nivel humano',(-15.0,-4.6,1.67),(-3,-9.5,1.38),25)
inside=camera('Pasillo central',(-7.22,-4.98,1.75),(-7.22,-13.0,1.0),30)
sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.use_adaptive_sampling=True;sc.cycles.adaptive_threshold=.075 if quality=='preview' else .055;sc.cycles.samples=24 if quality=='preview' else 32;sc.cycles.use_denoising=bool(_cycles.with_openimagedenoise);sc.cycles.max_bounces=6;sc.cycles.transmission_bounces=5;sc.cycles.transparent_max_bounces=8
sc.view_settings.view_transform='AgX';sc.view_settings.exposure=-.35;sc.view_settings.look='AgX - Medium High Contrast';sc.render.resolution_x=1280 if quality=='preview' else 3840;sc.render.resolution_y=720 if quality=='preview' else 2160;sc.render.resolution_percentage=100;sc.render.image_settings.file_format='PNG';sc.render.film_transparent=False
# Three deliberate camera shots, cuts between positions, no trajectories through roofs.
sc.render.fps=24;sc.frame_start=1;sc.frame_end=288
def animated(cam,label,frames,locations,targets,lenses):
 for frame,loc,target,lens in zip(frames,locations,targets,lenses):
  cam.location=loc;cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=lens
  cam.keyframe_insert(data_path='location',frame=frame);cam.keyframe_insert(data_path='rotation_euler',frame=frame);cam.data.keyframe_insert(data_path='lens',frame=frame)
 mark=sc.timeline_markers.new(label,frame=frames[0]);mark.camera=cam
animated(aerial,'Aérea',(1,96),[(38,47,63),(26,39,49)],[(-10,-1,0),(-8,-7,0)],[35,35])
animated(human,'Exterior',(97,192),[(-15,-4.6,1.67),(-10.55,-4.6,1.67)],[(-3,-9.5,1.38),(-3,-10,1.38)],[25,25])
animated(inside,'Interior',(193,288),[(-7.22,-4.98,1.75),(-7.22,-8.15,1.75)],[(-7.22,-13,1.0),(-7.22,-13.25,1.05)],[30,30])
sc.frame_set(1)
sc.camera=aerial;sc['datos']='Visualización ilustrativa; observaciones reales permanecen en DalbuBacter';sc['origen']='croquis-3d.js y capturas Maps aportadas por Leandro; centros y huellas aproximados; interiores 4.2 m x 8 m sin cambio'
bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'DalbuBacter-ilustrativo.blend'))
if '--export' in args:
 bpy.ops.object.select_all(action='DESELECT')
 for obj in static.objects:obj.select_set(True)
 bpy.context.view_layer.objects.active=next(iter(static.objects))
 for m in (grass,soil,path,roof,wall):
  nt=m.node_tree;p=nt.nodes.get('Principled BSDF');nm=next(n for n in nt.nodes if n.type=='NORMAL_MAP');nt.links.new(nm.outputs['Normal'],p.inputs['Normal'])
 # Preserve exact scale, not Cycles-only shading. Export a web material with clear opacity.
 film.node_tree.links.new(pbs.outputs[0],nodes.get('Material Output').inputs['Surface']);pbs.inputs['Transmission Weight'].default_value=0;pbs.inputs['Alpha'].default_value=.58
 screen.node_tree.links.new(sp.outputs[0],sn.get('Material Output').inputs['Surface']);sp.inputs['Alpha'].default_value=.20
 bpy.ops.export_scene.gltf(filepath=str(OUT/'DalbuBacter-entorno.glb'),export_format='GLB',use_selection=True,export_apply=True,export_yup=True,export_image_format='JPEG',export_jpeg_quality=80,export_draco_mesh_compression_enable='--draco' in args)
if '--no-render' not in args:
 if '--export' in args:
  bpy.ops.wm.open_mainfile(filepath=str(OUT/'DalbuBacter-ilustrativo.blend'));sc=bpy.context.scene;aerial=bpy.data.objects['Aérea'];human=bpy.data.objects['A nivel humano'];inside=bpy.data.objects['Pasillo central']
 for key,cam in [('Aerea',aerial),('Humana',human),('Interior',inside)]:
  if '--only-aerial' in args and key!='Aerea':continue
  if '--only-human' in args and key!='Humana':continue
  if '--no-interior' in args and key=='Interior':continue
  sc.frame_set({'Aerea':1,'Humana':97,'Interior':193}[key]);sc.camera=cam;sc.render.filepath=str(OUT/(key+('-4K' if quality=='final' else '-preview')+'.png'));bpy.ops.render.render(write_still=True)
