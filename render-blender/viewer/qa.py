from playwright.sync_api import sync_playwright
from pathlib import Path
p=Path(__file__).resolve().parent
with sync_playwright() as api:
 b=api.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 for name,w,h,mobile in [('desktop',1280,800,False),('movil',390,844,True),('horizontal',844,390,True)]:
  c=b.new_context(viewport={'width':w,'height':h},has_touch=mobile,is_mobile=mobile,device_scale_factor=1);page=c.new_page();errors=[];network=[]
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:network.append(r.url) if r.url.startswith(('https:','http:')) else None)
  page.route('http**/*',lambda r:r.abort());page.goto((p/'DalbuBacter-Recorrido-3D.html').as_uri(),wait_until='domcontentloaded',timeout=90000)
  page.wait_for_selector('canvas[data-model=ready][data-positions="784"]',timeout=120000)
  page.wait_for_timeout(1200)
  page.screenshot(path=str(p/(name+'-predio.png')))
  page.locator('[data-view=exterior]').click();page.wait_for_timeout(800);page.screenshot(path=str(p/(name+'-exterior.png')))
  page.locator('#toggle').click();assert page.locator('#toggle').get_attribute('aria-pressed')=='false'
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight')
  assert not errors,(errors,network)
  assert not network,network
  print(name,'GLB OK; 784 posiciones; sin peticiones externas ni errores; sin desborde',flush=True)
  c.close()
 b.close()
