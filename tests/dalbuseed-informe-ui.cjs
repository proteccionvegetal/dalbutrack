const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const origin='http://127.0.0.1:43596/';
function mock(admin){
 let allowed=admin;
 const user={id:'aaaa0000-0000-4000-8000-000000000000',email:'prueba@example.test'},live='11111111-0000-4000-9000-000000000002';
 const date={VE:'2026-01-03',V1:'2026-01-05',V2:'2026-01-08',V3:'2026-01-10'};
 const matrices=['VE','V1','V2','V3'].flatMap(estadio=>[1,2,3].map(tratamiento_id=>({estadio,tratamiento_id,tratamiento:['Testigo','Dosis Baja','Dosis Alta'][tratamiento_id-1],hoja:'Ficticia',fila_cabecera:9,col_primera:4,fecha_cabecera:'2026-02-01',fecha_matriz:estadio==='V2'&&tratamiento_id===3?null:date[estadio],hora_inicio:null,rondas:Array.from({length:24},(_,i)=>[10+i,i===0?'Dia 1':i===12?'Dia 2':i===16?'Dia 3':i>=20?'Dia '+(i-16):null,'09:00:00','0.5','float','0.5',i===1&&estadio==='VE'&&tratamiento_id===1?'011111111111111':i>=3&&tratamiento_id===3?'001111111111111':'111111111111111'])})));
 const reportText='%PDF-1.4\nSynthetic test only\n%%EOF',reportBlob=new Blob([reportText],{type:'application/pdf'});let reportHash;
 const hash=async()=>reportHash||=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await reportBlob.arrayBuffer()))).map(b=>b.toString(16).padStart(2,'0')).join('');
 window.reportCorrupt=false;window.reportCalls=0;window.revokeTest=()=>allowed=false;window.seedWrites=0;window.historicCalls=0;
 window.supabase={createClient:()=>({auth:{onAuthStateChange(){},getUser:async()=>({data:{user}}),signInWithPassword:async()=>({data:{user}}),signOut:async()=>({})},
 storage:{from(bucket){if(bucket!=='dalbuseed-informes-historicos')throw Error('Bucket incorrecto');return {download:async path=>{window.reportCalls++;if(!allowed)return {error:{code:'42501'}};if(path!=='rep-99/informe-'+await hash()+'.pdf')throw Error('Ruta incorrecta');return {data:window.reportCorrupt?new Blob([reportText.replace('Synthetic','Synthetix')],{type:'application/pdf'}):reportBlob};}};}},
 rpc:async(name,args)=>{if(name==='dalbu_seed_informe_leer'){if(!allowed)return{error:{code:'42501'}};if(args?.p_repeticion!==99)throw Error('Repetición incorrecta');const sha256=await hash();return {data:{repeticion:99,archivo:'rep-99/informe-'+sha256+'.pdf',nombre:'Informe-ficticio.pdf',sha256,bytes:reportBlob.size}};}if(name==='dalbuseed_es_admin')return{data:allowed};if(name==='dalbu_seed_historico_listar'){window.historicCalls++;return allowed?{data:[{repeticion:99,nombre:'Prueba ficticia · Repetición 99',cantidad:4320}]}:{error:{code:'42501'}}}if(name==='dalbu_seed_historico_leer'){window.historicCalls++;return allowed?{data:{repeticion:99,nombre:'Prueba ficticia · Repetición 99',titulo:'Título de prueba',fuente:'Ficticio.xlsx',sha256:'a'.repeat(64),matrices}}:{error:{code:'42501'}}}if(name==='dalbuseed_guardar'){window.seedWrites++;return{data:2}}return{data:[]}},
 channel(){return {on(){return this},subscribe(){}}},removeChannel:async()=>{},from(table){return {select(){return this},eq(){return this},not(){return this},then(r){r({data:table==='dalbuseed_integrantes'?[{ensayo_id:live,rol:'lectura',puede_cargar:true}]:[]});},limit(){return {data:[{ensayo_id:live}]}},order(){return {data:[{id:live,nombre:'Ensayo normal',producto:'thiodicarb'}]}},maybeSingle(){return{data:{revision:1,estado:{protocol2:true,plan:{},dates:{VE:'2026-01-03T08:30'},rows:{}}}}}}}})};
}

(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--disable-background-networking']});
try {for(const [admin,mobile] of [[true,false],[true,true],[false,true]]){
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:mobile?{width:360,height:806}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(!u.href.startsWith(origin))return r.abort();const path=u.pathname.slice(1).replace(/^dalbuseed\/$/,'dalbuseed/index.html')||'index.html';if(path==='dalbutrack-sw.js')return r.abort();if(path==='vendor/supabase.js')return r.fulfill({contentType:'application/javascript',body:'('+mock.toString()+')('+admin+')'});if(path==='perfil-hub.js')return r.fulfill({contentType:'application/javascript',body:''});if(!fs.existsSync(path)||!fs.statSync(path).isFile())return r.abort();return r.fulfill({path});});
 const page=await ctx.newPage();page.setDefaultTimeout(20000);const errors=[];page.on('pageerror',e=>errors.push(e.message));let count=0;page.on('download',()=>count++);
 await page.goto(origin+'#dalbuseed');await page.fill('#hub-email','prueba@example.test');await page.fill('#hub-password','ficticia');await page.press('#hub-password','Enter');
 const f=page.frameLocator('iframe:visible'),button=f.locator('#seed-informe-pdf');
 if(admin){
  await f.locator('button[data-historico="99"]').click();await f.locator('#home:not([hidden])').waitFor();await button.waitFor();
  const dl=page.waitForEvent('download');await button.click();const result=await dl;assert.equal(result.suggestedFilename(),'Informe-ficticio.pdf');assert.equal(fs.readFileSync(await result.path(),'utf8'),'%PDF-1.4\nSynthetic test only\n%%EOF');
  await f.locator('#seed-informe-estado').filter({hasText:'Informe descargado.'}).waitFor();
  await page.evaluate(()=>window.reportCorrupt=true);await button.click();await f.locator('#seed-informe-estado').filter({hasText:'No coincide la integridad'}).waitFor();assert.equal(count,1);
  await page.evaluate(()=>window.reportCorrupt=false);
  await f.locator('[data-home-view=setup]').click();await f.locator('#seed-seguir-carga').click();await f.locator('#capture:not([hidden])').waitFor();assert.equal(await f.locator('#seed-comparar-carga .seed-comp-pot').count(),45);
  assert.ok(await f.locator('html').evaluate(el=>el.scrollWidth<=innerWidth+1&&el.scrollHeight<=innerHeight+1));
  if(process.env.PREVIEW_DIR)await page.screenshot({path:process.env.PREVIEW_DIR+'/informe-'+(mobile?'mobile':'desktop')+'.png'});
  await f.locator('#tagoseed-cambiar').click();await f.getByText('Ensayo normal',{exact:true}).click();await f.locator('#home:not([hidden])').waitFor();assert.equal(await button.isVisible(),false);
  await f.locator('#tagoseed-cambiar').click();await f.locator('button[data-historico="99"]').click();await button.waitFor();await page.evaluate(()=>window.revokeTest());await button.click();await f.getByText('Ensayo normal',{exact:true}).waitFor();assert.equal(count,1);
 }else{await f.getByText('Ensayo normal',{exact:true}).waitFor();assert.equal(await button.isVisible(),false);assert.equal(await page.evaluate(()=>window.reportCalls),0);}
 assert.deepEqual(errors,[]);await ctx.close();console.log('PDF QA PASS',admin?'admin':'no-admin',mobile?'mobile':'desktop');
}}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
