import {fixture,uid,cid,bac} from './fixture.mjs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const {rpc,db}=await fixture();
const check=async(...args)=>{const r=await rpc(...args);assert.ok(!r.error,JSON.stringify(r));return r.data};
const deny=async(...args)=>assert.equal((await rpc(...args)).error?.code,'42501');
const grant={p_ensayo:cid,p_perfil:uid('operador'),p_correo_confirmado:'operador@example.test'};
const date={p_ensayo:cid,p_fecha:new Date().toISOString().slice(0,10),p_revision:0};
await deny('sin','dalbu_cidex_lecturas');
await deny('otro','dalbu_cidex_lecturas');
await deny('operador','dalbu_real_autorizar_inicio',grant);
await deny('operador','dalbu_real_fijar_inicio',date);
for(const p_ensayo of [cid,bac]){
 await check('admin','dalbu_real_autorizar_inicio',{...grant,p_ensayo});
 await check('operador','dalbu_real_fijar_inicio',{...date,p_ensayo});
}
assert.equal((await check('operador','dalbu_real_inicio',{p_ensayo:cid}))[0].puede_fijar,false);
assert.ok((await rpc('operador','dalbu_real_fijar_inicio',{...date,p_fecha:'2025-01-01',p_revision:1})).error);
assert.deepEqual(await check('lector','dalbu_cidex_catalogo'),[]);
await deny('sin','dalbu_cidex_catalogo');
await deny('otro','dalbu_cidex_catalogo');
for(const rol of ['lector','carga','edicion','operador','otro'])await deny(rol,'dalbu_cidex_agregar_tratamiento',{p_nombre:'No permitido'});
assert.equal((await rpc('admin','dalbu_cidex_agregar_tratamiento',{p_nombre:'   '})).error?.code,'22023');
const row={p_id:null,p_revision:null,p_dia:1,p_hora:'09:00',p_tratamiento:'Prueba A',p_maceta:5,p_vivos:3,p_en_planta:2,p_muertos:2,p_no_encontrados:0,p_nota:'Muestra ficticia'};
for(const role of ['lector','edicion','archivo'])await deny(role,'dalbu_cidex_guardar',row);
const added=await check('carga','dalbu_cidex_guardar',row);
const edit={...row,p_id:added.id,p_revision:1,p_nota:'Revisión ficticia'};
for(const role of ['lector','carga','archivo'])await deny(role,'dalbu_cidex_guardar',edit);
await check('edicion','dalbu_cidex_guardar',edit);
assert.ok((await rpc('edicion','dalbu_cidex_guardar',edit)).error);
assert.ok((await rpc('carga','dalbu_cidex_guardar',row)).error);
const archive={p_id:added.id,p_revision:2};
for(const role of ['lector','carga','edicion'])await deny(role,'dalbu_cidex_archivar',archive);
await check('archivo','dalbu_cidex_archivar',archive);
assert.deepEqual(await check('lector','dalbu_cidex_lecturas'),[]);
assert.deepEqual((await db.query('select actor from dalbutrack_private.dalbu_cidex_captura_audit order by revision')).rows.map(x=>x.actor),['carga','edicion','archivo'].map(uid));
if(!process.argv.includes('--catalogo'))await check('carga','dalbu_cidex_guardar',row);
console.log('SQL OK');
const browser=await chromium.launch({channel:'chrome',headless:!process.argv.includes('--interactivo'),args:['--disable-gpu','--no-proxy-server','--disable-background-networking']});
const origin='http://127.0.0.1:43572/';
const errors=[];let confirmed,loseReply=false;
const {PDFDocument}=createRequire(import.meta.url)('pdf-lib');
async function verificarExportacion(p,f,id){
 const dlg=f.locator('.plot-editor');
 const title='Gráfica ficticia '+id;
 await dlg.getByLabel('Título',{exact:true}).fill(title);
 await dlg.getByLabel('Tipo',{exact:true}).selectOption('Puntos');
 await dlg.getByLabel('Símbolo',{exact:true}).selectOption('Rombo');
 await dlg.getByText('Guardar estilo',{exact:true}).click();
 await dlg.getByLabel('Símbolo',{exact:true}).selectOption('Cuadrado');
 await dlg.getByText('Aplicar estilo',{exact:true}).click();
 assert.ok(await dlg.locator('.plot-preview svg polygon').count()>0);
 for(const format of ['SVG','PNG','PDF']){
   const waiting=p.waitForEvent('download');
   await dlg.getByRole('button',{name:format,exact:true}).click();
   const file=await waiting,bytes=fs.readFileSync(await file.path());
   assert.equal(file.suggestedFilename(),id+'-grafica.'+format.toLowerCase());
   if(format==='SVG')assert.ok(bytes.toString().includes(title));
   if(format==='PNG'){assert.equal(bytes.readUInt32BE(16),3300);assert.equal(bytes.subarray(1,4).toString(),'PNG')}
   if(format==='PDF')assert.equal((await PDFDocument.load(bytes)).getPageCount(),1);
 }
 await dlg.getByText('Cerrar',{exact:true}).click();
 console.log(id+' · SVG, PNG y PDF verificados');
}
async function isolated(role,mobile=false){
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:mobile?{width:390,height:844}:{width:1366,height:900},isMobile:mobile,hasTouch:mobile});
 const p=await ctx.newPage();p.setDefaultTimeout(18000);
 p.on('pageerror',e=>{console.log(e.stack);errors.push(e.message)});
 p.on('dialog',d=>d.accept());
 const calls=[];
 await ctx.exposeFunction('queryTest',async(name,args)=>{
   calls.push(name);
   const r=await rpc(role,name,args);if(["dalbu_cidex_guardar","dalbu_cidex_enviar"].includes(name)&&r.data)confirmed=Date.now();
   if(name==='dalbu_bacter_plantas'&&r.data?.length)console.log('Ficha',r.data[0].fecha);
   if(loseReply&&name==='dalbu_cidex_enviar'&&r.data){
     loseReply=false;
     throw Error('Respuesta interrumpida después de confirmar en la base de prueba');
   }
   return r;
 });
 await ctx.route('**/*',async route=>{
   const url=route.request().url();if(!url.startsWith(origin))return route.abort();
   const name=new URL(url).pathname.slice(1);
   const path=name==='dalbuseed/'?'dalbuseed/index.html':name||'index.html';
   if(path==='vendor/supabase.js'&&process.argv.includes('--sesion'))return route.fulfill({
     contentType:'application/javascript',body:'const user='+JSON.stringify({id:uid(role),email:role+'@example.test'})+';'+fs.readFileSync('tests/sesion-ficticia.js','utf8')
   });
   if(path==='vendor/supabase.js')return route.fulfill({contentType:'application/javascript',body:
    "const user={id:'"+uid(role)+"',email:'"+role+"@example.test'};window.supabase={createClient:()=>({auth:{onAuthStateChange(){},getUser:async()=>({data:{user}}),signInWithPassword:async()=>({data:{user}}),signOut(){}},rpc:(...args)=>navigator.onLine?queryTest(...args):Promise.reject(Error()),from:()=>({select(){return this},eq(){return this},limit:()=>({data:[]})})})}"});
   if(path==='perfil-hub.js')return route.fulfill({body:'',contentType:'application/javascript'});
   if(!/^[A-Za-z0-9_.\/-]+$/.test(path)||path.includes('..')||!fs.existsSync(path)||!fs.statSync(path).isFile()){console.log('missing',path);return route.abort()}
   return route.fulfill({path});
 });
 return {p,ctx,calls,switchRole:r=>{role=r}};
}
async function login(role,mobile=false,module='dalbucidex'){
 const {p,ctx,calls,switchRole}=await isolated(role,mobile);
 await p.goto(origin+(role==='admin'?'#'+module:''),{waitUntil:'domcontentloaded'});
 await p.fill('#hub-email',role+'@example.test');await p.fill('#hub-password','ficticia');
 await p.press('#hub-password','Enter');
 if(role!=='admin')await p.click('a[href="#'+module+'"]');
 const f=p.frameLocator('iframe:visible');
 await p.waitForTimeout(550);
 console.log((await f.locator('body').innerText()).slice(0,450));
 return {p,f,ctx,calls,switchRole};
}

try{
if(process.argv.includes('--pantallas')){
 const dir=process.env.OUT;fs.mkdirSync(dir,{recursive:true});
 for(const mobile of [false,true]){
   const {p,ctx}=await isolated('operador',mobile);
   const dims=mobile?[[360,640],[390,844],[640,360],[844,390]]:[[1366,768],[1920,1080],[1024,768]];
   const shot=async(label,loc)=>{
    for(const [width,height] of dims){
     await p.setViewportSize({width,height});await p.waitForTimeout(160);
     const file=label+'-'+width;
     const info=await loc.evaluate(el=>{const doc=el.ownerDocument,root=doc.scrollingElement,scene=doc.querySelector('#scene');
      return {x:root.scrollWidth-root.clientWidth,y:root.scrollHeight-root.clientHeight,scene:scene?scene.clientHeight:null};});
     assert.ok(info.x<=1&&info.y<=1,JSON.stringify({file,...info}));
     if(label==='croquis')assert.ok(info.scene>=100,JSON.stringify({file,...info}));
     fs.appendFileSync(dir+'/otras.jsonl',JSON.stringify({file,...info})+'\n');
     await p.screenshot({path:dir+'/'+file+'.png',animations:'disabled'});
    }
   };
   await p.goto(origin);await p.locator('#hub-login-submit:enabled').waitFor();
   await shot('login',p.locator('body'));
   await p.fill('#hub-email','operador@example.test');await p.fill('#hub-password','ficticia');
   await p.press('#hub-password','Enter');await p.locator('#hub-home').waitFor();
   await shot('inicio',p.locator('body'));
   const f=p.frameLocator('iframe:visible');
   await p.click('a[href="#dalbucidex"]');
   await f.locator('#start-table').waitFor();
   await f.locator('#mam-intro[open]').waitFor({state:'hidden'});
   await shot('cidex',f.locator('body'));
   await f.locator('#start-table').click();
   await shot('registros',f.locator('body'));
   await f.locator('#dalbu-volver-al-panel').click();
   await p.click('#hub-exit-trial button[value=salir]');
   await p.click('a[href="#infectivas"]');await f.locator('#view-locate').waitFor();
   await shot('croquis',f.locator('body'));await ctx.close();
 }
 assert.deepEqual(errors,[]);
}else if(process.argv.includes('--visual')){
 for(const mobile of [false,true]){
   const {f,p}=await login('operador',mobile);
   const intro=f.locator('#mam-intro[open]');
   await intro.waitFor({timeout:4000});
   assert.equal(await intro.getByText('DalbuCidex',{exact:true}).count(),1);
   assert.equal(await intro.locator('.mi-solid path').count(),1);
   assert.equal(await intro.locator('.cidex-intro-leaf').count(),0);

   await f.locator('#mam-intro').waitFor({state:'detached',timeout:4800});
   if(process.env.PREVIEW_DIR)await p.screenshot({path:process.env.PREVIEW_DIR+'/cidex-pie-'+(mobile?'cel':'pc')+'.png'});
   const outcome=await f.locator('.mam-credit').evaluate(footer=>{
     const initial=footer.getBoundingClientRect();
     const old={bottom:initial.bottom,top:initial.top,viewport:innerHeight,position:getComputedStyle(footer).position};
     const block=document.createElement('div');block.style.height='1250px';
     document.querySelector('#start').append(block);
     return {...old,afterTop:footer.getBoundingClientRect().top,contentBottom:block.getBoundingClientRect().bottom};
   });
   assert.equal(outcome.position,'static');
   assert.ok(outcome.bottom>=outcome.viewport-4,JSON.stringify(outcome));
   assert.ok(outcome.afterTop>=outcome.contentBottom-2,JSON.stringify(outcome));
   console.log('Intro y pie',mobile?'celular':'PC',JSON.stringify(outcome));
 }
 const {p}=await isolated('operador',true);
 await p.emulateMedia({reducedMotion:'reduce'});
 await p.goto(origin);
 await p.fill('#hub-email','operador@example.test');await p.fill('#hub-password','ficticia');
 await p.press('#hub-password','Enter');
 await p.click('a[href="#dalbucidex"]');
 const f=p.frameLocator('iframe:visible');
 await f.locator('#programa').waitFor();
 assert.equal(await f.locator('#mam-intro').count(),0);
 const {p:direct}=await isolated('sin',true);
 await direct.goto(origin+'cidex/index.html');
 await direct.getByText(/Entrá desde DalbuTrack/).waitFor();
 assert.equal(await direct.locator('#mam-intro').count(),0);
 assert.deepEqual(errors,[]);
}else if(process.argv.includes('--menus')){
 await check('admin','dalbu_real_autorizar_inicio',grant);
 for(const mobile of [false,true]){
   const {f,ctx}=await login('operador',mobile);
   await f.locator('#mam-intro').waitFor({state:'detached',timeout:6500});
   const dlg=f.locator('#cid-picker[open]');
   await f.locator('#fecha-inicio+.cid-picker-trigger').click();
   await dlg.getByRole('button',{name:'Mes anterior'}).click();
   const choice=dlg.locator('.cid-picker-grid button').first();
   const isoBefore=await f.locator('#fecha-inicio').inputValue();
   assert.ok(await dlg.evaluate(e=>e.getBoundingClientRect().width<innerWidth));
   await choice.click();
   assert.notEqual(await f.locator('#fecha-inicio').inputValue(),isoBefore);
   assert.equal(await f.locator('#fijar-fecha').isEnabled(),true);
   await f.getByRole('button',{name:'Cuaderno',exact:true}).click();
   await f.locator('.dt-journal button[name=new]').click();
   await f.locator('.dt-journal input[name=fecha]+.cid-picker-trigger').click();
   await dlg.locator('.cid-picker-today').click();
   assert.match(await f.locator('.dt-journal input[name=fecha]').inputValue(),/^\d{4}-\d{2}-\d{2}$/);
   await f.locator('.dt-journal button[name=cancel]').click();
   await f.locator('.dt-journal button[name=close]').click();
   await f.locator('#start-data').click();
   await f.locator('#hour+.cid-picker-trigger').click();
   await dlg.getByLabel('Hora',{exact:true}).fill('9');
   await dlg.getByLabel('Minutos',{exact:true}).fill('25');
   await dlg.getByRole('button',{name:'Usar hora'}).click();
   assert.equal(await f.locator('#hour').inputValue(),'09:25');
   await ctx.close();
   const sheet=await login('operador',mobile);
   await sheet.f.locator('#mam-intro').waitFor({state:'detached',timeout:6500});
   await sheet.f.locator('#start-table').click();
   await sheet.f.locator('#round-filter+.cid-picker-trigger').click();
   const rounds=sheet.f.locator('#cid-picker[open] .cid-picker-list button');
   assert.ok(await rounds.count()>=2);
   await rounds.nth(1).click();
   assert.notEqual(await sheet.f.locator('#round-filter').inputValue(),'');
   await sheet.ctx.close();
   console.log('Menús adaptados: fecha, hora, cuaderno y filtro ('+(mobile?'móvil':'PC')+')');
 }
 assert.deepEqual(errors,[]);
}else if(process.argv.includes('--catalogo')){
 const pc=await login('admin');
 const cel=await login('admin',true);
 for(const [device,nombre] of [[pc,'Producto ficticio A'],[cel,'Producto ficticio B']]){
   await device.f.getByRole('button',{name:'Tratamientos Agregar un insecticida o testigo'}).click();
   await device.f.getByLabel('Nombre del tratamiento').fill(nombre);
   await device.f.getByRole('button',{name:'Guardar tratamiento'}).click();
   await device.f.getByText('Guardado. Ya aparece en Toma de datos.').waitFor();
   await device.f.locator('#cidex-catalog-list').getByText(nombre,{exact:true}).waitFor();
   await device.f.locator('#cidex-catalog-close').click();
 }
 assert.equal(await check('admin','dalbu_cidex_agregar_tratamiento',{p_nombre:' producto ficticio a '}),'Producto ficticio A');
 assert.deepEqual(await check('lector','dalbu_cidex_catalogo'),[{nombre:'Producto ficticio A'},{nombre:'Producto ficticio B'}]);
 assert.deepEqual(await check('lector','dalbu_cidex_lecturas'),[]);
 const consulta=await login('lector',true);
 assert.equal(await consulta.f.locator('#cidex-open-catalog').isVisible(),false);
 const operador=await login('operador',true);
 const f=operador.f;
 await f.locator('#start-data').click();
 await f.locator('#day').fill('1');await f.locator('#hour').fill('09:00');
 await f.locator('#next').click();
 await f.locator('#treatments').getByRole('button',{name:/Producto ficticio A/}).click();
 assert.equal(await f.locator('#treatments button').count(),2);
 await f.locator('#pots button').first().click();
 await f.locator('[data-count-field=alive][data-count-value="3"]').click();
 await f.locator('[data-count-field=on][data-count-value="2"]').click();
 await f.locator('#save').click();
 await f.getByText(/Ahora: maceta 2/).first().waitFor({timeout:8000});
 assert.deepEqual((await check('lector','dalbu_cidex_lecturas')).map(r=>r.tratamiento),['Producto ficticio A']);
 await deny('operador','dalbu_cidex_editar_tratamiento',{p_clave:'producto ficticio a',p_revision:1,p_etiqueta:'Cambio no permitido',p_archivado:null});
 const pf=pc.f;
 await pf.locator('#cidex-open-catalog').click();
 const tratamiento=pf.locator('#cidex-catalog-list li').filter({hasText:'Producto ficticio A'});
 await tratamiento.getByRole('button',{name:'Modificar'}).click();
 await pf.getByLabel('Nombre del tratamiento').fill('Nombre actualizado');
 await pf.getByRole('button',{name:'Guardar nombre'}).click();
 await pf.getByText('Nombre modificado.',{exact:true}).waitFor();
 await pf.locator('#cidex-catalog-list li').filter({hasText:'Nombre actualizado'}).getByRole('button',{name:'Quitar'}).click();
 await pf.getByText('Tratamiento archivado. Sus lecturas se conservan.',{exact:true}).waitFor();
 const archived=(await check('lector','dalbu_cidex_catalogo_v2')).find(t=>t.clave==='producto ficticio a');
 assert.equal(archived.etiqueta,'Nombre actualizado'); assert.equal(archived.archivado,true);
 assert.equal((await rpc('carga','dalbu_cidex_guardar',{...row,p_tratamiento:'Producto ficticio A',p_maceta:3})).error?.code,'40001');
 assert.deepEqual((await check('lector','dalbu_cidex_lecturas')).map(r=>r.tratamiento),['Producto ficticio A']);
 await pf.locator('#cidex-catalog-list li').filter({hasText:'Nombre actualizado'}).getByRole('button',{name:'Restaurar'}).click();
 await pf.getByText('Tratamiento restaurado.',{exact:true}).waitFor();
 assert.equal((await check('lector','dalbu_cidex_catalogo_v2')).find(t=>t.clave==='producto ficticio a').archivado,false);
 assert.equal(errors.length,0,JSON.stringify(errors));
 console.log('Catálogo OK: alta PC/móvil, lectura sin permiso de alta, deduplicación y selector con cero lecturas.');
}else if(process.argv.includes('--interactivo')){
 const {p}=await login('operador',false,process.argv.includes('--croquis')?'infectivas':'dalbucidex');
 console.log('Vista con datos ficticios. Cerrá la pestaña para finalizar.');
 await p.waitForEvent('close',{timeout:0});
}else if(process.argv.includes('--sesion')){
 const {p,f,calls}=await login('operador',false,'dalbuseed');
 const back=async()=>{
   assert.equal(await f.locator('input[type=password]:visible').count(),0);
   await f.locator('#dalbu-volver-al-panel').click();
   await p.click('#hub-exit-trial button[value=salir]');
   await p.locator('#hub-home').waitFor();
 };
 await f.getByText(/Prueba habilitada/).waitFor();
 assert.equal(await f.getByText(/Prueba sin permiso/).count(),0);
 assert.equal(await f.locator('#tagoseed-login').isVisible(),false);
 await f.getByText(/Prueba habilitada/).click();
 await f.locator('body[data-en-vivo=si]').waitFor();
 // La cuenta de lectura abre un ensayo vacío. Sin inicio de VE no puede cargar.
 await f.locator('#seed-cal-grid').waitFor();
 await f.locator('.tabs [data-view=capture]').click();
 await f.locator('#seed-fijar-ve').waitFor();
 assert.match(await f.locator('#seed-fijar-aviso').innerText(),/Pedile a quien administra/);
 assert.equal(await f.locator('#seed-ir-a-ve').isVisible(),false);
 assert.equal(await f.locator('#seed-ronda-selectores').isVisible(),false);
 assert.equal(await f.locator('#round').isDisabled(),true);
 assert.equal(await f.locator('#product').inputValue(),'thiodicarb');
 assert.equal(await f.locator('#tagoseed-equipo').isVisible(),false);
 await back();
 await p.click('a[href="#infectivas"]');
 await f.locator('#view-locate').click();
 for(const s of ['block','row','group','plant'])await f.locator('#'+s).selectOption('1');
 await f.locator('#record-individual').click();
 await f.locator('#bacter-historial-titulo').waitFor();
 assert.ok(calls.includes('dalbu_bacter_plantas'));
 await back();
 await p.click('a[href="#dalbucidex"]');
 await f.locator('#local-open').waitFor();
 assert.ok(calls.includes('dalbu_cidex_lecturas'));
 await back();
 const session=await p.evaluate(()=>window.clientePrueba);
 assert.equal(session.logins,1);
 assert.ok(session.lecturas.length&&session.lecturas.every(id=>id==='11111111-0000-4000-9000-000000000001'));
 assert.deepEqual(errors,[]);
 console.log('OK · un cliente, una sesión, curasemillas autorizado, observaciones y Cidex');
}else if(process.argv.includes('--sin-red')){
 let {p,f,ctx,calls,switchRole}=await login('operador',true);
 const click=s=>f.locator(s).first().click();
 const read=()=>check('lector','dalbu_cidex_lecturas');
 const restart=async(role='operador')=>{
   await p.close();
   await ctx.setOffline(false);
   switchRole(role);
   p=await ctx.newPage();p.setDefaultTimeout(18000);
   p.on('pageerror',e=>errors.push(e.message));
   p.on('dialog',dialog=>dialog.accept());
   f=p.frameLocator('iframe:visible');
   await p.goto(origin);
   await p.fill('#hub-email',role+'@example.test');
   await p.fill('#hub-password','ficticia');
   await p.press('#hub-password','Enter');
   await p.click('a[href="#dalbucidex"]');
   await f.locator('#local-open').filter({hasText:role==='operador'?'(1)':'(0)'}).waitFor();
   await click('#local-open');
 };
 await f.locator('#local-open').waitFor();
 await ctx.setOffline(true);
 await f.locator('#conexion').filter({hasText:'Sin conexión'}).waitFor();
 await click('#start-data');
 await f.locator('#day').fill('1');await f.locator('#hour').fill('09:00');
 await click('#next');await click('#treatments button');await click('#pots button');
 await click('[data-count-field=alive][data-count-value="3"]');
 await click('#obs-tools summary');
 await f.locator('#nota').fill('Borrador ficticio persistente');
 const png=await p.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]);
 await f.locator('#obs-photo-file').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await f.locator('#obs-photo-preview').waitFor();
 await click('#local-draft');
 await f.locator('#local-notice').filter({hasText:'Borrador'}).waitFor();
 assert.equal((await read()).length,1);
 await restart('carga');
 assert.equal(await f.locator('#local-list li').count(),0);
 await restart();
 await click('#local-list button:has-text("Retomar")');
 assert.equal(await f.locator('#nota').inputValue(),'Borrador ficticio persistente');
 assert.ok(await f.locator('#obs-photo-preview').isVisible());
 await ctx.setOffline(true);
 await click('[data-count-field=on][data-count-value="2"]');
 await f.locator('#save').filter({hasText:'Dejar pendiente'}).click();
 await f.locator('#msg').filter({hasText:'Sin confirmar'}).waitFor({state:'attached'});
 assert.equal((await read()).length,1);
 assert.equal(calls.filter(n=>n==='dalbu_cidex_enviar').length,0);
 await restart();
 assert.equal((await read()).length,1);
 loseReply=true;
 await click('#local-list button:has-text("Enviar y verificar")');
 await f.locator('#local-status').filter({hasText:'Sin confirmación'}).waitFor();
 assert.equal((await read()).length,2);
 await click('#local-list button:has-text("Enviar y verificar")');
 await f.locator('#local-status').filter({hasText:'Guardado'}).waitFor();
 assert.equal(await f.locator('#local-list li').count(),0);
 const rows=await read();assert.equal(rows.length,2);
 const r=rows.find(x=>x.maceta===1);
 assert.equal(r.revision,1);assert.equal(r.nota,'Borrador ficticio persistente');
 assert.ok((await check('lector','dalbu_cidex_foto',{p_id:r.id,p_revision:1})).startsWith('/9j/'));
 assert.deepEqual(errors,[]);
 console.log('OK · recuperación tras cerrar la pestaña, aislamiento entre cuentas y reintento sin duplicar');
 await click('#local-close');
 await click('#start-table');
 await click('button:visible:has-text("Modificar")');
 await ctx.setOffline(true);
 if(!await f.locator('#nota').isVisible())await click('#obs-tools summary');
 await f.locator('#nota').fill('Corrección sin conexión');
 await f.locator('#save').filter({hasText:'Dejar pendiente'}).click();
 await f.locator('#local-open').filter({hasText:'(1)'}).waitFor();
 await check('edicion','dalbu_cidex_guardar',{...row,p_id:r.id,p_revision:r.revision,p_maceta:1,p_nota:'Cambio más reciente'});
 await ctx.setOffline(false);
 await click('#local-open');
 await f.locator('#local-list').getByText(/Cambió la revisión/).waitFor();
 await click('#local-list button:has-text("Enviar y verificar")');
 await f.locator('#local-status').filter({hasText:'Conflicto'}).waitFor();
 assert.equal((await read()).find(x=>x.id===r.id).nota,'Cambio más reciente');
 assert.equal(await f.locator('#local-list li').count(),1);
 assert.deepEqual(errors,[]);
 console.log('OK · se conserva el pendiente y no se pisa una corrección de otra cuenta');
}else if(process.argv.includes('--croquis')){
 const {p,f}=await login('operador',false,'infectivas');
 const click=s=>f.locator(s).click();
 await click('#view-locate');
 for(const sel of ['block','row','group','plant'])await f.locator('#'+sel).selectOption('1');
 await click('#record-individual');
 await click('#bacter-nuevo');
 await f.locator('#bacter-condicion').selectOption('sin_observaciones');
 await f.locator('#bacter-altura').fill('8');
 await f.locator('#bacter-nota').fill('Prueba de ficha');
 await f.locator('#bacter-fecha').fill(date.p_fecha);await click('#bacter-guardar');await p.waitForTimeout(750);console.log(await f.locator('#bacter-estado').innerText());
 await f.locator('#bacter-lista').getByText('Prueba de ficha').waitFor({timeout:6000});
 const bacterAntes=await f.locator('#bacter-lista').innerText();
 await click('#bacter-grafica .plot-edit');
 await f.locator('.plot-preview svg circle').first().waitFor();
 await verificarExportacion(p,f,'Dalbubacter');
 assert.equal(await f.locator('#bacter-lista').innerText(),bacterAntes);
 if(process.env.PREVIEW_DIR)await p.screenshot({path:process.env.PREVIEW_DIR+'/ficha.png'});
 await f.locator('#view-locate').scrollIntoViewIfNeeded();
 if(process.env.PREVIEW_DIR)await p.screenshot({path:process.env.PREVIEW_DIR+'/croquis.png'});
 // Sin sesión previa ni datos de otro contexto. La entrada superior vuelve al gestor.
 const direct=await isolated('sin');
 const page=direct.p;
 await page.goto(origin+'dalbuseed/index.html',{waitUntil:'commit'});
 await page.waitForURL(origin+'#dalbuseed');
 await page.locator('#hub-login').waitFor({state:'visible'});
 assert.equal(await page.locator('#hub-module iframe').count(),0);
 // Dentro de un marco ajeno al gestor debe fallar la solicitud del cliente.
 await page.evaluate(()=>{
   const frame=document.createElement('iframe');
   frame.src='./dalbuseed/index.html';
   document.body.appendChild(frame);
 });
 await page.frameLocator('iframe').locator('#tagoseed-estado')
   .filter({hasText:'Ingresá desde DalbuTrack'}).waitFor({state:'attached'});
 for(const path of ['croquis-3d.html','cidex/index.html']){
   await page.goto(origin+path);
   await page.getByText(/Entrá desde DalbuTrack/).waitFor();
   assert.equal(await page.locator('#programa').isVisible(),false);
 }
 assert.deepEqual(direct.calls,[]);
 await page.goto(origin+'#dalbucidex');
 await page.fill('#hub-email','sin@example.test');
 await page.fill('#hub-password','ficticia');
 await page.press('#hub-password','Enter');
 await page.getByText(/todavía no tiene acceso/).waitFor();
 assert.equal(await page.locator('#hub-module iframe').count(),0);
 assert.ok(direct.calls.every(x=>['dalbuseed_es_admin','dalbu_real_acceso'].includes(x)));
 console.log('Croquis y accesos directos OK');assert.deepEqual(errors,[]);
}else{
 await check('admin','dalbu_real_autorizar_inicio',grant);
 const [{p,f},mobile]=await Promise.all([login('operador'),login('lector',true)]);
 const click=s=>f.locator(s).first().click({timeout:4500});
 const shot=async(page,name)=>{if(process.env.PREVIEW_DIR)await page.screenshot({path:process.env.PREVIEW_DIR+'/'+name+'.png'})};
 await mobile.f.locator('#start-table').click();
 assert.equal(await mobile.f.locator('#start-data').isDisabled(),true);
 await f.locator('#fecha-inicio').fill('2025-01-01');
 await click('#fijar-fecha');
 await f.locator('#fijar-fecha').waitFor({state:'hidden'});
 assert.equal((await check('operador','dalbu_real_inicio',{p_ensayo:cid}))[0].puede_fijar,false);
 await click('.dt-time button:has-text("Cuaderno")');
 await click('.dt-journal [name=new]');
 await f.locator('.dt-journal [name=fecha]').fill(date.p_fecha);
 await f.locator('.dt-journal [name=referencia]').fill('Nota ficticia');
 await f.getByRole('button',{name:'Guardar nota',exact:true}).click();
 await f.locator('.dt-journal li').waitFor({timeout:4000});
 await click('.dt-journal [name=close]');
 await click('#start-data');
 await f.locator('#day').fill('1');await f.locator('#hour').fill('09:00');
 await click('#next');await click('#treatments button');await click('#pots button');
 await click('[data-count-field=alive][data-count-value="3"]');
 await click('[data-count-field=on][data-count-value="2"]');
 if(!await f.locator('#nota').isVisible())await click('#obs-tools summary');await f.locator('#nota').fill('Prueba de sincronía');
 const image=await p.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=800;
   canvas.getContext('2d').fillRect(5,5,100,100);
   return canvas.toDataURL().split(',')[1];
 });
 await f.locator('#obs-photo-file').setInputFiles({name:'prueba.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')});
 await f.locator('#obs-photo-preview').waitFor();
 assert.equal(await f.locator('#obs-photo-preview').evaluate(async img=>{await img.decode();return img.naturalWidth}),1200);
 await click('#dalbu-volver-al-panel');
 assert.match(await p.innerText('#hub-exit-note'),/sin guardar/);
 await p.click('button[value=quedar]');
 await shot(p,'captura');
 await click('#save');
 await f.getByText(/Ahora: maceta 2/).first().waitFor({timeout:5000});
 const t=confirmed;
 await mobile.f.getByText('Prueba de sincronía',{exact:false}).first().waitFor({state:'attached',timeout:12000});
 console.log('Actualización móvil',Date.now()-t);
 await shot(mobile.p,'movil');
 await mobile.ctx.setOffline(true);
 await click('#pot-release');await click('#capture-finish');await click('#round-review-finish');await click('#start-table');
 await click('button:visible:has-text("Modificar")');
 if(!await f.locator('#nota').isVisible())await click('#obs-tools summary');await f.locator('#nota').fill('Corrección ficticia');
 await click('#save');
 await f.locator('#saved').waitFor();
 await mobile.ctx.setOffline(false);
 await mobile.f.getByText('Corrección ficticia',{exact:false}).first().waitFor({state:'attached',timeout:12000});
 await f.locator('#stats-plot svg').first().waitFor({state:'attached',timeout:4500});
 const cidAntes=await check('lector','dalbu_cidex_lecturas');
 await click('#stats-plot .plot-edit');
 await f.locator('.plot-preview svg circle').first().waitFor();
 await verificarExportacion(p,f,'DalbuCidex');
 assert.deepEqual(await check('lector','dalbu_cidex_lecturas'),cidAntes);
 await f.locator('#rows').evaluate(e=>e.scrollIntoView({block:'center'}));await shot(p,'planilla');
 await mobile.f.locator('button:visible:has-text("Ver ficha")').first().click();
 await mobile.f.getByText('Consultar foto',{exact:true}).click();
 await mobile.f.locator('.reading-photo').waitFor({timeout:5000});
 console.log('Foto consultada desde otra sesión después de corregir');
 await click('button:visible:has-text("Archivar")');
 await f.locator('#rows tr').nth(1).waitFor({state:'detached',timeout:6000});
 assert.equal((await check('lector','dalbu_cidex_lecturas')).length,1);
 console.log('UI OK');assert.deepEqual(errors,[]);
}}finally{await browser.close();await db.close()}
