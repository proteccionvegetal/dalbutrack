import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const origin='http://127.0.0.1:43579/';
const probarSupervivencia=process.argv.includes('--supervivencia');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']});
const mock=()=>{
 const user={id:'aaaa0000-0000-4000-8000-000000000000',email:'prueba@example.test'};
 const ensayo=(n,nombre,producto)=>({id:'11111111-0000-4000-9000-00000000000'+n,nombre,producto});
 const filas=[ensayo(1,'Prueba A','thiodicarb'),ensayo(2,'Prueba B','tiametoxam'),ensayo(3,'Prueba C','imidacloprid')];
 let logins=0,lecturas=[], configured=null, revision=1, cambio;
 const rows={};for(const g of ['testigo','alta','baja'])for(let n=1;n<=15;n++){
 const r={p:'thiodicarb',s:'VE',h:2,d:1,g,n,state:n<=({testigo:2,alta:9,baja:0}[g])?'muerta':'viva_planta',at:'2026-12-21T14:00:00Z'};
 rows[['thiodicarb','VE',2,g,n].join('|')]=r;
 }
 window.pruebaSeed={get logins(){return logins},lecturas, corregir(){rows["thiodicarb|VE|2|alta|9"].state="viva_planta";revision++;cambio({eventType:"UPDATE"});}};
 window.supabase={createClient(){
  if(window!==parent)throw Error('Hub session required');
  const integrantes=[{ensayo_id:filas[0].id,rol:'lectura'},{ensayo_id:filas[1].id,rol:'lectura',puede_calendario:true}];
  return {
   auth:{onAuthStateChange(){},signInWithPassword:async()=>{logins++;return {data:{user}}},getUser:async()=>({data:{user}})},
   rpc:(name,args)=>{if(name==='dalbuseed_guardar'){if(args.p_ensayo!==filas[1].id||!args.p_estado.dates.VE)throw Error('VE not saved');configured=args.p_estado;return {data:++revision};}return {data:name==='dalbuseed_es_admin'?false:[]};},
   channel:()=>({on(_a,_b,fn){cambio=fn;return this},subscribe(){}}),removeChannel:async()=>{},
   from(table){let id;return {
    select(){return this},not(){return this},eq(k,v){id=v;return this},
    then(resolve){resolve({data:table==='dalbuseed_integrantes'&&id===user.id?integrantes:[]})},
    limit(){return {data:integrantes.slice(0,1)}},
    order(){return {data:filas}},
    maybeSingle(){lecturas.push(id);assertAuthorized(id);return {data:id===filas[0].id?{revision,estado:{protocol2:true,plan:{},dates:{VE:'2026-12-21T09:00'},rows}}:{revision,estado:configured||{}}}}
   }}
  };
  function assertAuthorized(id){if(!integrantes.some(x=>x.ensayo_id===id))throw Error('Unassigned trial')}
 }};
};
try{
 for(const isMobile of [false,true]){
  const ctx=await browser.newContext({serviceWorkers:'block',isMobile,hasTouch:isMobile,viewport:isMobile?{width:360,height:640}:{width:1366,height:900}});
  const p=await ctx.newPage();p.setDefaultTimeout(18000);
  await ctx.route('**/*',async route=>{
   const url=route.request().url();
   if(url.startsWith('https://webr.r-wasm.org/v0.5.8/'))return route.continue();
   if(probarSupervivencia&&url.startsWith('https://repo.r-wasm.org/'))return route.continue();
   if(!url.startsWith(origin))return route.abort();
   const path=new URL(url).pathname.slice(1).replace(/^dalbuseed\/$/,'dalbuseed/index.html')||'index.html';
   if(path==='vendor/supabase.js')return route.fulfill({contentType:'application/javascript',body:'('+mock.toString()+')()'});
   if(path==='perfil-hub.js')return route.fulfill({contentType:'application/javascript',body:''});
   if(path.includes('..')||!fs.existsSync(path)||!fs.statSync(path).isFile())return route.abort();
   return route.fulfill({path});
  });
  await p.goto(origin+'#dalbuseed',{waitUntil:'domcontentloaded'});
  await p.fill('#hub-email','prueba@example.test');await p.fill('#hub-password','ficticia');await p.press('#hub-password','Enter');
  const f=p.frameLocator('iframe:visible');
  await f.locator('#tagoseed-lista button').first().click();
  await f.locator('#dalbuseed-actual').filter({hasText:'Prueba A'}).waitFor();
  await f.locator('.tabs [data-view=analisis]').click();
  assert.equal(await f.locator('#screen-title').isVisible(),false);
  assert.equal(await f.locator('#titulo-abbott').isVisible(),true);
  assert.equal(await f.getByText('Un insecto por maceta',{exact:false}).count(),0);
  const area=f.locator('#esp-analisis-r');
  await area.getByText(/Resultados calculados|No se pudo ejecutar R/).waitFor({timeout:105000});
  assert.match(await area.innerText(),/Resultados calculados/);
  await area.locator('.r-metodo summary').click();
  assert.match(await area.locator('.r-metodo').innerText(),/15 macetas/);
  await area.locator('.r-metodo summary').click();
  await area.locator('.r-codigo>summary').click();
  await area.locator('.r-fuente').filter({hasText:'abbott_pct <- function'}).waitFor();
  assert.equal(await area.locator('.r-fuente').textContent(),fs.readFileSync('dalbuseed/Espomero.R','utf8'));
  await area.locator('.r-codigo>summary').click();
  const abbott=area.locator('details').filter({hasText:/Abbott por ronda/});
  assert.match(await abbott.locator('tr').filter({hasText:'Dosis alta'}).innerText(),/53,85/);
  assert.match(await abbott.locator('tr').filter({hasText:'Dosis baja'}).innerText(),/-15,38/);
  assert.equal(await area.getByText('Resumen de mortalidad observada por ronda').count(),1);
  await area.locator('img').filter({visible:true}).first().waitFor();
  assert.ok(await area.locator('img').first().evaluate(im=>im.decode().then(()=>im.naturalWidth>0)));
  await p.evaluate(()=>window.pruebaSeed.corregir());
  await abbott.locator('tr').filter({hasText:'Dosis alta'}).filter({hasText:'46,15'}).waitFor({timeout:30000});
  if(probarSupervivencia&&!isMobile){
    const survival=area.locator('.r-supervivencia');
    await survival.getByRole('button',{name:'Calcular supervivencia y gráficos',exact:true}).click();
    await survival.getByText(/Resultados calculados|No se pudo ejecutar R|Análisis realizado; no se generó curva/).waitFor({timeout:430000});
    assert.match(await survival.innerText(),/Resultados calculados/);
    const curve=survival.locator('img[alt="Curvas de supervivencia (Turnbull)"]');
    await curve.waitFor();assert.ok(await curve.evaluate(im=>im.decode().then(()=>im.naturalWidth>0)));
    await survival.getByText('Método y estado de análisis',{exact:true}).click();
    assert.match(await survival.innerText(),/survival::survfit.*Turnbull/);
    await survival.getByText('Estimaciones de supervivencia',{exact:true}).click();
    assert.ok(await survival.locator('details').filter({hasText:'Estimaciones de supervivencia'}).locator('tr').count()>1);
    console.log('OK: WebR survival + survminer + ggplot2, curva real y estimaciones');
  }
  console.log(isMobile?'OK: WebR movil':'OK: WebR escritorio');
  await ctx.close();
 }
}finally{await browser.close();}
