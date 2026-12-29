const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const origin='http://127.0.0.1:43596/';
const {execFileSync}=require('node:child_process');
function mock(admin,liveError=false,eventError=false){
 let allowed=admin;
 const user={id:'aaaa0000-0000-4000-8000-000000000000',email:'prueba@example.test'},live='11111111-0000-4000-9000-000000000002';
 const date={VE:'2026-01-03',V1:'2026-01-05',V2:'2026-01-08',V3:'2026-01-10'};
 const matrices=['VE','V1','V2','V3'].flatMap(estadio=>[1,2,3].map(tratamiento_id=>({estadio,tratamiento_id,tratamiento:['Testigo','Dosis Baja','Dosis Alta'][tratamiento_id-1],hoja:'Ficticia',fila_cabecera:9,col_primera:4,fecha_cabecera:'2026-02-01',fecha_matriz:estadio==='V2'&&tratamiento_id===3?null:date[estadio],hora_inicio:null,rondas:Array.from({length:24},(_,i)=>[10+i,i===0?'Dia 1':i===12?'Dia 2':i===16?'Dia 3':i>=20?'Dia '+(i-16):null,'09:00:00','0.5','float','0.5',i===1&&estadio==='VE'&&tratamiento_id===1?'011111111111111':i>=3&&tratamiento_id===3?'001111111111111':'111111111111111'])})));
 window.revokeTest=()=>allowed=false;window.artifactDownloads=0;
 const artifactBytes={informe:'%PDF-1.4 Ficticio-A',integrado:'%PDF-1.4 Ficticio-B',presentacion:'<!doctype html><html><title>Ficticio</title></html>'};
 const knownArtifacts=async()=>Promise.all(Object.entries(artifactBytes).map(async([tipo,content])=>{const ext=tipo==='presentacion'?'html':'pdf',bytes=new TextEncoder().encode(content),sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');return {clave:'ficticio',tipo,sha256,bytes:bytes.length,nombre:tipo+'.'+ext,archivo:'ficticio/'+tipo+'-'+sha256+'.'+ext};}));window.eventCalls=0;window.seedWrites=0;window.historicCalls=0;
 window.supabase={createClient:()=>({auth:{onAuthStateChange(){},getUser:async()=>({data:{user}}),signInWithPassword:async()=>({data:{user}}),signOut:async()=>({})},
 storage:{from:()=>({download:async(path)=>{window.artifactDownloads++;const ar=(await knownArtifacts()).find(a=>a.archivo===path);if(!allowed||!ar)return {error:{code:403}};let content=artifactBytes[ar.tipo];if(window.tamperArtifact)content=content.slice(0,-1)+'X';return {data:new Blob([content])};}})},
 rpc:async(name)=>{if(name==='dalbu_seed_eventos_artefactos_listar')return allowed?{data:await knownArtifacts()}:{error:{code:'42501'}};if(name==='dalbuseed_es_admin')return{data:allowed};if(name==='dalbu_seed_eventos_listar'){window.eventCalls++;if(eventError)return {error:{code:'PGRST202'}};return allowed?{data:[{clave:'ficticio',producto:'clothianidin',nombre:'Resultados ficticios',cantidad:180}]}:{error:{code:'42501'}};}if(name==='dalbu_seed_eventos_leer'){window.eventCalls++;const eventos=['VE','V1','V2','V3'].flatMap(estadio=>['testigo','baja','alta'].flatMap(grupo=>Array.from({length:15},(_,idx)=>({estadio,grupo,id:idx+1,hora:grupo==='alta'&&idx===0?36:168,evento:grupo==='alta'&&idx===0?1:0}))));return allowed?{data:{clave:'ficticio',producto:'clothianidin',nombre:'Resultados ficticios',titulo:'Título ficticio',fuente:'Prueba.xlsx',alcance:'Ejemplo de prueba',sha256:'a'.repeat(64),eventos,matrices:['VE','V1','V2','V3'].flatMap(estadio=>['testigo','baja','alta'].map(grupo=>({estadio,grupo,n_total:15,n_analizado:15,fuente:'Ficticio.xlsx',hoja:'Ficticia',fecha_literal:'Fecha de inoculación: 03/01/26',col_primera:2,rondas:[{fila:9,hora:0,rotulo:'0',valores:Array(15).fill(1)},{fila:10,hora:36,rotulo:'36',valores:Array.from({length:15},(_,i)=>grupo==='alta'&&i===0?0:1)},{fila:11,hora:168,rotulo:'168',valores:Array.from({length:15},(_,i)=>grupo==='alta'&&i===0?null:1)}]})))}}:{error:{code:'42501'}};}if(name==='dalbu_seed_historico_listar'){window.historicCalls++;return allowed?{data:[{repeticion:99,nombre:'Prueba ficticia · Repetición 99',cantidad:4320}]}:{error:{code:'42501'}}}if(name==='dalbu_seed_historico_leer'){window.historicCalls++;return allowed?{data:{repeticion:99,nombre:'Prueba ficticia · Repetición 99',titulo:'Título de prueba',fuente:'Ficticio.xlsx',sha256:'a'.repeat(64),matrices}}:{error:{code:'42501'}}}if(name==='dalbuseed_guardar'){window.seedWrites++;return{data:2}}return{data:[]}},
 channel(){return {on(){return this},subscribe(){}}},removeChannel:async()=>{},from(table){return {select(){return this},eq(){return this},not(){return this},then(r){r({data:table==='dalbuseed_integrantes'?[{ensayo_id:live,rol:'lectura',puede_cargar:true}]:[]});},limit(){return {data:[{ensayo_id:live}]}},order(){return liveError?{error:{code:'TEST'}}:{data:[{id:live,nombre:'Ensayo normal',producto:'thiodicarb'}]}},maybeSingle(){return{data:{revision:1,estado:{protocol2:true,plan:{},dates:{VE:'2026-01-03T08:30'},rows:{}}}}}}}})};
}

(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',headless:true,args:['--disable-background-networking','--no-sandbox']});
try{
for(const [admin,vp] of [[true,{width:1366,height:768}],[true,{width:360,height:806}],[true,{width:806,height:360}],[false,{width:360,height:806}]]){
const ctx=await b.newContext({serviceWorkers:'block',viewport:vp,isMobile:vp.width<1000,hasTouch:vp.width<1000,reducedMotion:'reduce'});
await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(!u.href.startsWith(origin))return r.abort();const path=u.pathname.slice(1).replace(/^dalbuseed\/$/,'dalbuseed/index.html')||'index.html';if(path==='dalbutrack-sw.js')return r.abort();if(path==='vendor/supabase.js')return r.fulfill({contentType:'application/javascript',body:'('+mock.toString()+')('+admin+')'});if(path==='perfil-hub.js')return r.fulfill({contentType:'application/javascript',body:''});if(!fs.existsSync(path)||!fs.statSync(path).isFile())return r.abort();return r.fulfill({path});});
const p=await ctx.newPage();p.setDefaultTimeout(20000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto(origin+'#dalbuseed');await p.fill('#hub-email','prueba@example.test');await p.fill('#hub-password','ficticia');await p.press('#hub-password','Enter');
const f=p.frameLocator('iframe:visible'),entry=f.locator('button[data-eventos="ficticio"]');
if(!admin){await f.getByText('Ensayo normal',{exact:true}).waitFor();assert.equal(await entry.count(),0);assert.equal(await p.evaluate(()=>window.eventCalls),0);}
else{
 await entry.waitFor();assert.equal(await f.locator('[data-historico="99"]').count(),1);assert.equal(await f.locator('#tagoseed-lista button').first().getAttribute('data-eventos'),'ficticio');assert.equal(await f.locator('#seed-producto-entrada option[value=clothianidin]').textContent(),'Clotianidina');
 await f.locator('#seed-producto-entrada').selectOption('clothianidin');await entry.waitFor();assert.equal(await f.locator('[data-historico="99"]').count(),0);
 await entry.click();const d=f.locator('#seed-eventos-dialog[open]');await d.waitFor();
 assert.equal(await d.locator('.seed-comp-card').count(),3);assert.equal(await d.locator('.seed-comp-card .seed-comp-pot').count(),45);assert.equal(await d.locator('.seed-comp-card .pot-done').count(),45);
 await d.getByRole('button',{name:'Medición siguiente'}).click();assert.equal(await d.locator('.seed-comp-pot[data-state=muerta]').count(),1);await d.getByRole('button',{name:'Medición siguiente'}).click();assert.equal(await d.locator('.seed-comp-pot[data-status=missing]').count(),1);assert.equal(await d.locator('.seed-comp-pot[data-status=missing].pot-done').count(),0);assert.match(await d.locator('.seed-comp-pot[data-status=missing]').getAttribute('aria-label'),/muerte registrada antes/);
 await d.locator('[data-view=cal]').click();assert.equal(await d.locator('.seed-eventos-calendar button').count(),3);await d.locator('[data-view=planilla]').click();assert.equal(await d.locator('tbody tr').count(),45);await d.locator('[data-view=analisis]').click();assert.equal(await d.locator('tbody').nth(0).locator('tr').count(),3);assert.equal(await d.locator('tbody').nth(1).locator('tr').count(),45);
 assert.equal(await d.locator('svg').count(),2);
 assert.match(await d.locator('tbody').nth(0).textContent(),/6,7/);
 await d.locator('[data-stage=V3]').click();assert.equal(await d.locator('tbody').nth(1).locator('tr').count(),45);
 const geom=await d.evaluate(x=>({w:x.scrollWidth,cw:x.clientWidth,r:x.getBoundingClientRect().width,v:innerWidth}));
 assert.ok(geom.w<=geom.cw+2&&geom.r<=geom.v,JSON.stringify(geom));
 await d.locator('[data-view=docs]').click();
 for(const tipo of ['informe','presentacion','integrado']){
 const bt=d.locator('[data-artefacto='+tipo+']');await bt.waitFor();const waiting=p.waitForEvent('download');await bt.click();const obj=await waiting;assert.equal(obj.suggestedFilename(),tipo+(tipo==='presentacion'?'.html':'.pdf'));assert.match(fs.readFileSync(await obj.path(),'utf8'),tipo==='presentacion'?/<!doctype html>/:/%PDF-1.4/);
 }
 await p.evaluate(()=>window.tamperArtifact=true);
 await d.locator('[data-artefacto=informe]').click();await d.getByText('El archivo no coincide con su SHA-256 registrado.').waitFor();
 await p.evaluate(()=>window.tamperArtifact=false);
 const pending=p.waitForEvent('download');await d.getByRole('button',{name:'Descargar eventos CSV'}).click();const dl=await pending;const csv=fs.readFileSync(await dl.path(),'utf8');assert.equal(csv.split('\r\n').length,181);assert.match(csv,/V3;Dosis alta;1;36;1/);
 await d.getByRole('button',{name:'Cerrar ×'}).click();await d.waitFor({state:'hidden'});
 await entry.click();await d.waitFor();await d.locator('[data-view=docs]').click();await p.evaluate(()=>window.revokeTest());
 await d.locator('[data-artefacto=informe]').click();await d.waitFor({state:'hidden'});assert.equal(await p.evaluate(()=>window.artifactDownloads),4);assert.equal(await p.evaluate(()=>window.seedWrites),0);
 }
 assert.deepEqual(errors,[]);await ctx.close();console.log('OK',admin,vp.width+'x'+vp.height);
}

for(const [admin,alias,vp,liveError,eventError] of [
 [true,'#dalbuseed-resultados:clothianidin',{width:1366,height:768},false,false],
 [true,'#dalbuseed-resultados:clothianidin',{width:360,height:806},false,false],
 [true,'#dalbuseed-resultados:clothianidin',{width:806,height:360},true,false],
 [false,'#dalbuseed-resultados:clothianidin',{width:360,height:806},false,false],
 [true,'#dalbuseed-historico',{width:360,height:806},false,false],
 [true,'#dalbuseed',{width:360,height:806},false,true]
]){
 const ctx=await b.newContext({serviceWorkers:'block',viewport:vp,isMobile:vp.width<1000,hasTouch:vp.width<1000,reducedMotion:'reduce'});
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(!u.href.startsWith(origin))return r.abort();const path=u.pathname.slice(1).replace(/^dalbuseed\/$/,'dalbuseed/index.html')||'index.html';if(path==='dalbutrack-sw.js')return r.abort();if(path==='vendor/supabase.js')return r.fulfill({contentType:'application/javascript',body:'('+mock.toString()+')('+admin+','+liveError+','+eventError+')'});if(path==='perfil-hub.js')return r.fulfill({contentType:'application/javascript',body:''});if(!fs.existsSync(path)||!fs.statSync(path).isFile())return r.abort();return r.fulfill({path});});
 const p=await ctx.newPage();p.setDefaultTimeout(15000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+alias);await p.fill('#hub-email','prueba@example.test');await p.fill('#hub-password','ficticia');await p.press('#hub-password','Enter');
 const f=p.frameLocator('iframe:visible');
 if(!admin){await p.getByText('Tu cuenta no tiene acceso a este ensayo.',{exact:false}).waitFor();assert.equal(await p.locator('iframe:visible').count(),0);assert.equal(await p.evaluate(()=>window.eventCalls),0);}
 else if(alias==='#dalbuseed-historico'){await f.locator('#home:not([hidden])').waitFor();assert.match(await f.locator('#dalbuseed-actual').textContent(),/Prueba ficticia/);assert.equal(await f.locator('#seed-eventos-dialog[open]').count(),0);}
 else if(eventError){await f.getByText('No se pudieron consultar resultados históricos.',{exact:false}).waitFor();assert.equal(await f.locator('[data-historico="99"]').count(),1);}
 else{
  const d=f.locator('#seed-eventos-dialog[open]');await d.waitFor();
  assert.equal(await f.locator('#seed-producto-entrada').inputValue(),'clothianidin');
  assert.match(await d.locator('h2').textContent(),/Resultados ficticios/);
  assert.equal(await d.locator('.seed-comp-card .seed-comp-pot').count(),45);
  assert.equal(await f.locator('[data-historico="99"]').count(),0);
  assert.equal(await p.locator('iframe:visible').getAttribute('src'),'./dalbuseed/?v=eventos4');
  await p.evaluate(()=>{location.hash='';});const confirm=p.locator('#hub-exit-trial[open],dialog[open]').filter({hasText:/Vas a volver a Inicio|Hay cambios sin guardar/});
  await confirm.waitFor();await confirm.locator('button[value=salir]').click();await p.locator('#hub-home:not([hidden])').waitFor();assert.equal(await p.locator('iframe[src*="dalbuseed"]').count(),0);
 }
 assert.deepEqual(errors,[]);await ctx.close();console.log('OK acceso directo/fallo de lista',admin,alias,vp.width+'x'+vp.height,liveError,eventError)
}
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1)});
