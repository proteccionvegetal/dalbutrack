import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const origin='http://127.0.0.1:43578/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']});
const mock=()=>{
 const user={id:'aaaa0000-0000-4000-8000-000000000000',email:'prueba@example.test'};
 const ensayo=(n,nombre,producto)=>({id:'11111111-0000-4000-9000-00000000000'+n,nombre,producto});
 const filas=[ensayo(1,'Prueba A','thiodicarb'),ensayo(2,'Prueba B','tiametoxam'),ensayo(3,'Prueba C','imidacloprid')];
 let logins=0,lecturas=[], configured=null, revision=1;
 window.pruebaSeed={get logins(){return logins},lecturas};
 window.supabase={createClient(){
  if(window!==parent)throw Error('Hub session required');
  const integrantes=[{ensayo_id:filas[0].id,rol:'lectura'},{ensayo_id:filas[1].id,rol:'lectura',puede_calendario:true}];
  return {
   auth:{onAuthStateChange(){},signInWithPassword:async()=>{logins++;return {data:{user}}},getUser:async()=>({data:{user}})},
   rpc:(name,args)=>{if(name==='dalbuseed_guardar'){if(args.p_ensayo!==filas[1].id||!args.p_estado.dates.VE)throw Error('VE not saved');configured=args.p_estado;return {data:++revision};}return {data:name==='dalbuseed_es_admin'?false:[]};},
   channel:()=>({on(){return this},subscribe(){}}),removeChannel:async()=>{},
   from(table){let id;return {
    select(){return this},not(){return this},eq(k,v){id=v;return this},
    then(resolve){resolve({data:table==='dalbuseed_integrantes'&&id===user.id?integrantes:[]})},
    limit(){return {data:integrantes.slice(0,1)}},
    order(){return {data:filas}},
    maybeSingle(){lecturas.push(id);assertAuthorized(id);return {data:id===filas[0].id?{revision:1,estado:{protocol2:true,plan:{},dates:{VE:'2026-12-21T09:00'},rows:{}}}:{revision,estado:configured||{}}}}
   }}
  };
  function assertAuthorized(id){if(!integrantes.some(x=>x.ensayo_id===id))throw Error('Unassigned trial')}
 }};
};
try{
 for(const isMobile of [false,true]){
  const ctx=await browser.newContext({serviceWorkers:'block',isMobile,hasTouch:isMobile,viewport:isMobile?{width:390,height:844}:{width:1366,height:900}});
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
  await f.locator('.tabs [data-view=setup]').click();
  assert.equal(await f.locator('#save-date').isDisabled(),true);
  await f.getByRole('button',{name:'Cambiar de ensayo'}).click();
  await opciones.nth(1).waitFor();
  assert.equal(await opciones.first().isDisabled(),true);
  await f.getByRole('button',{name:'Cerrar',exact:true}).click();
  assert.equal(await f.locator('#product').inputValue(),'thiodicarb');
  await f.getByRole('button',{name:'Cambiar de ensayo'}).click();
  await opciones.nth(1).click();
  await f.locator('#dalbuseed-actual').filter({hasText:'Prueba B'}).waitFor();
  assert.equal(await f.locator('#product').inputValue(),'tiametoxam');
  await f.locator('.tabs [data-view=setup]').click();
  assert.equal(await f.locator('#save-date').isDisabled(),false);
  await f.locator('.tabs [data-view=capture]').click();
  await f.getByRole('heading',{name:'Primero fijá el inicio de VE'}).waitFor();
  assert.equal(await f.locator('#seed-panel-carga').isVisible(),false);
  await f.getByRole('button',{name:'Fijar fecha y hora de VE'}).click();
  assert.equal(await f.locator('#config-stage').isDisabled(),true);
  assert.equal(await f.locator('#config-stage').inputValue(),'VE');
  const menu=f.locator('#cid-picker[open]');
  await f.locator('#start-date+.cid-picker-trigger').click();
  await menu.locator('.cid-picker-today').click();
  await menu.getByLabel('Hora',{exact:true}).fill('19');
  await menu.getByLabel('Minutos',{exact:true}).fill('5');
  await menu.getByRole('button',{name:'Usar hora'}).click();
  await f.locator('#save-date').click();
  await f.getByText('Fecha de inicio guardada.').waitFor();
  assert.match(await f.locator('#seed-inicios [data-estado=VE]').innerText(),/VE · /);
  for(const [i,stage] of ['V1','V2','V3'].entries()){
    await f.locator('.tabs [data-view=capture]').click();
    await f.locator('#stage button').filter({hasText:stage}).click();
    await f.getByRole('heading',{name:'Primero fijá el inicio de '+stage}).waitFor();
    assert.equal(await f.locator('#seed-panel-carga').isVisible(),false);
    await f.getByRole('button',{name:'Fijar fecha y hora de '+stage}).click();
    assert.equal(await f.locator('#config-stage').inputValue(),stage);
    const day=f.locator('#seed-cal-grid button').nth(i+1);
    const iso=await day.getAttribute('data-dia');await day.click();
    await menu.getByLabel('Hora',{exact:true}).fill('13');
    await menu.getByLabel('Minutos',{exact:true}).fill('0');
    await menu.getByRole('button',{name:'Usar hora'}).click();
    assert.equal(await f.locator('#start-date').inputValue(),iso+'T13:00');
    await f.locator('#save-date').click();
    await f.getByText('Fecha de inicio guardada.').waitFor();
    assert.match(await f.locator('#seed-cal-grid button[data-dia="'+iso+'"]').innerText(),new RegExp(stage));
    await f.locator('.tabs [data-view=capture]').click();
    await f.locator('#seed-panel-carga').waitFor();
    assert.match(await f.locator('#round+.cid-picker-trigger').innerText(),/ · .*\//);
  }
  await f.locator('#stage button').filter({hasText:'VE'}).click();

  await f.locator('.tabs [data-view=capture]').click();
  await f.locator('#round+.cid-picker-trigger').click();
  const rounds=f.locator('#round+.cid-picker-trigger+.seed-inline-picker');
  await rounds.locator('.seed-inline-track').waitFor();
  assert.equal(await rounds.locator('.seed-inline-options').evaluate(e=>e.scrollHeight>e.clientHeight),true);
  await rounds.getByRole('button',{name:/Día 1 · \+4 h/}).click();
  await menu.waitFor({state:'detached'});
  assert.equal(await f.locator('#round').inputValue(),'4');
  await f.locator('#round+.cid-picker-trigger').click();
  await rounds.getByRole('button',{name:/Día 1 · \+2 h/}).click();
  await menu.waitFor({state:'detached'});
  assert.equal(await f.locator('#round').inputValue(),'2');
  await f.locator('.tabs [data-view=setup]').click();
  await f.locator('#config-stage+.cid-picker-trigger').click();
  await f.locator('#config-stage+.cid-picker-trigger+.seed-inline-picker').getByRole('button',{name:'V1',exact:true}).click();
  await menu.waitFor({state:'detached'});
  assert.equal(await f.locator('#config-stage').inputValue(),'V1');
  await f.locator('#start-date+.cid-picker-trigger').click();
  await menu.locator('.cid-picker-today').click();
  await menu.getByLabel('Hora',{exact:true}).fill('19');
  await menu.getByLabel('Minutos',{exact:true}).fill('5');
  await menu.getByRole('button',{name:'Usar hora'}).click();
  await menu.waitFor({state:'detached'});
  assert.match(await f.locator('#start-date').inputValue(),/T19:05$/);

  await f.getByRole('button',{name:'Cambiar de ensayo'}).click();
  await opciones.first().click();
  await f.locator('#dalbuseed-actual').filter({hasText:'Prueba A'}).waitFor();
  assert.equal(await p.evaluate(()=>pruebaSeed.logins),1);
  assert.deepEqual(await p.evaluate(()=>pruebaSeed.lecturas.map(id=>id.at(-1)).filter((x,i,a)=>!i||x!==a[i-1])),['1','2','1']);
  await f.locator('.tabs [data-view=capture]').click();
  await f.getByRole('button',{name:'Viva en planta',exact:true}).click();
  await f.getByRole('button',{name:'Débil',exact:true}).click();
  assert.match(await f.locator('#pots button').nth(0).getAttribute('aria-label'),/Viva en planta · débil/);
  await f.getByRole('button',{name:'Viva fuera de planta',exact:true}).click();
  await f.getByRole('button',{name:'Débil',exact:true}).click();
  assert.match(await f.locator('#pots button').nth(1).getAttribute('aria-label'),/Viva fuera de planta · débil/);
  await f.getByRole('button',{name:'Viva en planta',exact:true}).click();
  await f.getByRole('button',{name:'Sin marcar débil',exact:true}).click();
  assert.match(await f.locator('#pots button').nth(2).getAttribute('aria-label'),/Viva en planta$/);
  await f.getByRole('button',{name:'Muerta',exact:true}).click();
  assert.match(await f.locator('#pots button').nth(3).getAttribute('aria-label'),/Muerta$/);
  assert.equal(await f.locator('#seed-condicion').isVisible(),false);
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log('OK DalbuSeed: '+(isMobile?'móvil':'PC')+'; dos accesos, cambio y exclusión del no autorizado');
 }
}finally{await browser.close()}
