"""Montaje local. Validar las secuencias antes de abrir FFmpeg."""
import argparse, subprocess, shutil
from pathlib import Path
from PIL import Image
import imageio_ffmpeg as video

root = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('--width', type=int, default=2160)
parser.add_argument('--height', type=int, default=3840)
parser.add_argument('--fps', type=int, default=8)
parser.add_argument('--ground-fps',type=int,choices=[8,24])
args = parser.parse_args()
dest = root / f'DalbuBacter-Continuo-{args.width}x{args.height}-24fps.mp4'
tmp = dest.with_suffix('.partial.mp4')
cmd = [shutil.which('ffmpeg') or video.get_ffmpeg_exe(), '-loglevel','error','-stats','-y']
filters = []
for i,(part,duration) in enumerate([('earth',22),('ground',42)]):
    rate = args.ground_fps if part=='ground' and args.ground_fps else args.fps
    folder = root / f'cine-{args.width}x{args.height}-{rate}fps'
    if part=='ground' and rate==24:
        folder=folder.with_name(folder.name+'-puertas')
    for n in range(duration * rate):
        path = folder / part / f'{n:05d}.jpg'
        with Image.open(path) as frame:
            if frame.size != (args.width,args.height):
                raise ValueError(path)
            frame.verify()
    cmd.extend(['-framerate',str(rate),'-i',str(folder / part / '%05d.jpg')])
    interpolation = 'framerate=fps=24:interp_start=0:interp_end=255:scene=100,' if rate != 24 else ''
    filters.append(f'[{i}:v]format=yuv420p,{interpolation}tpad=stop_mode=clone:stop_duration=0.2,trim=duration={duration},settb=1/24,setpts=N[{part}]')
filters.append('[earth][ground]xfade=transition=fade:duration=4:offset=18,trim=end_frame=1440,format=yuv420p[v]')
subprocess.run(cmd+['-filter_complex_threads','3','-filter_complex',';'.join(filters),'-map','[v]','-an','-c:v','libx264','-preset','veryfast','-crf','18','-threads','3','-movflags','+faststart',str(tmp)],check=True)
frames, seconds = video.count_frames_and_secs(str(tmp))
reader = video.read_frames(str(tmp))
meta = next(reader)
reader.close()
if (frames, seconds, meta['size'], meta['fps']) != (1440,60,(args.width,args.height),24):
    raise ValueError((frames, seconds, meta))
tmp.replace(dest)
print(dest, frames, seconds, meta['size'], meta['fps'])
