const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const origin='http://127.0.0.1:43596/';
function mock(admin){
 let allowed=admin;
 const user={id:'aaaa0000-0000-4000-8000-000000000000',email:'prueba@example.test'};
 const matrices=['VE','V1','V2','V3'].flatMap(estadio=>[1,2,3].map(tratamiento_id=>({estadio,tratamiento_id,tratamiento:'Ficticio '+tratamiento_id,hoja:'Ficticia',fila_cabecera:9,col_primera:4,fecha_cabecera:null,fecha_matriz:null,hora_inicio:null,rondas:Array.from({length:24},(_,i)=>[10+i,null,'09:00:00','0.5','float','0.5',i===1?'011111111111111':'111111111111111'])})));
 window.revokeTest=()=>allowed=false;
 window.supabase={createClient:()=>({auth:{onAuthStateChange(){},getUser:async()=>({data:{user}}),signInWithPassword:async()=>({data:{user}}),signOut:async()=>({})},
 rpc:async(name)=>name==='dalbuseed_es_admin'?{data:allowed}:name==='dalbu_seed_historico_listar'?(allowed?{data:[{repeticion:99,nombre:'Prueba ficticia',cantidad:4320}]}:{error:{code:'42501'}}):name==='dalbu_seed_historico_leer'?(allowed?{data:{repeticion:99,nombre:'Prueba ficticia',titulo:'Título de prueba',matrices}}:{error:{code:'42501'}}):{data:[]},
 channel(){return {on(){return this},subscribe(){}}},removeChannel:async()=>{},from(){return {select(){return this},eq(){return this},not(){return this},then(r){r({data:[]});},limit(){return {data:[{ensayo_id:'prueba'}]}},order(){return {data:[]}}}}})};
}
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--disable-background-networking']});
try{
for(const [admin,mobile] of [[true,false],[true,true],[false,false]]){
 const ctx=await b.newContext({serviceWorkers:'block',viewport:mobile?{width:390,height:844}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(!u.href.startsWith(origin))return r.abort();const path=u.pathname.slice(1).replace(/^dalbuseed\/$/,'dalbuseed/index.html')||'index.html';if(path==='vendor/supabase.js')return r.fulfill({contentType:'application/javascript',body:'('+mock.toString()+')('+admin+')'});if(path==='perfil-hub.js')return r.fulfill({contentType:'application/javascript',body:''});if(!fs.existsSync(path)||!fs.statSync(path).isFile())return r.abort();return r.fulfill({path});});
 const p=await ctx.newPage();p.setDefaultTimeout(15000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'#dalbuseed');await p.fill('#hub-email','prueba@example.test');await p.fill('#hub-password','ficticia');await p.press('#hub-password','Enter');
 let f=p.frameLocator('iframe:visible');const entry=f.locator('#seed-historico-abrir');
 await f.locator('#tagoseed-lista').waitFor({state:'attached'});
 if(!admin){assert.equal(await entry.isVisible(),false);await p.evaluate(()=>location.hash='dalbuseed-historico');await p.locator('#hub-exit-trial button[value=salir]').click();await p.locator('#hub-home').waitFor();assert.match(await p.locator('#hub-acceso-real').textContent(),/no tiene acceso/);}
 else{
  await entry.waitFor();await entry.click();await p.locator('#hub-exit-trial button[value=salir]').click();await p.waitForURL('**/#dalbuseed-historico');f=p.frameLocator('iframe:visible');
  await f.getByText('Prueba ficticia',{exact:true}).waitFor();
  assert.equal(await f.locator('#filas tr').count(),24);assert.equal(await f.locator('#unidades div').count(),15);
  assert.match(await f.locator('#ronda').locator('option').first().textContent(),/0.5 h/);
  await f.locator('#siguiente').click();assert.match(await f.locator('#resumen').textContent(),/Muertas 1/);
  await f.locator('#siguiente').click();assert.match(await f.locator('#resumen').textContent(),/Muertas 0/);
  const width=await f.locator('body').evaluate(e=>({w:e.scrollWidth,v:innerWidth}));assert.ok(width.w<=width.v+1,JSON.stringify(width));
  const waiting=p.waitForEvent('download');await f.locator('#exportar').click();const download=await waiting;assert.equal(fs.readFileSync(await download.path(),'utf8').split('\r\n').length,4321);
  if(process.env.PREVIEW_DIR)await p.screenshot({path:process.env.PREVIEW_DIR+'/historico-'+(mobile?'mobile':'desktop')+'.png'});
  await p.evaluate(()=>window.revokeTest());await f.locator('body').evaluate(e=>e.ownerDocument.defaultView.dispatchEvent(new Event('online')));
  await f.getByText('El permiso de consulta ya no está disponible.').waitFor();assert.equal(await f.locator('#contenido').isVisible(),false);
  await f.locator('#volver').click();await p.locator('#hub-exit-trial button[value=salir]').click();await p.waitForURL('**/#dalbuseed');assert.equal(await p.locator('iframe[src*="historico.html"]').count(),0);
 }
 assert.deepEqual(errors,[]);await ctx.close();console.log(admin,mobile,'OK');
}
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1)});
