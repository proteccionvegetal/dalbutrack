// Actual DalbuTrack host and DalbuBacter iframe: every request intercepted; PostgreSQL in memory.
import {fixture,uid,bac} from './fixture.mjs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const {db,rpc}=await fixture({propuesta:false,bacterVisor:true});
const origin='http://127.0.0.1:43573/';
const start='2026-01-01', day='2026-01-02', day2='2026-01-03';
const photo=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=','base64');
const check=async(role,name,args={})=>{const result=await rpc(role,name,args);assert.ok(!result.error,JSON.stringify({role,name,result}));return result.data};
const deny=async(role,name,args={})=>assert.equal((await rpc(role,name,args)).error?.code,'42501');
const row={p_id:null,p_revision:null,p_sector:1,p_hilera:1,p_planta:1,p_fecha:day,p_estado:'sin_observaciones',p_altura_cm:20,p_nota:'Prueba ficticia',fenologia:'V2'};
const lote=(r,p_foto=null)=>({p_filas:r,p_foto});
let browser;
try{
 await check('admin','dalbu_real_autorizar_inicio',{p_ensayo:bac,p_perfil:uid('operador'),p_correo_confirmado:'operador@example.test'});
 await check('operador','dalbu_real_fijar_inicio',{p_ensayo:bac,p_fecha:start,p_revision:0});
 const first=await check('carga','dalbu_bacter_lote',lote([row],photo.toString('base64')));
 assert.equal(first.cantidad,1);
 assert.deepEqual(Buffer.from(await check('lector','dalbu_bacter_imagen',{p_id:first.id}),'base64'),photo);
 assert.equal(await check('sin','dalbu_bacter_imagen',{p_id:first.id}),null);
 await deny('sin','dalbu_bacter_visor');
 for(const role of ['lector','edicion','archivo']) await deny(role,'dalbu_bacter_lote',lote([{...row,p_planta:2}]));
 for(const role of ['lector','carga','archivo']) await deny(role,'dalbu_bacter_lote',lote([{...row,p_id:first.id,p_revision:1}]));
 const edited=await check('edicion','dalbu_bacter_lote',lote([{...row,p_id:first.id,p_revision:1,p_altura_cm:25,fenologia:'V3'}]));
 assert.equal(edited.revision,2);
 assert.equal((await rpc('edicion','dalbu_bacter_lote',lote([{...row,p_id:first.id,p_revision:1}]))).error?.code,'40001');
 assert.deepEqual(Buffer.from(await check('lector','dalbu_bacter_imagen',{p_id:first.id}),'base64'),photo);
 const batch=Array.from({length:196},(_,i)=>({...row,p_sector:4,p_hilera:1+Math.floor(i/28),p_planta:i%28+1,p_altura_cm:null}));
 assert.equal((await check('operador','dalbu_bacter_lote',lote(batch))).cantidad,196);
 assert.equal((await check('lector','dalbu_bacter_visor')).length,197);
 assert.equal((await rpc('operador','dalbu_bacter_lote',lote([{...row,p_planta:2,p_altura_cm:null},{...row,p_planta:2,p_altura_cm:null}]))).error?.code,'23505');
 assert.equal((await check('lector','dalbu_bacter_visor')).length,197);
 await deny('carga','dalbu_bacter_archivar',{p_id:first.id,p_revision:2});
 await check('archivo','dalbu_bacter_archivar',{p_id:first.id,p_revision:2});
 assert.equal(await check('lector','dalbu_bacter_imagen',{p_id:first.id}),null);
 assert.equal((await check('lector','dalbu_bacter_visor')).length,196);
 console.log('SQL: roles separados, foto privada, revision, lote 196, rollback y archivo OK');
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--disable-background-networking']});
 const errors=[];
 async function isolated(role,mobile=false,legacy=false,canvas=false){
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:mobile?{width:390,height:844}:{width:1366,height:800},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1});
  const p=await ctx.newPage();p.setDefaultTimeout(25000);
  p.on('pageerror',e=>errors.push(e.stack||e.message));p.on('dialog',d=>d.accept());
  if(canvas)await ctx.addInitScript(()=>{const f=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type.includes('webgl')?null:f.call(this,type,...args)}});
  const calls=[],assets=[];p.on('request',req=>assets.push(new URL(req.url()).pathname));
  await ctx.exposeFunction('queryTest',async(name,args)=>{calls.push(name);if(legacy&&name==='dalbu_bacter_visor')return {error:{code:'PGRST202'}};return rpc(role,name,args)});
  await ctx.route('**/*',async route=>{
   const url=route.request().url();if(!url.startsWith(origin))return route.abort();
   const name=new URL(url).pathname.slice(1),file=name||'index.html';
   if(file==='vendor/supabase.js')return route.fulfill({contentType:'application/javascript',body:'const user='+JSON.stringify({id:uid(role),email:role+'@example.test'})+';'+fs.readFileSync('tests/sesion-ficticia.js','utf8')});
   if(file==='perfil-hub.js')return route.fulfill({body:'',contentType:'application/javascript'});
   if(!/^[A-Za-z0-9_.\/-]+$/.test(file)||file.includes('..')||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
   return route.fulfill({path:file});
  });
  return {ctx,p,calls,assets};
 }
 async function login(role,mobile=false,legacy=false,canvas=false){
  const a=await isolated(role,mobile,legacy,canvas),{p}=a;
  await p.goto(origin,{waitUntil:'domcontentloaded'});
  await p.fill('#hub-email',role+'@example.test');await p.fill('#hub-password','ficticia');await p.press('#hub-password','Enter');
  if(role==='sin'){await p.locator('#hub-home').waitFor();assert.equal(await p.locator('a[href="#infectivas"]').isHidden(),true);await p.evaluate(()=>location.hash='infectivas');return a}
  await p.click('a[href="#infectivas"]');const f=p.frameLocator('iframe:visible');
  await f.locator('#prerender-image[data-ready="true"]').waitFor();
  assert.equal(await f.locator('#scene').isHidden(),true);
  assert.equal(a.assets.some(v=>v.endsWith('/vendor/three.min.js')||v.endsWith('/bacter-pbr-assets.js')),false);
  if(mobile)assert.equal(a.assets.some(v=>v.includes('-4k.webp')),false);
  await f.locator('#prerender-angle').selectOption('0');
  await f.locator('#prerender-image[data-ready="true"]').waitFor();
  await f.locator('#prerender-blocks:not([hidden]) [data-render-block="2"]').waitFor();
  if(mobile)await f.locator('#prerender-4k').click();
  await f.locator('#prerender-image[data-quality="4k"]').waitFor();
  await f.locator('#prerender-image').evaluate(i=>i.decode());
  assert.equal(await f.locator('#prerender-image').evaluate(i=>i.naturalWidth),3840);
  if(process.env.OUT)await p.screenshot({path:path.join(process.env.OUT,'PreRender-'+(mobile?'movil':'pc')+'-'+role+'.png')});
  await f.locator('#prerender-fit').click();await f.locator('#prerender-fit').click();
  await f.locator('#prerender-next').click();
  await f.locator('#prerender-image[data-ready="true"]').waitFor();
  assert.equal(await f.locator('#prerender-angle').inputValue(),'1');
  if(role==='operador'&&mobile){
   for(const [w,h] of [[360,640],[390,844],[412,915],[640,360],[844,390],[915,412]]){
    await p.setViewportSize({width:w,height:h});
    await p.waitForTimeout(100);
    const info=await f.locator('#prerender-viewport').evaluate(el=>({width:el.clientWidth,height:el.clientHeight,x:document.scrollingElement.scrollWidth-document.scrollingElement.clientWidth,y:document.scrollingElement.scrollHeight-document.scrollingElement.clientHeight}));
    assert.ok(info.width>100&&info.height>=120&&info.x<=1&&info.y<=1,JSON.stringify({w,h,...info}));
    if(process.env.OUT&&w===844)await p.screenshot({path:path.join(process.env.OUT,'PreRender-horizontal.png')});
   }
   await p.setViewportSize({width:390,height:844});
   for(const i of [1,2,3,4,5]){
    await f.locator('#prerender-angle').selectOption(String(i));
    await f.locator('#prerender-image[data-ready="true"]').waitFor();
    await f.locator('#prerender-4k').click();
    await f.locator('#prerender-image[data-quality="4k"]').waitFor();
    await f.locator('#prerender-image').evaluate(img=>img.decode());
    assert.equal(await f.locator('#prerender-image').evaluate(img=>img.naturalWidth),3840);
    if(process.env.OUT&&i===1)await p.screenshot({path:path.join(process.env.OUT,'PreRender-Oblicua-movil-operador.png')});
   }
  }
  await f.locator('#prerender-angle').selectOption('0');
  await f.locator('#prerender-image[data-ready="true"]').waitFor();
  if(mobile&&role==='operador'){
   // Zoom out into the wide GPS-derived view, then orbit without loading WebGL.
   await f.locator('#zoom-out').click();await f.locator('#zoom-out').click();
   await f.locator('#prerender-image[data-ready="true"]').waitFor();
   assert.equal(await f.locator('#prerender-angle').inputValue(),'6');
   await f.locator('#prerender-4k').click();await f.locator('#prerender-image[data-quality="4k"]').waitFor();
   assert.equal(await f.locator('#prerender-image').evaluate(async i=>{await i.decode();return i.naturalWidth}),3840);
   if(process.env.OUT)await p.screenshot({path:path.join(process.env.OUT,'Orbital-Predio-Lejano.png')});
   if(process.env.ORBIT_CORE_ONLY!=='1'){
   await f.locator('#nav-rotate').click();
   await f.locator('#prerender-image[data-ready="true"]').waitFor();
   assert.equal(await f.locator('#prerender-angle').inputValue(),'orbit');
   for(let i=0;i<12;i++){
    await f.locator('#prerender-image[data-ready="true"]').waitFor();
    const src=await f.locator('#prerender-image').getAttribute('src');
    assert.ok(src.includes('Orbita-'+String(i).padStart(2,'0')));
    await f.locator('#prerender-next').click();
   }
   await f.locator('#prerender-image[data-ready="true"]').waitFor();
   assert.ok((await f.locator('#prerender-image').getAttribute('src')).includes('Orbita-00'));
   const box=await f.locator('#prerender-viewport').boundingBox();
   await p.mouse.move(box.x+box.width*0.65,box.y+box.height*0.73);
   await p.mouse.down();await p.mouse.move(box.x+box.width*0.65-40,box.y+box.height*0.73,{steps:4});await p.mouse.up();
   await f.locator('#prerender-image[data-ready="true"]').waitFor();
   assert.ok((await f.locator('#prerender-image').getAttribute('src')).includes('Orbita-01'),'drag orbit verified');

   }
   assert.equal(a.assets.some(v=>v.endsWith('/vendor/three.min.js')),false);
   await f.locator('#prerender-angle').selectOption('0');await f.locator('#prerender-image[data-ready="true"]').waitFor();
  }
  await f.locator('#prerender-blocks:not([hidden]) [data-render-block="2"]').click();
  await f.locator('#prerender-image[data-ready="true"]').waitFor();
  assert.equal(await f.locator('#prerender-angle').inputValue(),'8');
  assert.ok((await f.locator('#prerender-image').getAttribute('src')).includes('B2-Detalle'));
  if(process.env.OUT&&mobile&&role==='operador')await p.screenshot({path:path.join(process.env.OUT,'Orbital-Bloque-B2.png')});
  assert.equal(await f.locator('#scene').isHidden(),true);
  await f.locator('#view-render').click();
  await f.locator('#scene[data-motor="'+(canvas?'Canvas':'WebGL')+'"]').waitFor();
  await f.locator('#bacter-corte').waitFor({state:'attached'});
  if(!canvas)await f.locator('#scene[data-pbr-materials="5"]').waitFor();
  await p.waitForFunction(()=>window.clientePrueba.logins===1);
  return {...a,f};
 }
 const out=process.env.OUT;
 const screenshot=async(p,name)=>{if(out)await p.screenshot({path:path.join(out,'Integracion-'+name+'.png')})};
 const x=await login('operador',true),{p,f,ctx}=x;
 for(const [w,h] of [[360,640],[390,844],[412,915],[640,360],[844,390],[915,412]]){
  await p.setViewportSize({width:w,height:h});
  await f.locator('#view-area').tap();await p.waitForTimeout(220);
  const info=await f.locator('#scene').evaluate(el=>({width:el.clientWidth,height:el.clientHeight,x:document.scrollingElement.scrollWidth-document.scrollingElement.clientWidth,y:document.scrollingElement.scrollHeight-document.scrollingElement.clientHeight}));
  assert.ok(info.width>100&&info.height>=(w>h?180:100)&&info.x<=1&&info.y<=1,JSON.stringify({w,h,...info}));
  await screenshot(p,w+'x'+h);
 }
 await p.setViewportSize({width:390,height:844});await f.locator('#view-four').tap();await f.locator('#view-locate').tap();await f.locator('#find-number').fill('1');await f.locator('#find-position button').tap();
 await f.locator('#inspect-plant').tap();await f.locator('#specimen[open]').waitFor();await f.locator('#sp-open').tap();await f.locator('#bacter-nuevo').tap();
 await f.locator('#bacter-fecha').fill(day2);await f.locator('#bacter-condicion').selectOption('con_observaciones');await f.locator('#bacter-etapa').selectOption('V3');await f.locator('#bacter-altura').fill('32');await f.locator('#bacter-nota').fill('Registro ficticio integrado');
 await f.locator('#bacter-foto').setInputFiles({name:'prueba.png',mimeType:'image/png',buffer:photo});await f.locator('#bacter-guardar').tap();await f.locator('#bacter-confirmar-si').tap();await f.locator('#bacter-form').waitFor({state:'hidden'});
 const saved=(await check('lector','dalbu_bacter_visor')).find(r=>r.fecha===day2&&r.sector===1);
 assert.equal(saved.altura_cm,32);assert.equal(saved.fenologia,'V3');assert.equal(saved.foto,true);assert.deepEqual(Buffer.from(await check('lector','dalbu_bacter_imagen',{p_id:saved.id}),'base64'),photo);
 await f.getByRole('button',{name:'Ver foto',exact:true}).click();await f.locator('#bacter-lista img').waitFor();await f.locator('#bacter-lista img').evaluate(img=>img.decode());
 const [download]=await Promise.all([p.waitForEvent('download'),f.locator('#bacter-csv').tap()]);
 const csv=fs.readFileSync(await download.path(),'utf8');assert.match(csv,/Registro ficticio integrado/);assert.match(csv,/V3/);
 await screenshot(p,'Ficha');
 console.log('Hub: un ingreso, seis resoluciones tactiles, ficha, escritura PostgreSQL, foto y CSV OK');
 await ctx.close();
 const read=await login('lector',false);await read.f.locator('#planilla').click();assert.equal(await read.f.locator('#bacter-nuevo').isHidden(),true);await read.ctx.close();
 const legacyWebGL=await login('operador',true,true,false);
 await legacyWebGL.f.locator('#view-area').tap();
 await legacyWebGL.f.locator('#planilla').tap();
 assert.equal(await legacyWebGL.f.locator('#bacter-extra').isHidden(),true);
 assert.ok(legacyWebGL.calls.includes('dalbu_bacter_plantas'));
 await legacyWebGL.ctx.close();
 const legacy=await login('lector',true,true,true);await legacy.f.locator('#planilla').tap();assert.equal(await legacy.f.locator('#bacter-extra').isHidden(),true);await legacy.ctx.close();
 const blocked=await login('sin',true);assert.equal(await blocked.p.locator('iframe:visible').count(),0);await blocked.p.goto(origin+'croquis-3d.html');await blocked.p.getByText(/Entr. desde DalbuTrack/).waitFor();assert.equal(await blocked.p.locator('#scene').isVisible(),false);await blocked.ctx.close();
 assert.deepEqual(errors,[]);
 console.log('Lectura, legado Canvas, sin permiso y acceso directo: OK. Cero errores JS.');
}finally{if(browser)await browser.close();await db.close()}
