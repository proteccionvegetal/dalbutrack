"""Native UHD sampled camera frames, geographically anchored continuous globe zoom and 3D fly-through.
Frames are checkpointed; rerun skips completed files. The model of the predio is an illustration.
"""
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
from scipy.interpolate import PchipInterpolator
from PIL import Image
import math,base64,time,argparse,os,json
R=Path(__file__).resolve().parent;os.chdir(R)
ap=argparse.ArgumentParser();ap.add_argument('--width',type=int,default=2160);ap.add_argument('--height',type=int,default=3840);ap.add_argument('--fps',type=float,default=8);ap.add_argument('--preview',action='store_true');ap.add_argument('--part',choices=['both','earth','ground'],default='both');ap.add_argument('--limit',type=int);a=ap.parse_args()
FR=a.fps;W=a.width;H=a.height
base=R/(f'cine-preview-{W}x{H}' if a.preview else f'cine-{W}x{H}-{FR:g}fps');base.mkdir(exist_ok=True)
class Quiet(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path=="/favicon.ico":
   self.send_response(204);self.end_headers();return
  super().do_GET()
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet);Thread(target=server.serve_forever,daemon=True).start()
def earthalt(t):
 u=t/22;s=u*u*(3-2*u);return 2e7*math.exp(math.log(250/2e7)*s)
# 4-second overlap between globe descent and the continuous model camera.
ts=[0,4,8,12,17,21,25,28,33,37,39,42]
eye=[[-18,earthalt(18),21.10],[-18,250,21.10],[-18,108,30],[-18,52,30],[-18,24,21],[-9.8,5.5,1.2],[-8.85,1.85,-4.2],[-8.85,1.68,-6.15],[-8.80,1.62,-9.2],[-8.85,1.66,-12.1],[-8.85,1.90,-14.5],[-15,20,-22]]
focus=[[-18,0,21],[-18,0,21],[-14,0,8],[-6,0,-2],[-3,.8,-7],[-8.85,1.2,-10],[-8.85,1.15,-11],[-8.85,1,-12.4],[-8.85,1.12,-13.7],[-8.85,1.18,-16.3],[-8.85,1.4,-18],[-6,1,-5]]
lens=[50,50,48,46,47,53,55,52,52,54,54,48]
e=PchipInterpolator(ts,eye,axis=0);f=PchipInterpolator(ts,focus,axis=0);fl=PchipInterpolator(ts,lens)
browserpath=R/'browser-cache/chrome-headless-shell-linux64/chrome-headless-shell'
with sync_playwright() as p:
 options={'executable_path':str(browserpath)} if browserpath.exists() else {'channel':'chrome'}
 b=p.chromium.launch(**options,headless=True,args=['--enable-unsafe-swiftshader'])
 for name,pgpath,ready,duration in [('earth','earth.html','readyEarth',22),('ground','viewer.html?film=1','ready3D',42)]:
  if a.part!='both' and name!=a.part:continue
  out=base/name;out.mkdir(exist_ok=True)
  page=b.new_page(viewport={'width':W,'height':H},device_scale_factor=1)
  errors=[]
  page.on('pageerror',lambda er:(errors.append(str(er)),print('PAGE_ERROR',er,flush=True)))
  page.on('console',lambda m:(errors.append(m.text),print('ERR',m.text[:500],flush=True)) if m.type=='error' else None)
  page.goto(f'http://127.0.0.1:{server.server_port}/'+pgpath,wait_until='load');page.wait_for_function('window.'+ready+'===true',timeout=180000)
  print('GPU',page.evaluate("""()=>{let g=document.querySelector('canvas').getContext('webgl2'),e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'unknown'}"""),flush=True)
  if errors:raise RuntimeError(errors)
  times=([0,4,8,12,17,21.9] if name=='earth' else [0,4,8,12,17,21,25,27,30,34,38,41.9]) if a.preview else [i/FR for i in range(round(duration*FR))]
  t0=time.monotonic();completed=0
  for i,t in enumerate(times):
   path=out/f'{i:05d}.jpg'
   if a.limit and completed>=a.limit:break
   if path.exists():
    with Image.open(path) as im:
     if im.size!=(W,H):raise ValueError(path)
     im.verify()
    continue
   if name=='earth':
    page.evaluate('(v)=>setFlight(v)',t/22)
   else:
    page.evaluate('a=>setCamera(a[0],a[1],a[2],a[3])',[e(t).tolist(),f(t).tolist(),float(fl(t)),float(t)])
   data=page.evaluate("document.querySelector('canvas').toDataURL('image/jpeg',0.96)")
   raw=base64.b64decode(data.split(',',1)[1])
   if len(raw)<min(15000,W*H//150):raise RuntimeError(f'Invalid {name} frame {i}')
   tmp=path.with_suffix('.new');tmp.write_bytes(raw);
   with Image.open(tmp) as im:
    if im.size!=(W,H):raise ValueError(tmp)
    im.load()
   tmp.replace(path)
   completed+=1
   if completed%8==0 or a.preview:print('FRAME',name,i,len(times),round(t,3),round((time.monotonic()-t0)/completed,2),'s/frame',flush=True)
   if errors:raise RuntimeError(errors)
  page.close();print('TOTAL',name,len(list(out.glob('*.jpg'))),flush=True)
 b.close()
print('RENDER_DONE',base,flush=True)
