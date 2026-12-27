"""Extension of context based on a wider supplied satellite screenshot.
Only approximate contextual silhouettes and illustrative canopy, no new trial measurements."""
import bpy, math, random, json
from mathutils import Vector
from pathlib import Path
R=Path(__file__).resolve().parent; out=R/'orbital';out.mkdir(exist_ok=True)
s=bpy.context.scene;s.timeline_markers.clear();s.frame_set(1)
random.seed(7612)
coll=bpy.data.collections.new('Contexto ampliado aproximado de referencia GPS');s.collection.children.link(coll)
# Approximate pixels per metre from matching the four front doors in the distant capture.
OX,OY=459,678;PPM=5.25
def world(px,py):
    dx,dy=(px-OX)/PPM,(py-OY)/PPM
    return dx*.995+dy*.10, -dx*.10+dy*.995
def mat(name,base,rough=1):
    m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*base,1);p.inputs['Roughness'].default_value=rough
    return m
def poly(name,points,material,z=-.035):
    # clockwise in x/depth becomes counterclockwise in Blender x/y.
    verts=[(x,-d,z) for x,d in points]
    if sum((a[0]*b[1]-b[0]*a[1]) for a,b in zip(verts,verts[1:]+verts[:1]))<0:verts.reverse()
    m=bpy.data.meshes.new(name);m.from_pydata(verts,[],[tuple(range(len(verts)))]);m.update()
    uv=m.uv_layers.new(name='world metres')
    for loop in m.loops:
        v=m.vertices[loop.vertex_index].co;uv.data[loop.index].uv=(v.x,-v.y)
    o=bpy.data.objects.new(name,m);coll.objects.link(o);m.materials.append(material);return o
def clip(points,axis,limit,lower):
    out=[]
    for a,b in zip(points,points[1:]+points[:1]):
        ina=a[axis]<=limit if lower else a[axis]>=limit
        inb=b[axis]<=limit if lower else b[axis]>=limit
        if ina:out.append(a)
        if ina!=inb:
            k=(limit-a[axis])/(b[axis]-a[axis]);out.append((a[0]+k*(b[0]-a[0]),a[1]+k*(b[1]-a[1])))
    return out
def clipped_field(name,pix,material,axis,limit,lower):
    p=clip([world(*xy) for xy in pix],axis,limit,lower)
    if len(p)>=3:poly(name,p,material,(-.016 if material==crop else -.025 if material==path else -.035)+len(coll.objects)*.00023)
# Palette from photographic materials, more green and locally heterogeneous than the earlier render.
grass=bpy.data.materials['Pasto - Poly Haven']
r=next(n for n in grass.node_tree.nodes if n.type=='VALTORGB')
for e,c in zip(r.color_ramp.elements,[(.13,.22,.09),(.20,.30,.12),(.32,.40,.20),(.47,.48,.27),(.63,.58,.37)]):e.color=(*c,1)
soil=bpy.data.materials['Suelo - Poly Haven'];path=bpy.data.materials['Camino - Poly Haven']
crop=grass.copy();crop.name='Campo circundante - textura verde ilustrativa'
for n in crop.node_tree.nodes:
    if n.type=='VALTORGB':
        for j,e in enumerate(n.color_ramp.elements):
            i=j/max(1,len(n.color_ramp.elements)-1);e.color=(.05+.12*i,.17+.19*i,.04+.07*i,1)
        break
clipped_field('Lote oeste - aproximación visual',[(0,350),(293,375),(282,699),(0,684)],soil,0,-38,True)
clipped_field('Cobertura vegetal oeste - ilustrativa',[(142,455),(282,465),(273,651),(131,649)],crop,0,-38,True)
clipped_field('Lote oeste sur - cobertura ilustrativa',[(0,718),(84,725),(68,950),(0,950)],crop,0,-38,True)
clipped_field('Lote norte - superficie agrícola aproximada',[(231,260),(524,273),(505,421),(255,395)],soil,1,-38,True)
clipped_field('Lote norte verde',[(245,0),(489,0),(510,240),(260,254)],crop,1,-38,True)
clipped_field('Lote sudoeste',[(55,947),(277,953),(272,1054),(56,1053)],soil,1,57,False)
clipped_field('Lote sudoeste sombreado',[(45,1130),(263,1110),(253,1300),(50,1330)],crop,1,57,False)
# Paths outside the documented site, traced broadly; the original paths inside remain untouched.
clipped_field('Acceso occidental',[(266,720),(285,723),(257,1300),(242,1300)],path,1,57,False)
clipped_field('Camino sector oriental',[(530,729),(719,743),(719,754),(530,742)],path,0,29,False)
# Building volumes only where recognisable in the wide capture. Orientation/dimensions approximated.
def cube(name,x,d,w,l,h,material,roof):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,-d,h/2));a=bpy.context.object;a.name=name;a.dimensions=(w,l,h);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);a.data.materials.append(material)
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,-d,h+.07));b=bpy.context.object;b.name=name+' cubierta';b.dimensions=(w+.2,l+.2,.14);b.data.materials.append(roof)
wall=bpy.data.materials['Mampostería - Poly Haven'];roof=bpy.data.materials['Chapa - Poly Haven']
for px,py,w,l,h in [(293,1210,4.8,21,2.7),(476,1262,5.4,10.3,2.8),(638,1186,20,7.1,3.0),(287,1325,8.2,12,2.5)]:
    x,d=world(px,py)
    if d>58 or x>30 or x<-40:cube('Edificio contextual de huella estimada',x,d,w,l,h,wall,roof)
# Use actual fine leaf meshes already present in the model as reusable, centered instances.
# Denser foliage layers remain irregular, with individual leaf silhouettes instead of geometric balls.
prototypes=[]
def centered_mesh(o,x,y):
    m=o.data.copy()
    for v in m.vertices:v.co.x-=x;v.co.y-=y
    return m
for i in range(12):
    crown=bpy.data.objects.get('Copa de borde ilustrativa '+str(i));trunk=bpy.data.objects.get('Tronco contextual '+str(i))
    if not crown or not trunk:continue
    roots=[v.co for v in trunk.data.vertices[:14]]
    x=sum(p.x for p in roots[:7])/7;y=sum(p.y for p in roots[:7])/7
    cm=centered_mesh(crown,x,y);tm=centered_mesh(trunk,x,y)
    H=max(v.co.z for v in cm.vertices);radius=max(crown.dimensions.x,crown.dimensions.y)/2
    prototypes.append((cm,tm,H,radius))
    # Rotate different layers about the tree origin; interior filling from the same leaf geometry.
    for k,(scale,angle,dz) in enumerate([(.99,1.76,-.1),(.90,3.85,-.45),(.84,5.31,-.65)]):
        o=bpy.data.objects.new('Follaje de copa densa',cm);coll.objects.link(o);o.location=(x,y,dz);o.rotation_euler.z=angle;o.scale=(scale,scale,1)
def add_tree(x,y,h,r):
    cm,tm,H,original_r=random.choice(prototypes);a=random.random()*6.28
    o=bpy.data.objects.new('Tronco contextual ampliado',tm);coll.objects.link(o);o.location=(x,y,0);o.scale=(r/original_r,r/original_r,h/H);o.rotation_euler.z=a
    for k in range(4):
        t=bpy.data.objects.new('Copa contextual ampliada',cm);coll.objects.link(t);t.location=(x+random.uniform(-.30,.30),y+random.uniform(-.30,.30),-.23*k if k<3 else h*.36)
        t.scale=(r/original_r*(1-.06*k),r/original_r*(1-.06*k),h/H) if k<3 else (r/original_r*.50,r/original_r*.50,h/H*.62);t.rotation_euler.z=a+k*2.1
grove_pixels=[(16,276),(58,310),(102,335),(41,335),(14,215),(85,165),(156,192),
 (557,365),(576,405),(566,462),(555,505),(603,400),(625,345),
 (330,916),(365,950),(395,974),(425,991),(468,1004),(501,991),(540,965),(577,961),
 (316,1000),(348,1041),(390,1080),(430,1100),(466,1069),(500,1104),(540,1084),(570,1038),
 (346,1135),(380,1160),(411,1185),(430,1221),(500,1180),(539,1205),(570,1163),(597,1120),
 (305,1260),(332,1295),(371,1311),(412,1300),(519,1277),(552,1308),(585,1256),(640,1266),
 (671,875),(682,920),(704,975),(664,1015),(699,1070),(716,1130)]
for px,py in [(random.uniform(330,570),random.uniform(935,1270)) for _ in range(24)]+[(random.uniform(10,165),random.uniform(130,335)) for _ in range(12)]+[(random.uniform(555,655),random.uniform(300,525)) for _ in range(9)]+grove_pixels:
    x,d=world(px,py)
    if -38<=x<=29 and -38<=d<=57:continue
    add_tree(x,-d,random.uniform(6.2,9.8),random.uniform(3.7,5.8))
# Green plant leaves are adjusted slightly toward the dark canopy in the supplied reference.
for m in list(bpy.data.materials):
    if m.name.startswith('Follaje ') and m.use_nodes:
        node=m.node_tree.nodes.get('Principled BSDF')
        if node:
            v=node.inputs['Base Color'].default_value;node.inputs['Base Color'].default_value=(v[0]*.8,v[1]*.83,v[2]*.85,1)
s.view_settings.look='AgX - Medium High Contrast';s.view_settings.exposure=-.22
s['contexto_ampliado']='Contexto exterior aproximado delimitado mediante captura GPS distante. No es plano topográfico ni observación.'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'DalbuBacter-Orbital.blend'))
print('SCENE_READY',flush=True)
