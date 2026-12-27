from pathlib import Path
from PIL import Image
r=Path(__file__).resolve().parent;out=r/'gps-prerender-web';out.mkdir(exist_ok=True)
for p in sorted((r/'gps-4k').glob('*.png')):
 try:
  with Image.open(p) as src:
   src.load();im=src.convert('RGB')
 except Exception:continue
 if im.width!=3840:raise ValueError(p)
 hq=out/(p.stem+'-4k.webp');mobile=out/(p.stem+'-movil.webp')
 if not hq.exists():im.save(hq,quality=88,method=6)
 im.thumbnail((1600,1600) if im.width==im.height else (1920,1600));im.save(mobile,quality=83,method=4)
 print(p.name,hq.stat().st_size,mobile.stat().st_size,flush=True)
