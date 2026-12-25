const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{createHash}=require('node:crypto');
const origin='http://127.0.0.1:43596/';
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

(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--disable-background-networking']});
try {for(const [admin,mobile,reduced] of [[true,false,false],[true,true,false],[true,true,true],[false,true,false]]){
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:mobile?{width:360,height:806}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile,reducedMotion:reduced?'reduce':'no-preference'});
 const requested=[];await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(!u.href.startsWith(origin))return r.abort();const path=u.pathname.slice(1).replace(/^dalbuseed\/$/,'dalbuseed/index.html')||'index.html';if(path==='dalbutrack-sw.js')return r.abort();if(path==='vendor/supabase.js')return r.fulfill({contentType:'application/javascript',body:'('+mock.toString()+')('+admin+')'});if(path==='perfil-hub.js')return r.fulfill({contentType:'application/javascript',body:''});if(!fs.existsSync(path)||!fs.statSync(path).isFile())return r.abort();requested.push(path);return r.fulfill({path});});
 const page=await ctx.newPage();page.setDefaultTimeout(22000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'#dalbuseed');await page.fill('#hub-email','prueba@example.test');await page.fill('#hub-password','ficticia');await page.press('#hub-password','Enter');
 const f=page.frameLocator('iframe:visible'),home=f.locator('#home:not([hidden])'),pot=f.locator('#seed-home-maceta'),tile=v=>f.locator('[data-home-view='+v+']'),homeTab=f.locator('.tabs [data-view=home]');
 if(admin)await f.locator('button[data-historico="99"]').click();else{await f.getByText('Ensayo normal',{exact:true}).waitFor();assert.equal(await f.locator('button[data-historico]').count(),0);await f.getByText('Ensayo normal',{exact:true}).click();}
 await home.waitFor();assert.equal(await homeTab.getAttribute('aria-pressed'),'true');
 assert.equal(await f.locator('#seed-home-readings').textContent(),admin?'4.320':'0');assert.equal(await f.locator('#seed-home-pots').textContent(),admin?'180':'0');assert.equal(await f.locator('#seed-home-rounds').textContent(),admin?'96':'0');
 await pot.evaluate(im=>im.decode());assert.match(await pot.evaluate(im=>im.currentSrc),reduced?/media-maceta-vertical.webp/:/media-maceta-loop.webp/);
 const size=await home.evaluate(el=>({bottom:el.getBoundingClientRect().bottom,viewport:innerHeight,scroll:document.documentElement.scrollHeight,width:document.documentElement.scrollWidth,vw:innerWidth}));assert.ok(size.bottom<=size.viewport+1&&size.scroll<=size.viewport+1&&size.width<=size.vw+1,JSON.stringify(size));
 if(process.env.PREVIEW_DIR)await page.screenshot({path:process.env.PREVIEW_DIR+'/inicio-'+(admin?'historico':'normal')+'-'+(mobile?'mobile':'desktop')+(reduced?'-reducido':'')+'.png'});
 if(!reduced){
  const a=await pot.screenshot();await new Promise(r=>setTimeout(r,450));const b=await pot.screenshot();assert.notEqual(createHash('sha256').update(a).digest('hex'),createHash('sha256').update(b).digest('hex'),'La animación debe cambiar el fotograma');
  await f.locator('#seed-home-motion').click();assert.match(await pot.evaluate(im=>im.currentSrc),/media-maceta-vertical.webp/);await f.locator('#seed-home-motion').click();assert.match(await pot.evaluate(im=>im.currentSrc),/media-maceta-loop.webp/);
 }else{assert.equal(await f.locator('#seed-home-motion').isVisible(),false);}
 for(const v of ['setup','capture','ledger','report','analisis']){
  await tile(v).click();await f.locator('#'+v+':not([hidden])').waitFor();assert.match(await pot.getAttribute('src'),/media-maceta-vertical.webp/);await homeTab.click();await home.waitFor();
 }
 assert.equal(await page.evaluate(()=>window.seedWrites),0);assert.deepEqual(errors,[]);
 if(admin){await f.locator('#tagoseed-cambiar').click();await f.getByText('Ensayo normal',{exact:true}).click();await home.waitFor();assert.equal(await f.locator('#seed-home-readings').textContent(),'0');await f.locator('#tagoseed-cambiar').click();await f.locator('button[data-historico="99"]').click();await home.waitFor();await page.evaluate(()=>window.revokeTest());await f.locator('body').evaluate(e=>e.ownerDocument.defaultView.dispatchEvent(new Event('online')));await f.getByText('Ensayo normal',{exact:true}).waitFor();assert.equal(await f.locator('button[data-historico]').count(),0);}
 await ctx.close();console.log('Inicio QA PASS',admin?'historico':'normal',mobile?'mobile':'desktop',reduced?'reduced':'motion');
}}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
