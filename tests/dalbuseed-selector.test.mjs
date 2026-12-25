import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const origin='http://127.0.0.1:43578/';
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),headless:true,args:['--disable-background-networking']});
const mock=()=>{
 const user={id:'aaaa0000-0000-4000-8000-000000000000',email:'prueba@example.test'};
 const ensayo=(n,nombre,producto)=>({id:'11111111-0000-4000-9000-00000000000'+n,nombre,producto});
 const filas=[ensayo(1,'Prueba A','thiodicarb'),ensayo(2,'Prueba B','tiametoxam'),ensayo(3,'Prueba C','imidacloprid')];
 let logins=0,lecturas=[], configured=null, revision=1;
 window.pruebaSeed={get logins(){return logins},lecturas};
 window.supabase={createClient(){
  if(window!==parent)throw Error('Hub session required');
  const sample=(h,g,n,state)=>({p:'thiodicarb',s:'VE',h,d:1,g,n,state,at:'2026-12-21T13:00:00Z',user:'Prueba',note:''});const sampleRows=Object.fromEntries([sample(2,'testigo',1,'muerta'),sample(2,'baja',1,'viva_planta'),sample(4,'alta',2,'debil_planta')].map(x=>[[x.p,x.s,x.h,x.g,x.n].join('|'),x]));
  const integrantes=[{ensayo_id:filas[0].id,rol:'lectura',puede_cargar:true},{ensayo_id:filas[1].id,rol:'lectura',puede_calendario:true}];
  return {
   auth:{onAuthStateChange(){},signInWithPassword:async()=>{logins++;return {data:{user}}},getUser:async()=>({data:{user}})},
   rpc:(name,args)=>{if(name==='dalbuseed_guardar'){if(args.p_ensayo!==filas[1].id||!args.p_estado.dates.VE)throw Error('VE not saved');configured=args.p_estado;return {data:++revision};}return {data:name==='dalbuseed_es_admin'?false:[]};},
   channel:()=>({on(){return this},subscribe(){}}),removeChannel:async()=>{},
   from(table){let id;return {
    select(){return this},not(){return this},eq(k,v){id=v;return this},
    then(resolve){resolve({data:table==='dalbuseed_integrantes'&&id===user.id?integrantes:[]})},
    limit(){return {data:integrantes.slice(0,1)}},
    order(){return {data:filas}},
    maybeSingle(){lecturas.push(id);assertAuthorized(id);return {data:id===filas[0].id?{revision:1,estado:{protocol2:true,plan:{},dates:{VE:'2026-12-21T09:00'},rows:sampleRows}}:{revision,estado:configured||{}}}}
   }}
  };
  function assertAuthorized(id){if(!integrantes.some(x=>x.ensayo_id===id))throw Error('Unassigned trial')}
 }};
};
try{
 for(const isMobile of [false,true]){
  const ctx=await browser.newContext({serviceWorkers:'block',isMobile,hasTouch:isMobile,viewport:isMobile?{width:360,height:640}:{width:1366,height:900}});
  const p=await ctx.newPage();p.setDefaultTimeout(12000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',async route=>{
   const url=route.request().url();if(!url.startsWith(origin))return route.abort();
   const path=new URL(url).pathname.slice(1).replace(/^dalbuseed\/$/,'dalbuseed/index.html')||'index.html';
   if(path==='vendor/supabase.js')return route.fulfill({contentType:'application/javascript',body:'('+mock.toString()+')()'});
   if(path==='perfil-hub.js')return route.fulfill({contentType:'application/javascript',body:''});
   if(path.includes('..')||!fs.existsSync(path)||!fs.statSync(path).isFile())return route.abort();
   return route.fulfill({path});
  });
  await p.goto(origin+'#dalbuseed',{waitUntil:'domcontentloaded'});
  await p.fill('#hub-email','prueba@example.test');await p.fill('#hub-password','ficticia');await p.press('#hub-password','Enter');
  const f=p.frameLocator('iframe:visible');
  assert.equal(await f.locator('#esp-entry').count(),0);
  assert.equal(await f.locator('#tagoseed-login').count(),0);
  await f.locator('#esp-intro[open]').waitFor();
  assert.equal(await f.locator('.esp-intro-word').textContent(),'DalbuSeed');
  assert.equal(await f.locator('.esp-intro-word').evaluate(el=>el.getBoundingClientRect().width<=innerWidth),true);
  const opciones=f.locator('#tagoseed-lista button');
  await opciones.first().waitFor();
  assert.deepEqual((await opciones.allTextContents()).map(x=>x.slice(0,8)),['Prueba A','Prueba B']);
  await opciones.first().click();
  await f.locator('#dalbuseed-actual').filter({hasText:'Prueba A'}).waitFor();
  assert.equal(await f.locator('#product').inputValue(),'thiodicarb');
  await f.locator('.tabs [data-view=capture]').click();await f.locator('#seed-comparar-toggle').click();
  const matrix=f.locator('#seed-comparar-carga');await matrix.waitFor();assert.deepEqual(await matrix.locator('.seed-comp-card h3').allTextContents(),['Testigo','Dosis baja','Dosis alta']);
  assert.equal(await matrix.locator('.seed-comp-pot').count(),45);assert.equal(await matrix.locator('.seed-comp-pot[data-status=dead]').count(),1);assert.equal(await matrix.locator('.seed-comp-pot[data-status=pending]').count(),43);
  await f.locator('#seed-round-next').click();assert.equal(await matrix.locator('.seed-comp-pot[data-status=retired]').count(),1);assert.equal(await matrix.locator('.seed-comp-pot[data-status=weak]').count(),1);assert.equal(await matrix.locator('.seed-comp-pot[data-status=retired].pot-done').count(),0);assert.equal(await matrix.locator('.seed-comp-pot[data-state=debil].pot-done').count(),1);assert.equal(await matrix.locator('.seed-comp-pot[data-status=pending].pot-done').count(),0);
  assert.equal(await matrix.locator('.seed-comp-pot').first().evaluate(el=>getComputedStyle(el).borderRadius),'50%');

  if(process.env.PREVIEW_DIR)await p.screenshot({path:process.env.PREVIEW_DIR+'/comparacion-normal-'+(isMobile?'mobile':'desktop')+'.png'});
  async function exportPNG(action,theme,type){
   await action.click();const dlg=f.locator('dialog[aria-label="Exportar imagen PNG"][open]');await dlg.waitFor();await dlg.locator('input[value="'+theme+'"]').check();
   const pending=p.waitForEvent('download',{timeout:90000});await dlg.getByRole('button',{name:'Descargar',exact:true}).click();const dl=await pending,bytes=fs.readFileSync(await dl.path());assert.equal(bytes.subarray(1,4).toString(),'PNG');assert.ok(bytes.readUInt32BE(16)>1200);await dlg.waitFor({state:'hidden'});
   if(process.env.PREVIEW_DIR)fs.writeFileSync(process.env.PREVIEW_DIR+'/normal-'+type+'-'+theme+'-'+(isMobile?'mobile':'desktop')+'.png',bytes);
  }
  await exportPNG(matrix.getByRole('button',{name:'Descargar PNG',exact:true}),'dark','macetas');await exportPNG(matrix.getByRole('button',{name:'Descargar PNG',exact:true}),'light','macetas');
  await f.locator('.tabs [data-view=ledger]').click();assert.equal(await f.locator('#rows tr').count(),3);assert.equal(await f.locator('#seed-comparar-ledger').count(),0);
  await f.locator('#seed-ledger-next').click();assert.equal(await f.locator('#rows tr').count(),2);assert.equal(await f.locator('[data-ledger-state=dead]').count(),1);
  await f.locator('#seed-ledger-next').click();assert.equal(await f.locator('#rows tr').count(),1);assert.equal(await f.locator('[data-ledger-state=weak]').count(),1);
  await f.locator('#seed-ledger-treatment').selectOption('testigo');assert.equal(await f.locator('#rows tr').count(),0);
  await f.locator('#seed-ledger-treatment').selectOption('todos');await f.locator('#seed-ledger-round').selectOption('todos');
  if(process.env.PREVIEW_DIR)await p.screenshot({path:process.env.PREVIEW_DIR+'/planilla-normal-'+(isMobile?'mobile':'desktop')+'.png'});
  await exportPNG(f.locator('#seed-planilla-png'),'dark','planilla');await exportPNG(f.locator('#seed-planilla-png'),'light','planilla');

  await f.locator('.tabs [data-view=capture]').click();assert.equal(await f.locator('#round').inputValue(),'VE|4');await f.locator('#seed-comparar-toggle').click();assert.equal(await f.locator('#seed-panel-carga').isVisible(),true);
  await f.locator('#seed-round-prev').click();
  await f.locator('.tabs [data-view=setup]').click();
  assert.equal(await f.locator('#save-date').isDisabled(),true);
  assert.equal(await f.locator('#seed-reloj-abrir').isDisabled(),true);
  await f.getByRole('button',{name:'Cambiar de ensayo'}).click();
  await opciones.nth(1).waitFor();
  assert.equal(await opciones.first().isDisabled(),true);
  await f.getByRole('button',{name:'Cerrar',exact:true}).click();
  assert.equal(await f.locator('#product').inputValue(),'thiodicarb');
  await f.getByRole('button',{name:'Cambiar de ensayo'}).click();
  await opciones.nth(1).click();
  await f.locator('#dalbuseed-actual').filter({hasText:'Prueba B'}).waitFor();
  assert.equal(await f.locator('#product').inputValue(),'tiametoxam');
  assert.equal(await f.locator('.tabs button').first().getAttribute('data-view'),'home');await f.locator('[data-home-view=setup]').click();
  await f.locator('#setup').waitFor();
  if(!isMobile){const calendar=await f.locator('#setup').evaluate(el=>({w:el.clientWidth,viewport:innerWidth}));assert.ok(calendar.w>=calendar.viewport*.87,JSON.stringify(calendar));}

  assert.equal(await f.locator('#save-date').isDisabled(),true);
  const screen=await f.locator('#save-date').evaluate(b=>({bottom:b.getBoundingClientRect().bottom,viewport:innerHeight,scroll:scrollY}));
  assert.ok(screen.bottom<=screen.viewport+2,JSON.stringify(screen));
  await f.locator('.tabs [data-view=capture]').click();
  await f.getByRole('heading',{name:'Primero fijá el inicio de VE'}).waitFor();
  assert.equal(await f.locator('#seed-panel-carga').isVisible(),false);
  await f.getByRole('button',{name:'Fijar fecha y hora de VE'}).click();
  assert.equal(await f.locator('#config-stage').isDisabled(),true);
  assert.equal(await f.locator('#config-stage').inputValue(),'VE');
  const menu=f.locator('#cid-picker[open]');
  async function pickHour(h,m){
    await f.locator('#seed-reloj-abrir').click();
    await f.locator('#seed-reloj-cara button[data-valor="'+h+'"]').click();
    await f.locator('#seed-reloj-cara button[data-valor="'+m+'"]').click();
    await f.locator('#seed-reloj-ok').click();
  }
  await f.locator('#seed-cal-grid button').first().click();
  await pickHour(19,5);
  assert.equal(await menu.count(),0);
  await f.locator('#save-date').click();
  await f.getByText('Fecha de inicio guardada.').waitFor();
  assert.match(await f.locator('#seed-inicios [data-estado=VE]').innerText(),/VE\s+Inicio:/);
  for(const [i,stage] of ['V1','V2','V3'].entries()){
    await f.locator('.tabs [data-view=capture]').click();
    await f.locator('#stage button').filter({hasText:stage}).click();
    await f.getByRole('heading',{name:'Primero fijá el inicio de '+stage}).waitFor();
    assert.equal(await f.locator('#seed-panel-carga').isVisible(),false);
    await f.getByRole('button',{name:'Fijar fecha y hora de '+stage}).click();
    assert.equal(await f.locator('#config-stage').inputValue(),stage);
    const day=f.locator('#seed-cal-grid button').nth(i+1);
    const iso=await day.getAttribute('data-dia');await day.click();
    await pickHour(13,0);
    assert.equal(await menu.count(),0);
    assert.equal(await f.locator('#start-date').inputValue(),iso+'T13:00');
    await f.locator('#save-date').click();
    await f.getByText('Fecha de inicio guardada.').waitFor();
    assert.match(await f.locator('#seed-cal-grid button[data-dia="'+iso+'"]').innerText(),new RegExp(stage));
    await f.locator('#seed-seguir-carga').click();
    await f.locator('#seed-panel-carga').waitFor();
    assert.match(await f.locator('#seed-round-time').innerText(),/\//);
  }
  await f.locator('#stage button').filter({hasText:'V2'}).click();
  assert.equal(await f.locator('#round').inputValue(),'V2|24');
  assert.match(await f.locator('#stage button[aria-pressed=true]').innerText(),/V2/);
  await f.locator('.tabs [data-view=setup]').click();
  assert.match(await f.locator('#seed-fin-repeticion').innerText(),/Fin previsto.*\d{2}\/\d{2}/);
  assert.equal(await f.locator('#seed-inicios button[data-estado]').count(),4);
   for(const stage of ['VE','V1','V2','V3']){
    const summary=await f.locator('#seed-inicios button[data-estado="'+stage+'"]').innerText();
    assert.match(summary,/Inicio:/);assert.match(summary,/Fin:/);assert.match(summary,/rondas con datos/);
   }
  assert.equal(await f.locator('#seed-cal-filtros button[aria-pressed=true]').innerText(),'Todos');
  await f.locator('#seed-cal-filtros').getByRole('button',{name:'V1',exact:true}).click();
  assert.equal(await f.locator('#seed-cal-grid [data-estadio=VE]').count(),0);
  await f.locator('#seed-cal-filtros').getByRole('button',{name:'Todos',exact:true}).click();
  assert.ok(await f.locator('#seed-cal-grid [data-estadio=VE]').count()>0);
  assert.ok(await f.locator('#seed-cal-grid [data-estadio=V1]').count()>0);
  await f.locator('.tabs [data-view=capture]').click();
  await f.locator('#stage button').filter({hasText:'VE'}).click();

  await f.locator('.tabs [data-view=capture]').click();
  assert.equal(await f.locator('#round+.cid-picker-trigger').count(),0);
  await f.locator('#seed-round-next').click();assert.equal(await f.locator('#round').inputValue(),'VE|4');
  await f.locator('#seed-round-prev').click();assert.equal(await f.locator('#round').inputValue(),'VE|2');
  await f.locator('.tabs [data-view=report]').click();assert.equal(await f.locator('#seed-historico-report-filters').isVisible(),true);await f.locator('#seed-report-next').click();assert.match(await f.locator('#seed-report-round-label').innerText(),/\+4 h/);await f.locator('#seed-report-prev').click();assert.match(await f.locator('#seed-report-round-label').innerText(),/\+2 h/);
  await f.locator('.tabs [data-view=setup]').click();
  await f.locator('#seed-inicios [data-estado=V1]').click();
  assert.equal(await f.locator('#config-stage').inputValue(),'V1');
  await pickHour(19,5);
  assert.match(await f.locator('#start-date').inputValue(),/T19:05$/);
  assert.equal(await f.locator('.seed-cal-advanced').evaluate(e=>e.open),false);

  await f.getByRole('button',{name:'Cambiar de ensayo'}).click();
  await opciones.first().click();
  await f.locator('#dalbuseed-actual').filter({hasText:'Prueba A'}).waitFor();
  assert.equal(await p.evaluate(()=>pruebaSeed.logins),1);
  assert.deepEqual(await p.evaluate(()=>pruebaSeed.lecturas.map(id=>id.at(-1)).filter((x,i,a)=>!i||x!==a[i-1])),['1','2','1']);
  await f.locator('.tabs [data-view=capture]').click();
  await f.locator('#groups button').filter({hasText:'Dosis alta'}).click();
  await f.locator('[data-answer=debil_planta]').click();
  assert.match(await f.locator('#pots button').nth(0).getAttribute('aria-label'),/Viva en planta · débil/);
  await f.locator('[data-answer=debil_fuera]').click();
  assert.match(await f.locator('#pots button').nth(1).getAttribute('aria-label'),/Viva fuera de planta · débil/);
  await f.getByRole('button',{name:'Viva en planta',exact:true}).click();
  assert.match(await f.locator('#pots button').nth(2).getAttribute('aria-label'),/Viva en planta$/);
  await f.getByRole('button',{name:'Muerta',exact:true}).click();
  assert.match(await f.locator('#pots button').nth(3).getAttribute('aria-label'),/Muerta$/);
  assert.equal(await f.locator('#seed-condicion').count(),0);
  assert.equal(await f.locator('[data-answer]').count(),5);
  assert.equal(await f.locator('html').evaluate(el=>el.scrollHeight<=innerHeight+1&&el.scrollWidth<=innerWidth+1),true);
  const size=await f.locator('main').evaluate(el=>({h:el.clientHeight,scroll:el.scrollHeight,body:innerHeight}));
  console.log('Capture layout',size);
  if(size.scroll>size.h+2) console.log(await f.locator('body').evaluate(el=>Object.fromEntries(['header','header .brand-row','.tabs','body>div.wrap','#tagoseed-estado','#esp-fullscreen-status','main','#capture','.round-panel','#stage','.selectors','#progress-box','#seed-panel-carga','.capture-head','#groups','#pots','#last','#weak-key','.capture-actions','.states','#batch-state','#save-status','footer'].map(k=>{const n=document.querySelector(k),r=n.getBoundingClientRect(),s=getComputedStyle(n);return [k,[Math.round(r.y),Math.round(r.height),s.marginTop,s.marginBottom,s.minHeight,s.flex]]}))));
  assert.ok(size.scroll<=size.h+2,JSON.stringify(size));
  await f.locator('#seed-carga-tabla').click();
  await f.locator('#seed-tabla-carga[open]').waitFor();
  if(!isMobile){const width=await f.locator('#seed-tabla-carga').evaluate(el=>el.getBoundingClientRect().width);assert.ok(width>=900,String(width));}

  // First four direct readings remain in draft; import/fill only the remaining pots.
  assert.equal(await f.locator('#seed-tabla-carga select').count(),15);
  assert.equal(await f.locator('#seed-tabla-carga select').nth(0).inputValue(),'debil_planta');
  assert.equal(await f.locator('#seed-tabla-carga select').nth(1).inputValue(),'debil_fuera');
  for(let i=4;i<15;i++)await f.locator('#seed-tabla-carga select').nth(i).evaluate(el=>{el.value='viva_planta';el.dispatchEvent(new Event('change',{bubbles:true}));});
  await f.locator('#seed-tabla-carga').getByRole('button',{name:'Revisar y guardar'}).click();
  await f.locator('#batch-dialog[open]').waitFor();
  assert.equal(await f.locator('#batch-list li').count(),15);
  await f.locator('#batch-back').click();
  assert.equal(await f.locator('#save').isVisible(),true);
  const after=await f.locator('main').evaluate(el=>({h:el.clientHeight,scroll:el.scrollHeight}));
  console.log('Completed group layout',after);assert.ok(after.scroll<=after.h+2,JSON.stringify(after));
  await f.locator('.tabs [data-view=analisis]').click();
  await f.locator('.r-metodo summary').click();
  assert.match(await f.locator('.r-metodo').innerText(),/15 macetas/);
  await f.locator('.r-metodo summary').click();
  await f.locator('.r-codigo>summary').click();
  await f.locator('.r-fuente').filter({hasText:'abbott_pct <- function'}).waitFor();
  assert.equal(await f.locator('.r-fuente').textContent(),fs.readFileSync('dalbuseed/Espomero.R','utf8'));
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log('OK DalbuSeed: '+(isMobile?'móvil':'PC')+'; dos accesos, cambio y exclusión del no autorizado');
 }
}finally{await browser.close()}
