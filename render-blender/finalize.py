"""Resumable render output; skip every already complete still/frame."""
import bpy
from pathlib import Path
p=Path(__file__).resolve().parent/'aerea-final';s=bpy.context.scene
s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.use_denoising=True;s.cycles.use_adaptive_sampling=True;s.cycles.samples=27;s.cycles.adaptive_threshold=.06;s.render.resolution_percentage=100;s.render.image_settings.file_format='PNG';s.render.use_persistent_data=True
for name,frame,w,h in [('Aerea-fotografica-4K',1,3840,3180),('Interior-final-4K',193,3840,2160)]:
 f=p/(name+'.png')
 if f.exists() and f.stat().st_size>500_000:
  print('SKIP',f.name,flush=True);continue
 s.frame_set(frame);s.render.resolution_x=w;s.render.resolution_y=h;s.render.filepath=str(f);bpy.ops.render.render(write_still=True)
 print('FINAL_STILL',name,flush=True)
# Camera cuts first/second/third = 96 frames each in source. 48 actual frames per shot, preview 12 fps.
s.render.resolution_x=640;s.render.resolution_y=360;s.cycles.samples=8;s.cycles.adaptive_threshold=.14;s.cycles.max_bounces=4;s.cycles.transparent_max_bounces=6
s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=93
for shot,base in enumerate((1,97,193),1):
 sd=p/'anim'/str(shot);sd.mkdir(exist_ok=True,parents=True)
 for k in range(48):
  f=sd/f'{k:03d}.jpg'
  if f.exists() and f.stat().st_size>8000:continue
  s.frame_set(base+k*2);s.render.filepath=str(f);bpy.ops.render.render(write_still=True)
  print(f'VIDEO_PROGRESO {shot} {k+1}/48',flush=True)
