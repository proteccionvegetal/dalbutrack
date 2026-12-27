"""Render independent still views; animation markers must not override scene.camera."""
import bpy
from mathutils import Vector
from pathlib import Path
R=Path(__file__).resolve().parent;out=R/'gps-4k';out.mkdir(exist_ok=True)
s=bpy.context.scene
# Save animated cameras and existing markers in the .blend; only remove markers in this temporary render session.
s.timeline_markers.clear()
s.frame_set(1)
s.render.use_persistent_data=True
s.cycles.samples=16
s.cycles.adaptive_threshold=.085
s.cycles.use_denoising=True
s.render.resolution_percentage=100
views=[
('01-Satelital-CEV','01 Satélite - CEV y predio',(-4.5,-9.5,115),(-4.5,-9.5,0),36,3840,3840,100),
('02-Aerea-oblicua','02 Aérea oblicua',(-37,-54,48),(-6,1,0),34,3840,2160,None),
('03-Desde-CEV','03 Desde CEV hacia invernaderos',(-5.2,-12.0,1.85),(-1,8,1.2),24,3840,2160,None),
('04-Lateral','04 Lateral',(-12.1,4.4,1.82),(1,10.2,1.4),26,3840,2160,None),
('05-Interior','05 Interior central',(-8.85,5.8,1.75),(-8.85,13.1,1.05),26,3840,2160,None),
('06-Parcelas','06 Aérea de parcelas',(-32,42,29),(-6,9,0),32,3840,3200,None),
]
for name,cam,loc,focus,lens,w,h,ortho in views:
 c=bpy.data.objects[cam];c.location=loc;c.rotation_euler=(Vector(focus)-c.location).to_track_quat('-Z','Y').to_euler();c.data.lens=lens;c.data.type='ORTHO' if ortho else 'PERSP'
 if ortho:c.data.ortho_scale=ortho
 s.camera=c
 bpy.context.view_layer.update()
 assert s.camera==c
 print('SHOT_CAMERA',name,c.name,tuple(c.location),flush=True)
 s.render.resolution_x=w;s.render.resolution_y=h;s.render.filepath=str(out/(name+'.png'))
 bpy.ops.render.render(write_still=True);print('SHOT_DONE',name,flush=True)
