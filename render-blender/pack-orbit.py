from pathlib import Path
from PIL import Image
R=Path(__file__).resolve().parent;src=R/'orbital'/'renders-clear';out=R/'orbital'/'web-clear';out.mkdir(exist_ok=True)
for p in sorted(src.glob('*.png')):
 if '-preview' in p.stem:continue
 try:
  with Image.open(p) as raw:
   raw.load();im=raw.convert('RGB')
 except Exception:continue
 if im.width!=3840:raise ValueError(f'{p}: {im.size}')
 q=out/(p.stem+'-4k.webp');mob=out/(p.stem+'-movil.webp')
 if not q.exists():im.save(q,quality=88,method=4)
 if not mob.exists():
  im.thumbnail((1600,1600) if im.width==im.height else (1920,1600));im.save(mob,quality=83,method=4)
 print(p.name,q.stat().st_size,mob.stat().st_size,flush=True)
