"""Controlar el MP4 exportado y derivar una copia liviana local."""
from pathlib import Path
import imageio_ffmpeg as ff
import subprocess, json
from PIL import Image, ImageChops, ImageStat
root=Path(__file__).resolve().parent
movie=root/'DalbuBacter-Continuo-2160x3840-24fps.mp4'
preview=root/'DalbuBacter-Continuo-previa.mp4'
samples=[0,96,184,288,420,480,528,648,768,888,960,1016,1056,1200,1308,1356,1416,1439]
sheet=Image.new('RGB',(6*180,3*320))
cmd=[ff.get_ffmpeg_exe(),'-loglevel','error','-y','-threads','3','-i',str(movie),'-vf','scale=540:960:flags=lanczos','-an','-c:v','libx264','-crf','18','-preset','veryfast','-threads','2','-movflags','+faststart',str(preview)]
if not preview.exists() or preview.stat().st_mtime<movie.stat().st_mtime:
    subprocess.run(cmd,check=True)
info=ff.read_frames(str(preview))
meta=next(info)
info.close()
pipe=subprocess.Popen([ff.get_ffmpeg_exe(),'-loglevel','error','-i',str(preview),'-vf','scale=180:320','-pix_fmt','rgb24','-f','rawvideo','-'],stdout=subprocess.PIPE)
reader=iter(lambda:pipe.stdout.read(180*320*3),b'')
last=None
diff=[]
for n,raw in enumerate(reader):
    image=Image.frombytes("RGB",(180,320),raw)
    if n in samples:
        index=samples.index(n)
        sheet.paste(image,(180*(index%6),320*(index//6)))
    if last is not None:
        diff.append(round(ImageStat.Stat(ImageChops.difference(last,image).convert('L')).mean[0],3))
    last=image
assert pipe.wait()==0 and n==1439 and meta['fps']==24 and meta['duration']==60
sheet.save(root/'DalbuBacter-Continuo-muestra.jpg',quality=95)
summary={'frames':n+1,'fps':meta['fps'],'seconds':meta['duration'],'changes':sorted(enumerate(diff,1),key=lambda x:-x[1])[:8],'identical':[i for i,v in enumerate(diff,1) if v==0]}
print(summary)
(root/'control-final.json').write_text(json.dumps(summary,indent=2))
