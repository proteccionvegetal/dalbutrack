// Prueba del gestor, permisos y ruta privada de tesis. Todos los conteos y nombres son ficticios.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const origin='http://127.0.0.1:43178/';
const legacy='7a27b03a-ef3c-4dc9-a55e-fca8693d5541',tesis='d3fbf7b4-53ea-42dc-a917-01de8fdd235e';
const tiempos=[30,60,120,180,1440,2880,4320,10080];
const registros=Array.from({length:8},(_,t)=>Array.from({length:5},(_,u)=>tiempos.map((m,i)=>({tratamiento_id:t+1,tratamiento:'Ficticio '+(t+1),unidad:u+1,tiempo_min:m,tiempo:m<1440?m+' min':m===10080?'7 días':m/60+' h',vivos:5-(t+i)%3,muertos:(t+i)%3,total_archivo:5,control_pct_archivo:20*((t+i)%3),fila_origen:3+t*5+u,reloj_archivo:null,alerta:null,total_analitico:null,motivo_ajuste:null})))).flat(2);
const meta={repeticion:1,nombre:'Tesis ficticia',fuente:'Muestra ficticia.xlsx',sha256:'f'.repeat(64),cantidad:320};
const role=(grants)=>JSON.stringify(grants);
function source(grants){
 const args={grants,legacy,tesis,meta,registros};return '('+function setup({grants,legacy,tesis,meta,registros}){
   let allow=grants, user={id:'11111111-1111-4111-8111-000000000001',email:'prueba@example.test'};
   window.fakeGrants=(x)=>{allow=x};
   const deny=()=>({error:{code:'42501',message:'Acceso no autorizado'}});
   const rpc=async(name,args={})=>{
    if(name==='dalbuseed_es_admin')return {data:false};
    if(name==='dalbu_real_acceso')return {data:allow.map(x=>({ensayo_id:x,ver:true,cargar:false,editar:false,borrar:false,admin:false}))};
    if(name==='dalbu_mambrin_listar')return allow.includes(tesis)?{data:[meta]}:deny();
    if(name==='dalbu_mambrin_leer')return allow.includes(tesis)&&args.p_repeticion===1?{data:{...meta,registros}}:deny();
    if(name==='dalbu_real_inicio')return {data:[{revision:1,fecha:'2026-01-01',puede_fijar:false}]};
    if(name==='dalbu_cidex_catalogo_v2')return {data:[]};
    if(name==='dalbu_cidex_lecturas'||name==='dalbu_real_listar')return {data:[]};
    return {data:[]};
   };
   window.supabase={createClient:()=>({auth:{onAuthStateChange(){},getUser:async()=>({data:{user}}),signInWithPassword:async()=>({data:{user}}),signOut(){}},rpc,channel(){return {on(){return this},subscribe(){}}},removeChannel(){},from(){return {select(){return this},eq(){return this},limit(){return {data:[]}}}}})};
  }.toString()+')('+JSON.stringify(args)+')';
}
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-gpu','--no-proxy-server']});
 try{
 for(const [name,grants,mobile] of [['legado',[legacy],false],['ambos',[legacy,tesis],false],['ambos-movil',[legacy,tesis],true],['tesis',[tesis],false],['tesis-movil',[tesis],true]]){
  const ctx=await b.newContext({serviceWorkers:'block',reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile,viewport:mobile?{width:390,height:844}:{width:1366,height:768}});
  await ctx.route('**/*',r=>{
    const u=new URL(r.request().url());if(!r.request().url().startsWith(origin)) return r.abort();
    const path=u.pathname.slice(1)||'index.html';
    if(path==='vendor/supabase.js')return r.fulfill({contentType:'application/javascript',body:source(grants)});
    if(path==='perfil-hub.js')return r.fulfill({contentType:'application/javascript',body:''});
    if(path.includes('..')||!fs.existsSync(path)||!fs.statSync(path).isFile())return r.abort();
    return r.fulfill({path});
  });
  const p=await ctx.newPage();p.setDefaultTimeout(25000);const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  await p.goto(origin);await p.fill('#hub-email','prueba@example.test');await p.fill('#hub-password','ficticia');await p.press('#hub-password','Enter');
  const card=p.locator('.module.cidex');await card.waitFor();
  assert.equal(await card.getAttribute('href'),grants.includes(legacy)?'#dalbucidex':'#dalbucidex-mambrin');
  await card.click();let f=p.frameLocator('iframe:visible');
  if(grants.includes(legacy)){
   await f.locator('#programa').waitFor();
   const entry=f.locator('#cidex-mambrin-tesis');
   if(!grants.includes(tesis)){await p.waitForTimeout(500);assert.equal(await entry.isVisible(),false);await p.evaluate(()=>location.hash='dalbucidex-mambrin');await p.locator('#hub-exit-trial button[value=salir]').click();await p.locator('#hub-home').waitFor();assert.match(await p.locator('#hub-acceso-real').textContent(),/no tiene acceso/);await ctx.close();console.log(name,'aislamiento OK');continue;}
   await entry.waitFor();await entry.click();await p.locator('#hub-exit-trial button[value=salir]').click();
  }
  await p.waitForURL('**/#dalbucidex-mambrin'); f=p.frameLocator('iframe:visible');
  // Requires the authorized private RPC and renders fixture content, not preloaded real data.
  await f.getByText('Ficticio 1',{exact:true}).first().waitFor();
  const geometry=await f.locator('body').evaluate(el=>{const root=el.ownerDocument.scrollingElement;return {x:root.scrollWidth-root.clientWidth,y:root.scrollHeight-root.clientHeight,body:el.getBoundingClientRect().height,v:el.ownerDocument.defaultView.innerHeight}});
  assert.ok(geometry.x<=1,JSON.stringify(geometry));
  // Denial takes effect after a visibility/reconnect trigger.
  await p.evaluate(()=>window.fakeGrants([]));await f.locator('body').evaluate(el=>el.ownerDocument.defaultView.dispatchEvent(new Event('online')));
  await p.waitForTimeout(2000);
  assert.equal(await f.getByText('Ficticio 1',{exact:true}).first().isVisible(),false,'Datos revocados deben ocultarse');
  // Browser's parent remains in control of returning to the hub.
  assert.equal(await p.evaluate(()=>typeof dalbuCambiarCidexTesis),'function');
  assert.ok(errors.length===0,errors.join('; '));
  await ctx.close();console.log(name,'acceso y revocación OK');
 }
 const ctx=await b.newContext({serviceWorkers:'block'});const page=await ctx.newPage();
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(!r.request().url().startsWith(origin))return r.abort();const p=u.pathname.slice(1);if(!fs.existsSync(p)||!fs.statSync(p).isFile())return r.abort();return r.fulfill({path:p})});
 await page.goto(origin+'cidex/mambrin.html');await page.waitForTimeout(500);assert.equal(await page.getByText('Ficticio 1',{exact:true}).first().isVisible(),false);console.log('Acceso directo no autorizado OK');await ctx.close();
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
