"""Render 4K stills plus a silent, light-weight 12 s camera preview."""
import bpy, sys
from pathlib import Path
p=Path(__file__).resolve().parent/'refinado'
s=bpy.context.scene
s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.use_denoising=True;s.cycles.use_adaptive_sampling=True
s.cycles.samples=32;s.cycles.adaptive_threshold=.055;s.render.resolution_x=3840;s.render.resolution_y=2160;s.render.resolution_percentage=100;s.render.image_settings.file_format='PNG';s.render.use_persistent_data=True
for n,f in [('Aerea-refinada',1),('Exterior-refinado',97),('Interior-refinado',193)]:
 s.frame_set(f);s.render.filepath=str(p/(n+'-4K.png'));bpy.ops.render.render(write_still=True)
# Native camera animation, 12 fps preview of the 24 fps source project; later encode 24 fps playback.
s.render.resolution_x=640;s.render.resolution_y=360;s.cycles.samples=8;s.cycles.adaptive_threshold=.11
s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=92
for shot,base in enumerate((1,97,193),1):
 sd=p/'anim'/str(shot);sd.mkdir(exist_ok=True,parents=True)
 for k in range(48):
  s.frame_set(base+k*2);s.render.filepath=str(sd/f'{k:03d}.jpg')
  bpy.ops.render.render(write_still=True)
  print(f'VIDEO_PROGRESO {shot} {k+1}/48',flush=True)
