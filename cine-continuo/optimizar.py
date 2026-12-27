"""Derivar una copia para equipos modestos sin modificar geometría ni matrices."""
from pathlib import Path
from PIL import Image
import json, struct, io
root = Path(__file__).resolve().parent
raw = (root/'DalbuBacter-Dynamic.glb').read_bytes()
length = struct.unpack_from('<I',raw,12)[0]
doc = json.loads(raw[20:20+length])
data = raw[28+length:]
images = {im['bufferView']:im for im in doc['images']}
out = bytearray()
for i,v in enumerate(doc['bufferViews']):
    start = v.get('byteOffset',0)
    block = data[start:start+v['byteLength']]
    if i in images:
        im = Image.open(io.BytesIO(block))
        if max(im.size)>512:
            im.thumbnail((512,512), Image.Resampling.LANCZOS)
            stream = io.BytesIO()
            im.save(stream, format=im.format,quality=90,optimize=True)
            block = stream.getvalue()
    v.update(byteOffset=len(out),byteLength=len(block))
    out.extend(block)
    out.extend(bytes(-len(out)%4))
doc['buffers'][0]['byteLength']=len(out)
meta=json.dumps(doc,separators=(',',':')).encode()
meta+=b' '*(-len(meta)%4)
total=28+len(meta)+len(out)
(root/'DalbuBacter-Lite.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,total,len(meta),b'JSON')+meta+struct.pack('<I4s',len(out),b'BIN\0')+out)
print('GLB',len(raw),total)
for name in ['terrain-wide','terrain-near']:
    im=Image.open(root/(name+'.webp'))
    im.thumbnail((2048,2048),Image.Resampling.LANCZOS)
    im.save(root/(name+'-lite.webp'),quality=90)
