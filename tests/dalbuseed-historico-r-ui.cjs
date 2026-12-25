const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const origin='http://127.0.0.1:43596/';
function mock(admin){
 let allowed=admin;
 const user={id:'aaaa0000-0000-4000-8000-000000000000',email:'prueba@example.test'},live='11111111-0000-4000-9000-000000000002';
 const normalRows={};for(const g of ['testigo','baja','alta'])for(let n=1;n<=15;n++)for(const h of [2,4,6]){
  const muerto=n<=({testigo:1,baja:1,alta:3}[g]);
  if(h===6&&muerto)continue;
  const row={p:'thiodicarb',s:'VE',g,h,d:1,n,state:h===4&&muerto?'muerta':'viva_planta',at:'2026-01-03T10:30:00.000Z'};
  normalRows[['thiodicarb','VE',h,g,n].join('|')]=row;
 }
 const date={VE:'2026-01-03',V1:'2026-01-05',V2:'2026-01-08',V3:'2026-01-10'};
 const matrices=['VE','V1','V2','V3'].flatMap(estadio=>[1,2,3].map(tratamiento_id=>({estadio,tratamiento_id,tratamiento:['Testigo','Dosis Baja','Dosis Alta'][tratamiento_id-1],hoja:'Ficticia',fila_cabecera:9,col_primera:4,fecha_cabecera:'2026-02-01',fecha_matriz:estadio==='V2'&&tratamiento_id===3?null:date[estadio],hora_inicio:null,rondas:Array.from({length:24},(_,i)=>[10+i,i===0?'Dia 1':i===12?'Dia 2':i===16?'Dia 3':i>=20?'Dia '+(i-16):null,'09:00:00','0.5','float','0.5',i===1&&estadio==='VE'&&tratamiento_id===1?'011111111111111':i>=3&&tratamiento_id===3?'001111111111111':'111111111111111'])})));
 window.revokeTest=()=>allowed=false;window.seedWrites=0;window.historicCalls=0;
 window.supabase={createClient:()=>({auth:{onAuthStateChange(){},getUser:async()=>({data:{user}}),signInWithPassword:async()=>({data:{user}}),signOut:async()=>({})},
 rpc:async(name)=>{if(name==='dalbuseed_es_admin')return{data:allowed};if(name==='dalbu_seed_historico_listar'){window.historicCalls++;return allowed?{data:[{repeticion:99,nombre:'Prueba ficticia · Repetición 99',cantidad:4320}]}:{error:{code:'42501'}}}if(name==='dalbu_seed_historico_leer'){window.historicCalls++;return allowed?{data:{repeticion:99,nombre:'Prueba ficticia · Repetición 99',titulo:'Título de prueba',fuente:'Ficticio.xlsx',sha256:'a'.repeat(64),matrices}}:{error:{code:'42501'}}}if(name==='dalbuseed_guardar'){window.seedWrites++;return{data:2}}return{data:[]}},
 channel(){return {on(){return this},subscribe(){}}},removeChannel:async()=>{},from(table){return {select(){return this},eq(){return this},not(){return this},then(r){r({data:table==='dalbuseed_integrantes'?[{ensayo_id:live,rol:'lectura',puede_cargar:true}]:[]});},limit(){return {data:[{ensayo_id:live}]}},order(){return {data:[{id:live,nombre:'Ensayo normal',producto:'thiodicarb'}]}},maybeSingle(){return{data:{revision:1,estado:{protocol2:true,plan:{},dates:{VE:'2026-01-03T08:30'},rows:normalRows}}}}}}})};
}
const {execFile}=require('node:child_process'),{promisify}=require('node:util');
const exec=promisify(execFile),helper=process.env.R_PUBLIC_FETCH;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--disable-background-networking']});
 try{
 const desktop=process.env.TEST_DESKTOP==='1';const ctx=await browser.newContext({serviceWorkers:'allow',viewport:desktop?{width:1366,height:768}:{width:360,height:806},isMobile:!desktop,hasTouch:!desktop,reducedMotion:'reduce'});
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.protocol==='https:'&&['webr.r-wasm.org','repo.r-wasm.org'].includes(u.hostname)){
   if(!['GET','HEAD','OPTIONS'].includes(r.request().method()))return r.abort();
   if(!helper)return r.continue();
   try{const {stdout}=await exec('python',[helper,u.href],{timeout:100000});const path=stdout.trim();
    const t=/\.m?js$/.test(u.pathname)?'application/javascript':u.pathname.endsWith('.wasm')?'application/wasm':'application/octet-stream';
    const headers={'Access-Control-Allow-Origin':'*','Cross-Origin-Resource-Policy':'cross-origin','Access-Control-Allow-Headers':'Range','Access-Control-Allow-Methods':'GET,HEAD,OPTIONS','Access-Control-Expose-Headers':'Content-Length,Content-Range,Accept-Ranges','Accept-Ranges':'bytes'};
    const size=fs.statSync(path).size;
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers,body:''});
    if(r.request().method()==='HEAD')return r.fulfill({status:200,contentType:t,headers:{...headers,'Content-Length':String(size)},body:''});
    const range=r.request().headers()['range']?.match(/^bytes=(\d+)-(\d*)$/);
    if(range){const start=Number(range[1]),end=range[2]?Math.min(size-1,Number(range[2])):size-1;return r.fulfill({status:206,contentType:t,headers:{...headers,'Content-Range':'bytes '+start+'-'+end+'/'+size,'Content-Length':String(end-start+1)},body:fs.readFileSync(path).subarray(start,end+1)});}
    return r.fulfill({path,contentType:t,headers});
   }catch(e){console.error('Fallo de dependencia pública',u.hostname,u.pathname);return r.abort();}
  }
  if(!u.href.startsWith(origin))return r.abort();
  const path=u.pathname.slice(1).replace(/^dalbuseed\/$/,'dalbuseed/index.html')||'index.html';
  if(path==='dalbutrack-sw.js')return r.abort();
  if(path==='vendor/supabase.js')return r.fulfill({contentType:'application/javascript',body:'('+mock.toString()+')(true)'});
  if(path==='perfil-hub.js')return r.fulfill({contentType:'application/javascript',body:''});
  if(!fs.existsSync(path)||!fs.statSync(path).isFile())return r.abort();return r.fulfill({path});
 });
 const p=await ctx.newPage();p.setDefaultTimeout(22000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'#dalbuseed');await p.fill('#hub-email','prueba@example.test');await p.fill('#hub-password','ficticia');await p.press('#hub-password','Enter');
 const f=p.frameLocator('iframe:visible'),normal=process.env.TEST_NORMAL==='1';if(normal)await f.getByText('Ensayo normal',{exact:true}).click();else await f.locator('button[data-historico="99"]').click();await f.locator('#setup:not([hidden])').waitFor();
 await f.locator('.tabs button[data-view=analisis]').click();await f.locator('#seed-r-panel-abbott').waitFor();
 const a=f.locator('#seed-r-panel-abbott'),b=f.locator('#seed-r-panel-supervivencia');
 async function resultado(panel,timeout){
  await panel.locator('.r-seed-status').filter({hasText:/Resultados calculados|No se pudo ejecutar R|Análisis realizado; no se generó curva/}).waitFor({timeout});
  const estado=await panel.locator('.r-seed-status').textContent();assert.match(estado,/Resultados calculados/);
 }
 const comprobar=async(panel,archivo,magic)=>{
  const link=panel.locator('a[download="'+archivo+'"]');
  const area=link.locator('xpath=..');if(await area.getAttribute('open')===null)await area.locator('summary').click();
  const pending=p.waitForEvent('download');await link.click();const dl=await pending,bytes=fs.readFileSync(await dl.path());assert.ok(bytes.length>20);if(magic)assert.match(bytes.subarray(0,1000).toString(),magic);return bytes;
 };
 const snap=async name=>{if(process.env.PREVIEW_DIR)await p.screenshot({path:process.env.PREVIEW_DIR+'/R-real-'+name+'.png'});};
 await resultado(a,125000);
 const svg=a.locator('img[alt="Gráfico de mortalidad corregida (Abbott)"]');await svg.waitFor();assert.ok(await svg.evaluate(im=>im.decode().then(()=>im.naturalWidth>0)));
 const theme=async im=>{const x=await im.evaluate(n=>({src:n.src,original:n.dataset.rOriginal,dark:n.dataset.rOscuro,light:n.dataset.rClaro}));assert.ok(x.dark&&x.light&&x.original&&x.dark!==x.light&&x.original!==x.dark&&x.original!==x.light);return x;};
 async function exportPNG(action,tema,name,allowZip=false){
  await action.click();const d=f.locator('dialog[aria-label="Exportar imagen PNG"][open]');await d.waitFor();await d.locator('input[value="'+tema+'"]').check();const pending=p.waitForEvent('download',{timeout:180000});await d.getByRole('button',{name:'Descargar',exact:true}).click();const dl=await pending,bytes=fs.readFileSync(await dl.path());assert.ok(bytes.subarray(1,4).toString()==='PNG'||allowZip&&bytes.subarray(0,2).toString()==='PK');if(bytes.subarray(1,4).toString()==='PNG')assert.ok(bytes.readUInt32BE(16)>1200);await d.waitFor({state:'hidden'});if(process.env.PREVIEW_DIR&&bytes.subarray(1,4).toString()==='PNG')fs.writeFileSync(process.env.PREVIEW_DIR+'/R-export-'+(normal?'normal-':'')+name+'-'+tema+'.png',bytes);
 }
 assert.equal(await f.locator('[data-seed-chart-toggle]').count(),0);
 const x=await theme(svg);assert.equal(x.src,x.dark);
 const codes=await svg.evaluate(async n=>[await(await fetch(n.dataset.rOscuro)).text(),await(await fetch(n.dataset.rClaro)).text(),await(await fetch(n.dataset.rOriginal)).text()]);
 assert.match(codes[0],/#251832/);assert.match(codes[1],/#faf5ff/);assert.match(codes[2],/#fff/);
 const pngAbbott=svg.locator('xpath=..').getByRole('button',{name:'Descargar PNG',exact:true});
 await exportPNG(pngAbbott,'light','Abbott');await exportPNG(pngAbbott,'dark','Abbott');assert.equal(await svg.getAttribute('src'),x.dark);

 assert.equal(await a.locator('details.r-seed-csv[open]').count(),0);
 assert.ok(await svg.evaluate(i=>i.getBoundingClientRect().width<=innerWidth&&i.getBoundingClientRect().height>100));
 await snap(normal?'normal-Abbott':'Abbott');
 await comprobar(a,'mortalidad_corregida_abbott.svg',/<svg/);await comprobar(a,'mortalidad_corregida_abbott.csv',/Mortalidad/);const csvArea=a.locator('a[download="mortalidad_corregida_abbott.csv"]').locator('xpath=..');await exportPNG(csvArea.getByRole('button',{name:'Tabla PNG',exact:true}),'light','tabla-abbott',true);
 const pdf=async(panel,label)=>{const area=panel.locator('details').filter({hasText:label});if(await area.getAttribute('open')===null)await area.locator('summary').click();const link=area.getByRole('link',{name:'Ver o guardar PDF'});assert.equal(await link.evaluate(async a=>new TextDecoder().decode((new Uint8Array(await (await fetch(a.href)).arrayBuffer())).slice(0,4))),'%PDF');};
 await pdf(a,'Gráfico de mortalidad observada en PDF');
 // R chart viewer must preserve natural proportions and permit enlargement.
 await svg.locator('xpath=..').getByRole('button',{name:'Ampliar gráfica',exact:true}).click();const dlg=f.locator('.dalbu-graf-view[open]');await dlg.waitFor();
 await dlg.getByRole('button',{name:'Acercar gráfica'}).click();assert.match(await dlg.locator('output').textContent(),/125/);await dlg.getByRole('button',{name:'Cerrar'}).click();
 await f.locator('#seed-r-supervivencia').click();await b.waitFor();
 await b.locator('.r-seed-status').filter({hasText:/Calculando supervivencia|Descargando e instalando|Resultados calculados/}).waitFor();await snap(normal?'normal-cargando-supervivencia':'cargando-supervivencia');
 await resultado(b,650000);
 const surv=b.locator('img[alt="Curvas de supervivencia (Turnbull)"]');await surv.waitFor();assert.ok(await surv.evaluate(im=>im.decode().then(()=>im.naturalWidth>0)));
 const sv=await theme(surv);assert.equal(sv.src,sv.dark);const pngSurv=surv.locator('xpath=..').getByRole('button',{name:'Descargar PNG',exact:true});await exportPNG(pngSurv,'light','supervivencia');await exportPNG(pngSurv,'dark','supervivencia');assert.equal(await surv.getAttribute('src'),sv.dark);

 await snap(normal?'normal-supervivencia':'supervivencia');await pdf(b,'Gráfico de supervivencia en PDF');
 if(!normal){const km=b.locator('img[alt="Kaplan–Meier por detección (sensibilidad)"]');await km.waitFor();assert.ok(await km.evaluate(im=>im.decode().then(()=>im.naturalWidth>0)));await pdf(b,'Kaplan–Meier en PDF');}
 const salidas=[['supervivencia.svg',/<svg/],['supervivencia_curvas.csv',/Supervivencia/],['ggplot_observada.svg',/<svg/],['ggplot_abbott.svg',/<svg/]];
 if(!normal)salidas.push(['historico_km.svg',/<svg/],['historico_logrank.csv',/Comparacion/],['historico_logrank_holm.csv',/p_Holm/],['historico_comparacion_R.csv',/Turnbull/]);
 for(const [name,magic] of salidas)await comprobar(b,name,magic);
 for(const im of await b.locator('img[data-r-original]').all()){const t=await theme(im);assert.equal(t.src,t.dark);}
 assert.equal(await f.locator('html').evaluate(e=>e.scrollWidth<=innerWidth+1&&e.scrollHeight<=innerHeight+1),true);
 assert.equal(await p.evaluate(()=>window.seedWrites),0);assert.deepEqual(errors,[]);
 console.log('PASS WebR real en navegador móvil '+(normal?'NORMAL':'HISTORICO')+': Abbott y supervivencia automática, SVG/PDF/CSV, ampliar y exportar');
 await ctx.close();
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
