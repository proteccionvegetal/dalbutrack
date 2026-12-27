"""Servir únicamente recursos del visor local, sin datos científicos."""
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from urllib.parse import urlsplit
from pathlib import Path
from functools import partial

root=Path(__file__).resolve().parent
allowed={'viewer.html','viewer.js','sky.hdr','dynamic-model.json',
         'earth-zoom/sentinel-1km.jpg','DalbuBacter-Dynamic.glb','DalbuBacter-Lite.glb',
         'BakedMaizCercano.bin','BakedMaizLejano.bin','BakedPasto.bin',
         'terrain-wide.webp','terrain-near.webp','terrain-wide-lite.webp','terrain-near-lite.webp'}
class Handler(SimpleHTTPRequestHandler):
    def send_head(self):
        rel=urlsplit(self.path).path.lstrip('/')
        file=Path(self.translate_path(self.path)).resolve()
        if self.headers.get('Host') not in {'127.0.0.1:18766','localhost:18766'} or not file.is_relative_to(root):
            return self.send_error(403)
        if rel not in allowed and not (file.is_relative_to(root/'vendor') and file.suffix=='.js'):
            return self.send_error(404)
        return super().send_head()
if __name__=='__main__':
    print('http://127.0.0.1:18766/viewer.html',flush=True)
    ThreadingHTTPServer(('127.0.0.1',18766),partial(Handler,directory=str(root))).serve_forever()
