import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const origin='http://127.0.0.1:43582/';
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
 for(const mobile of [false,true]){
  const ctx=await browser.newContext({serviceWorkers:'block',isMobile:mobile,hasTouch:mobile,acceptDownloads:true,viewport:mobile?{width:360,height:640}:{width:1366,height:900}});
  const p=await ctx.newPage();p.setDefaultTimeout(18000);
  const blocked=[];
  await ctx.route('**/*',async route=>{
   const url=route.request().url();
   if(url.startsWith('https://webr.r-wasm.org/')){blocked.push(url);return route.abort();}
   if(!url.startsWith(origin)){blocked.push(url);return route.abort();}
   const path=new URL(url).pathname.slice(1).replace(/^dalbuseed\/$/,'dalbuseed/index.html')||'index.html';
   if(path==='vendor/supabase.js')return route.fulfill({contentType:'application/javascript',body:'('+mock.toString()+')()'});
   if(path==='perfil-hub.js')return route.fulfill({contentType:'application/javascript',body:''});
   if(path.includes('..')||!fs.existsSync(path)||!fs.statSync(path).isFile())return route.abort();
   return route.fulfill({path});
  });
  await p.goto(origin+'#dalbuseed',{waitUntil:'domcontentloaded'});
  await p.fill('#hub-email','prueba@example.test');await p.fill('#hub-password','ficticia');await p.press('#hub-password','Enter');
  const f=p.frameLocator('iframe:visible');
  await f.locator('#tagoseed-lista button').first().waitFor();
  const n=await p.evaluate(()=>window.pruebaSeed.lecturas.length);
  await f.locator('#tagoseed-ejemplo-abrir').click();
  const demo=f.frameLocator('#tagoseed-ejemplo iframe');
  await demo.getByRole('heading',{name:'Ejemplo simulado',exact:true}).waitFor();
  await demo.locator('#inicio-visual').filter({hasText:'06/01/2027'}).waitFor();
  if(!mobile){const w=await demo.locator('html').evaluate(el=>innerWidth);assert.ok(w>=1000,String(w));}

  assert.match(await demo.locator('#inicio-visual').innerText(),/06\/01\/2027/);
  for(const [s,date] of [['V1','11/01/2027'],['V2','18/01/2027'],['V3','25/01/2027'],['VE','06/01/2027']]){
   await demo.locator('#ejemplo-estadios [data-estadio="'+s+'"]').click();
   assert.ok((await demo.locator('#inicio-visual').innerText()).includes(date));
   assert.ok(await demo.locator('#mes-dias [data-inicio=true]').isVisible());
  }
  await demo.locator('#mes-dias [data-fecha="2027-01-07"]').click();
  await demo.locator('#seed-reloj-abrir').click();
  await demo.locator('#seed-reloj-cara [data-valor="10"]').click();
  await demo.locator('#seed-reloj-cara [data-valor="30"]').click();
  await demo.locator('#seed-reloj-ok').click();
  await demo.getByRole('button',{name:'Fijar fecha en el ejemplo'}).click();
  assert.match(await demo.locator('#inicio-visual').innerText(),/07\/01\/2027.*10:30/);
  assert.equal(await demo.locator('#ejemplo-fechas > div[data-estadio]').count(),4);
  assert.match(await demo.locator('#ejemplo-fin').innerText(),/01\/02/);
  const overlap=demo.locator('#mes-dias [data-fecha="2027-01-11"]');await overlap.click();
  assert.equal(await overlap.locator('[data-estadio="VE"]').count(),1);
  assert.equal(await overlap.locator('[data-estadio="V1"]').count(),1);
  assert.ok(await demo.locator('#rondas [data-estadio=VE]').count()>0);
  assert.ok(await demo.locator('#rondas [data-estadio=V1]').count()>0);
    await demo.locator('#rondas [data-estadio=V1] button').first().click();
  assert.match(await demo.locator('#ronda-fecha').innerText(),/V1/);
  assert.equal(await demo.locator('#ejemplo-macetas button').count(),15);
  await demo.locator('#ejemplo-macetas button').first().click();
  assert.match(await demo.locator('#ejemplo-maceta-estado').innerText(),/Maceta 1:/);
  await demo.locator('#ejemplo-estadios [data-estadio=VE]').click();
  await demo.getByRole('button',{name:'Planilla',exact:true}).click();
  assert.match(await demo.locator('#resumen').innerText(),/45 lecturas/);
  assert.match(await demo.locator('#ronda-fecha').innerText(),/07\/01\/2027.*12:30/);
  assert.ok(await demo.locator('#registros tr').count()<=8);
  await demo.locator('#siguiente').click();
  assert.match(await demo.locator('#resumen').innerText(),/^2 \/ /);
  assert.equal(await demo.locator('html').evaluate(root=>root.scrollHeight<=innerHeight+1&&root.scrollWidth<=innerWidth+1),true);
  const downloading=p.waitForEvent('download');await demo.locator('#csv').click();const file=await downloading;
  assert.equal(file.suggestedFilename(),'DalbuSeed-EJEMPLO-SIMULADO.csv');
  const raw=fs.readFileSync(await file.path(),'utf8');
  const lines=raw.trim().split(/\r?\n/).slice(1).map(x=>x.split(';'));
  const seen=new Set(), death=new Set();
  assert.ok(lines.length>1200);
  for(const q of lines){assert.equal(q[7],'"SIMULADO"');const i=[q[1],q[4],q[5]].join('|'), key=i+'|'+q[3];assert.ok(!seen.has(key));seen.add(key);assert.ok(!death.has(i));if(q[6]==='"Muerta"')death.add(i);}
  await demo.getByRole('button',{name:'Análisis R',exact:true}).click();
  await demo.getByText('Resultados precalculados en R con datos ficticios.').waitFor();
  await demo.locator('.r-metodo summary').click();
  assert.match(await demo.locator('.r-metodo').innerText(),/precalculados/);
  await demo.locator('.r-metodo summary').click();
  await demo.locator('.r-codigo>summary').click();
  await demo.locator('.r-fuente').filter({hasText:'abbott_pct <- function'}).waitFor();
  assert.equal(await demo.locator('.r-fuente').textContent(),fs.readFileSync('dalbuseed/Espomero.R','utf8'));
  await demo.locator('.r-codigo>summary').click();
  await demo.getByRole('button',{name:'Gráfico',exact:true}).click();
  await demo.locator('#resultados img').first().evaluate(x=>x.decode());
  await demo.getByRole('button',{name:'Ampliar gráfica'}).click();
  await demo.locator('.dalbu-graf-view[open]').waitFor();
  await demo.locator('.dalbu-graf-pane img').evaluate(x=>x.decode());
  const gfx=p.waitForEvent('download');await demo.locator('.dalbu-graf-view').getByRole('button',{name:'Descargar SVG'}).click();
  const fileSvg=await gfx;const svg=fs.readFileSync(await fileSvg.path(),'utf8');assert.match(svg,/<svg/);
  await demo.locator('.dalbu-graf-view').getByRole('button',{name:'Cerrar'}).click();

  assert.equal(await p.evaluate(()=>window.pruebaSeed.lecturas.length),n);
  assert.equal(blocked.filter(x=>/supabase\.co|webr\.r-wasm/.test(x)).length,0);
  await f.getByRole('button',{name:'Volver a curasemillas'}).click();
  assert.equal(await f.locator('#tagoseed-equipo').isVisible(),true);
  assert.equal(await f.locator('#tagoseed-lista button').count(),2);
  console.log(mobile?'OK ejemplo móvil':'OK ejemplo escritorio');
  await ctx.close();
 }
}finally{await browser.close()}
