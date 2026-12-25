const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const origin='http://127.0.0.1:43596/';
const {execFileSync}=require('node:child_process');
function mock(admin){
 let allowed=admin;
 const user={id:'aaaa0000-0000-4000-8000-000000000000',email:'prueba@example.test'},live='11111111-0000-4000-9000-000000000002';
 const date={VE:'2026-01-03',V1:'2026-01-05',V2:'2026-01-08',V3:'2026-01-10'};
 const matrices=['VE','V1','V2','V3'].flatMap(estadio=>[1,2,3].map(tratamiento_id=>({estadio,tratamiento_id,tratamiento:['Testigo','Dosis Baja','Dosis Alta'][tratamiento_id-1],hoja:'Ficticia',fila_cabecera:9,col_primera:4,fecha_cabecera:'2026-02-01',fecha_matriz:estadio==='V2'&&tratamiento_id===3?null:date[estadio],hora_inicio:null,rondas:Array.from({length:24},(_,i)=>[10+i,i===0?'Dia 1':i===12?'Dia 2':i===16?'Dia 3':i>=20?'Dia '+(i-16):null,'09:00:00','0.5','float','0.5',i===1&&estadio==='VE'&&tratamiento_id===1?'011111111111111':i>=3&&tratamiento_id===3?'001111111111111':'111111111111111'])})));
 window.revokeTest=()=>allowed=false;window.seedWrites=0;window.historicCalls=0;
 window.supabase={createClient:()=>({auth:{onAuthStateChange(){},getUser:async()=>({data:{user}}),signInWithPassword:async()=>({data:{user}}),signOut:async()=>({})},
 rpc:async(name)=>{if(name==='dalbuseed_es_admin')return{data:allowed};if(name==='dalbu_seed_historico_listar'){window.historicCalls++;return allowed?{data:[{repeticion:99,nombre:'Prueba ficticia · Repetición 99',cantidad:4320}]}:{error:{code:'42501'}}}if(name==='dalbu_seed_historico_leer'){window.historicCalls++;return allowed?{data:{repeticion:99,nombre:'Prueba ficticia · Repetición 99',titulo:'Título de prueba',fuente:'Ficticio.xlsx',sha256:'a'.repeat(64),matrices}}:{error:{code:'42501'}}}if(name==='dalbuseed_guardar'){window.seedWrites++;return{data:2}}return{data:[]}},
 channel(){return {on(){return this},subscribe(){}}},removeChannel:async()=>{},from(table){return {select(){return this},eq(){return this},not(){return this},then(r){r({data:table==='dalbuseed_integrantes'?[{ensayo_id:live,rol:'lectura',puede_cargar:true}]:[]});},limit(){return {data:[{ensayo_id:live}]}},order(){return {data:[{id:live,nombre:'Ensayo normal',producto:'thiodicarb'}]}},maybeSingle(){return{data:{revision:1,estado:{protocol2:true,plan:{},dates:{VE:'2026-01-03T08:30'},rows:{}}}}}}}})};
}
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--disable-background-networking']});
try{
for(const [admin,mobile,alias] of [[true,false,false],[true,true,true],[false,false,false]]){
 const ctx=await b.newContext({serviceWorkers:'allow',viewport:mobile?{width:360,height:806}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(!u.href.startsWith(origin))return r.abort();const path=u.pathname.slice(1).replace(/^dalbuseed\/$/,'dalbuseed/index.html')||'index.html';if(path==='dalbutrack-sw.js')return r.abort();if(path==='vendor/supabase.js')return r.fulfill({contentType:'application/javascript',body:'('+mock.toString()+')('+admin+')'});if(path==='perfil-hub.js')return r.fulfill({contentType:'application/javascript',body:''});if(!fs.existsSync(path)||!fs.statSync(path).isFile())return r.abort();return r.fulfill({path});});
 const p=await ctx.newPage();p.setDefaultTimeout(20000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+(alias?'#dalbuseed-historico':'#dalbuseed'));await p.fill('#hub-email','prueba@example.test');await p.fill('#hub-password','ficticia');await p.press('#hub-password','Enter');
 const f=p.frameLocator('iframe:visible'),entry=f.locator('button[data-historico="99"]');
 if(!admin){await f.getByText('Ensayo normal',{exact:true}).waitFor();assert.equal(await entry.count(),0);assert.equal(await p.evaluate(()=>window.historicCalls),0);}
 else{
  if(!alias){await entry.waitFor();if(process.env.PREVIEW_DIR)await p.screenshot({path:process.env.PREVIEW_DIR+'/flujo-selector.png'});await entry.click();}
  await f.locator('#home:not([hidden])').waitFor();await f.locator('[data-home-view=setup]').click();await f.locator('#setup:not([hidden])').waitFor();assert.equal(new URL(p.url()).hash,'#dalbuseed');assert.equal(await p.locator('iframe[src*="historico.html"]').count(),0);
  assert.match(await f.locator('#seed-fin-repeticion').textContent(),/4.320 observaciones/);
  assert.match(await f.locator('#seed-inicios').textContent(),/Una matriz sin fecha/);
  const snap=async name=>{if(process.env.PREVIEW_DIR)await p.screenshot({path:process.env.PREVIEW_DIR+'/flujo-'+name+'-'+(mobile?'mobile':'desktop')+'.png'});};
  async function png(action,theme,name,zip=false){
   await action.click();const d=f.locator('dialog[aria-label="Exportar imagen PNG"][open]');await d.waitFor();if(zip)assert.match(await d.locator('[role=status]').textContent(),/4320.*TODO.*100 MB/);await d.locator('input[name="seed-png-theme"][value="'+theme+'"]').check();
   if(process.env.PREVIEW_DIR&&name==='macetas')await snap('exportar-dialogo');
   const pending=p.waitForEvent('download',{timeout:360000});await d.getByRole('button',{name:'Descargar',exact:true}).click();const timer=zip?setInterval(async()=>{try{console.log('Avance ZIP:',await d.locator('[role=status]').textContent({timeout:100}));}catch{}},15000):null;
   let download;try{download=await pending;}finally{if(timer)clearInterval(timer);}const bytes=fs.readFileSync(await download.path());
   if(zip){assert.equal(bytes.subarray(0,2).toString(),'PK');const checked=execFileSync('python',['-c','import zipfile,sys,json,struct; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; names=z.namelist(); ps=[x for x in names if x.endswith(".png")]; assert len(ps)>1; assert all(z.read(x)[:8]==b"\\x89PNG\\r\\n\\x1a\\n" for x in ps); m=json.loads(z.read("manifest.json")); assert m["totalRows"]==4320; assert m["pageCount"]==len(ps); ranges=m["pages"]; assert ranges[0]["firstRow"]==1 and ranges[-1]["lastRow"]==4320; assert all(a["lastRow"]+1==b["firstRow"] for a,b in zip(ranges,ranges[1:])); print(len(ps),m["totalRows"])',await download.path()],{encoding:'utf8'});console.log('ZIP completo',checked);}
   else{assert.equal(bytes.subarray(1,4).toString(),'PNG');assert.ok(bytes.readUInt32BE(16)>=1200&&bytes.readUInt32BE(20)>=500,download.suggestedFilename());}
   if(process.env.PREVIEW_DIR&&zip)fs.writeFileSync(process.env.PREVIEW_DIR+'/planilla-4320-prueba.zip',bytes);
   if(process.env.PREVIEW_DIR&&!zip)fs.writeFileSync(process.env.PREVIEW_DIR+'/descarga-'+name+'-'+theme+'-'+(mobile?'mobile':'desktop')+'.png',bytes);
   await d.waitFor({state:'hidden'});assert.equal(await f.locator('body').getAttribute('data-seed-chart-theme'),'dark');
  }

  await snap('calendario');await png(f.locator('#seed-cal-png'),'dark','calendario');await png(f.locator('#seed-cal-png'),'light','calendario');
  await f.locator('#seed-seguir-carga').click();await f.locator('#capture:not([hidden])').waitFor();
  const comp=f.locator('#seed-comparar-carga');await comp.waitFor();assert.deepEqual(await comp.locator('.seed-comp-card h3').allTextContents(),['Testigo','Dosis baja','Dosis alta']);
  assert.deepEqual(await comp.locator('.seed-comp-card').evaluateAll(cards=>cards.map(c=>c.querySelectorAll('.seed-comp-pot').length)),[15,15,15]);
  assert.equal(await comp.locator('.seed-comp-pot[data-status=alive]').count(),45);
  assert.equal(await comp.locator('.seed-comp-pot.pot-done').count(),45);
  const style=await comp.locator('.seed-comp-pot').first().evaluate(el=>({num:el.textContent,r:getComputedStyle(el).borderRadius,tick:getComputedStyle(el,'::after').content,w:el.getBoundingClientRect().width,h:el.getBoundingClientRect().height}));
  assert.equal(style.num,'1');assert.equal(style.r,'50%');assert.match(style.tick,/✓/);assert.ok(style.w>=34&&Math.abs(style.w-style.h)<1,JSON.stringify(style));

  await f.locator('#seed-round-next').click();assert.equal(await comp.locator('[data-tratamiento=testigo] .seed-comp-pot[data-status=dead][data-state=muerta].pot-done').count(),1);
  await snap('comparacion');await png(comp.getByRole('button',{name:'Descargar PNG',exact:true}),'dark','macetas');await png(comp.getByRole('button',{name:'Descargar PNG',exact:true}),'light','macetas');assert.equal(await comp.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(37, 24, 50)');
  await f.locator('#seed-round-next').click();assert.equal(await comp.locator('[data-tratamiento=testigo] .seed-comp-pot[data-status=dead]').count(),0);
  const geometryComp=await comp.evaluate(el=>({bottom:el.getBoundingClientRect().bottom,viewport:innerHeight,width:document.documentElement.scrollWidth,vw:innerWidth,scroll:document.documentElement.scrollHeight}));
  assert.ok(geometryComp.bottom<=geometryComp.viewport+2&&geometryComp.width<=geometryComp.vw+1&&geometryComp.scroll<=geometryComp.viewport+2,JSON.stringify(geometryComp));
  await f.locator('#seed-round-prev').click();await f.locator('#seed-round-prev').click();await f.locator('#seed-comparar-toggle').click();
  assert.equal(await f.locator('#pots button').count(),15);assert.match(await f.locator('#round option').first().textContent(),/0.5 h/);
  assert.equal(await f.locator('[data-answer=viva]').isDisabled(),true);assert.equal(await f.locator('#save').isVisible(),false);
  assert.equal(await f.locator('#seed-round-prev').isDisabled(),true);await f.locator('#seed-round-next').click();assert.equal(await f.locator('#round').inputValue(),'VE|2');assert.match(await f.locator('#pots button').first().getAttribute('data-state'),/muerta/);
  assert.equal(await f.locator('#pots button').count(),15);await f.locator('#seed-round-next').click();assert.equal(await f.locator('#round').inputValue(),'VE|4');assert.match(await f.locator('#last').textContent(),/se conserva sin recodificar/);
  assert.match(await f.locator('#seed-round-time').textContent(),/Matriz.*Reloj/);
  assert.match(await f.locator('#seed-round-progress').textContent(),/Ronda 3\/24 · 45\/45 reg/);
  assert.equal(await f.locator('#round+.cid-picker-trigger').count(),0);
  const geometry=await f.locator('body').evaluate(el=>{const q=s=>el.querySelector(s).getBoundingClientRect();return {w:document.documentElement.scrollWidth,vw:innerWidth,h:document.documentElement.scrollHeight,vh:innerHeight,mainTop:q('main').top,noteTop:q('#seed-historico-nota').top,roundTop:q('#capture').top,last:q('#seed-panel-carga').bottom};});
  assert.ok(geometry.w<=geometry.vw+1&&geometry.h<=geometry.vh+2,JSON.stringify(geometry));
  assert.ok(geometry.noteTop-geometry.mainTop<20&&geometry.roundTop-geometry.mainTop<60,JSON.stringify(geometry));
  await f.locator('#pots button').nth(1).click();await f.locator('#seed-round-prev').click();assert.equal(await f.locator('#round').inputValue(),'VE|2');assert.match(await f.locator('#pot-title').textContent(),/Maceta 2/);await f.locator('#seed-round-next').click();assert.match(await f.locator('#pot-title').textContent(),/Maceta 2/);await f.locator('#pots button').first().click();
  await snap('toma');
  await f.locator('.tabs button[data-view=ledger]').click();
  assert.equal(await f.locator('#seed-comparar-ledger').count(),0);
  assert.equal(await f.locator('#rows tr').count(),100);assert.match(await f.locator('#seed-ledger-page-info').textContent(),/100 de 1080/);assert.equal(await f.locator('#rows tr').first().locator('td').first().textContent(),'Testigo');
  await f.locator('#seed-ledger-next').click();assert.equal(await f.locator('#rows tr').count(),45);
  await f.locator('#seed-ledger-next').click();assert.equal(await f.locator('#rows tr').count(),45);assert.equal(await f.locator('[data-ledger-state=dead]').count(),1);
  await f.locator('#seed-ledger-treatment').selectOption('testigo');assert.equal(await f.locator('#rows tr').count(),15);
  await f.locator('#seed-historico-ledger-stage').selectOption('V2');assert.match(await f.locator('#table-count').textContent(),/V2/);
  await f.locator('#seed-ledger-treatment').selectOption('alta');await f.locator('#seed-ledger-next').click();assert.equal(await f.locator('#rows tr').count(),15);assert.match(await f.locator('#rows tr').first().textContent(),/Fecha matriz: Sin documentar/);
  await snap('planilla-filtrada');await png(f.locator('#seed-planilla-png'),'light','planilla-filtrada');await png(f.locator('#seed-planilla-png'),'dark','planilla-filtrada');
  await f.locator('#seed-ledger-treatment').selectOption('todos');await f.locator('#seed-historico-ledger-stage').selectOption('todos');
  assert.equal(await f.locator('#rows tr').count(),100);assert.match(await f.locator('#seed-ledger-page-info').textContent(),/100 de 4320/);await f.locator('#seed-ledger-page-next').click();assert.match(await f.locator('#seed-ledger-page-info').textContent(),/101–200 de 4320/);await f.locator('#seed-ledger-page-prev').click();if(!mobile&&!process.env.SKIP_FULL_ZIP)await png(f.locator('#seed-planilla-png'),'light','planilla-completa',true);
  assert.equal(await f.locator('#dalbu-table-actions').isVisible(),false);
  const waiting=p.waitForEvent('download');await f.locator('#csv').click();const download=await waiting;
  const csv=fs.readFileSync(await download.path(),'utf8');assert.equal(csv.split('\r\n').length,4321);assert.match(csv,/original_serial/);assert.match(csv,/"0.5"/);
  await f.locator('#seed-historico-ledger-stage').selectOption('VE');await snap('planilla');
  await f.locator('.tabs button[data-view=report]').click();await f.locator('#seed-historico-report-stage').selectOption('VE');await f.locator('#seed-report-next').click();
  assert.match(await f.locator('#stats').textContent(),/1 muertas \/ 15 observadas/);await f.locator('#seed-report-next').click();assert.match(await f.locator('#stats').textContent(),/0 muertas \/ 15 observadas/);await snap('avance');
  const chart=f.locator('#chart');assert.match(await chart.getAttribute('style'),/rgb\(37, 24, 50\)/);assert.equal(await f.locator('[data-seed-chart-toggle]').count(),0);
  const graphPNG=f.locator('#report .dalbu-graf-actions').getByRole('button',{name:'Descargar PNG',exact:true});
  await png(graphPNG,'dark','avance-grafica');await png(graphPNG,'light','avance-grafica');await png(f.locator('#seed-avance-png'),'dark','avance-tabla');await png(f.locator('#seed-avance-png'),'light','avance-tabla');
  await f.getByRole('button',{name:'Editar gráfica'}).click();const plot=f.locator('.plot-editor[open]');
  for(const tipo of ['SVG','PNG','PDF']){
   if(tipo==='PNG'){await png(plot.getByRole('button',{name:tipo,exact:true}),'light','editor');continue;}
   const pending=p.waitForEvent('download');await plot.getByRole('button',{name:tipo,exact:true}).click();const file=await pending,bytes=fs.readFileSync(await file.path());
   assert.equal(file.suggestedFilename(),'DalbuSeed-grafica.'+tipo.toLowerCase());
   if(tipo==='SVG')assert.match(bytes.toString(),/Mortalidad observada/);
   if(tipo==='PNG')assert.equal(bytes.subarray(1,4).toString(),'PNG');
   if(tipo==='PDF')assert.equal(bytes.subarray(0,4).toString(),'%PDF');
  }await plot.getByRole('button',{name:'Cerrar',exact:true}).click();
  await f.locator('.tabs button[data-view=analisis]').click();
  assert.equal(await f.locator('#estadio-analisis').inputValue(),mobile?'VE':'todos');
  assert.match(await f.locator('#esp-analisis-r').textContent(),/Registro histórico: se conserva cada estado literal/);
  assert.equal(await f.locator('#seed-r-panel-abbott').isVisible(),true);assert.equal(await f.locator('#seed-r-panel-supervivencia').isVisible(),false);
  await f.locator('#seed-r-supervivencia').click();assert.equal(await f.locator('#seed-r-panel-supervivencia').isVisible(),true);assert.equal(await f.locator('#seed-r-panel-abbott').isVisible(),false);
  assert.equal(await f.getByRole('button',{name:'Calcular supervivencia y gráficos',exact:true}).count(),0);
  await f.locator('#seed-r-panel-supervivencia .r-seed-status').filter({hasText:/Calculando supervivencia|No se pudo ejecutar R/}).waitFor();
  await snap('supervivencia-estado');await f.locator('#seed-r-abbott').click();assert.equal(await f.locator('#seed-r-panel-abbott').isVisible(),true);
  assert.equal(await p.evaluate(()=>window.seedWrites),0);
  // Switch to ordinary trial in same iframe; no residual historical rows, name or filter.
  await f.locator('#tagoseed-cambiar').click();await f.getByText('Ensayo normal',{exact:true}).click();await f.locator('#home:not([hidden])').waitFor();
  assert.equal(await f.locator('body').getAttribute('data-seed-historico'),null);assert.equal(await f.locator('#seed-historico-nota').isVisible(),false);
  assert.equal(await f.locator('#rows tr').count(),0);
  // Reopen and prove revocation clears historical view.
  await f.locator('#tagoseed-cambiar').click();await entry.waitFor();await entry.click();await f.locator('#home:not([hidden])').waitFor();
  await p.evaluate(()=>window.revokeTest());await f.locator('body').evaluate(e=>e.ownerDocument.defaultView.dispatchEvent(new Event('online')));
  await f.getByText('Ensayo normal',{exact:true}).waitFor();assert.equal(await f.locator('button[data-historico]').count(),0);
 }
 assert.deepEqual(errors,[]);await ctx.close();console.log(admin,mobile,alias,'OK');
}
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1)});
