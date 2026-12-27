"""Render native 4K views and discrete orbit images using the widened scene.
The orbital transition uses images, never fabricated experimental measurements."""
import bpy,math,sys
from mathutils import Vector
from pathlib import Path
R=Path(__file__).resolve().parent;out=R/'orbital'/'renders-clear';out.mkdir(exist_ok=True)
s=bpy.context.scene;s.timeline_markers.clear();s.frame_set(1)
s.render.use_persistent_data=True;s.cycles.use_denoising=True;s.cycles.adaptive_threshold=.10;s.render.resolution_percentage=100
preview='--preview' in sys.argv
# Key anchors: approximate rendered extent derived from the distant reference, not a survey.
views=[('07-Predio-ampliado',(-18,-21,250),(-18,-21,0),36,3840,3840,218,12)]
for i,x in enumerate([-8.85,-2.95,2.95,8.85],1):
    views.append((f'B{i}-Detalle',(x-3.8,.4,5.3),(x,9.5,1.10),30,3840,2160,None,12))
# 12 frames around the experimental precinct; fixed camera target keeps drag direction coherent.
for j in range(12):
    a=math.radians(j*30-130)
    views.append((f'Orbita-{j:02d}',(-7+53*math.cos(a),0+53*math.sin(a),40),(-7,0,0),33,3840,2160,None,8))
# Refresh all existing camera angles to use revised vegetation/ground, 4K.
views.extend([
('01-Satelital-CEV',(-4.5,-9.5,115),(-4.5,-9.5,0),36,3840,3840,100,12),
('02-Aerea-oblicua',(-37,-54,48),(-6,1,0),34,3840,2160,None,10),
('03-Desde-CEV',(-5.2,-12,1.85),(-1,8,1.2),24,3840,2160,None,10),
('04-Lateral',(-12.1,4.4,1.82),(1,10.2,1.4),26,3840,2160,None,10),
('05-Interior',(-8.85,5.8,1.75),(-8.85,13.1,1.05),26,3840,2160,None,10),
('06-Parcelas',(-32,42,29),(-6,9,0),32,3840,3200,None,10)])
if not preview and '--orbit-only' not in sys.argv and '--web-core' not in sys.argv:views=views[:5]+views[-6:]+views[5:-6]
if preview:views=[views[2]]
if '--web-core' in sys.argv:views=views[:5]+views[-6:]
if '--orbit-only' in sys.argv:views=[v for v in views if v[0].startswith('Orbita-')]
d=bpy.data.cameras.new('Orbital render camera');cam=bpy.data.objects.new('Orbital render camera',d);s.collection.objects.link(cam);d.clip_end=700
for name,loc,focus,lens,w,h,ortho,samples in views:
    path=out/((name+'-preview' if preview else name)+'.png')
    if path.exists():continue
    cam.location=loc;cam.rotation_euler=(Vector(focus)-cam.location).to_track_quat('-Z','Y').to_euler();d.lens=lens;d.type='ORTHO' if ortho else 'PERSP'
    if ortho:d.ortho_scale=ortho
    s.camera=cam;s.cycles.samples=8 if preview else samples
    # 4K native, preview 32% for light and framing QA.
    s.render.resolution_x=w;s.render.resolution_y=h;s.render.resolution_percentage=32 if preview else 100
    s.render.filepath=str(path);bpy.context.view_layer.update()
    print('SHOT_CAMERA',name,flush=True);bpy.ops.render.render(write_still=True);print('SHOT_DONE',name,flush=True)
