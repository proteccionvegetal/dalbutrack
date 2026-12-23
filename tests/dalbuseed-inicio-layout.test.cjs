const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const origin='http://127.0.0.1:43589/';
const mock=()=>{
 const user={id:'aaaa0000-0000-4000-8000-000000000000',email:'admin@example.test'};
 const entries=[['Prueba A · Clothianidin','clothianidin'],['Prueba B · Imidacloprid','imidacloprid'],['Prueba C · Thiodicarb','thiodicarb'],['Prueba D · Tiametoxam','tiametoxam'],['Prueba alterna · Tiametoxam','tiametoxam']].map(([nombre,producto],i)=>({id:'11111111-0000-4000-9000-00000000000'+(i+1),nombre,producto}));
 window.supabase={createClient(){if(window!==parent)throw Error('Hub session required');return {
 auth:{onAuthStateChange(){},signInWithPassword:async()=>({data:{user}}),getUser:async()=>({data:{user}})},
 rpc:async(name)=>({data:name==='dalbuseed_es_admin'?true:[]}),
 channel:()=>({on(){return this},subscribe(){}}),removeChannel:async()=>{},
 from(table){return {select(){return this},not(){return this},eq(){return this},then(resolve){resolve({data:[]})},limit(){return {data:[]}},order(){return {data:entries}},maybeSingle(){return {data:{revision:1,estado:{}}}}};}
 }}};
};
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,channel:process.env.CHROMIUM_PATH?undefined:'chrome',headless:true,args:['--disable-background-networking','--no-proxy-server','--no-sandbox']});
try{for(const [width,height,mobile] of [[360,806,true],[360,640,true],[390,844,true],[844,390,true],[1366,900,false]]){
 const ctx=await browser.newContext({serviceWorkers:'block',isMobile:mobile,hasTouch:mobile,viewport:{width,height}});
 const p=await ctx.newPage();p.setDefaultTimeout(20000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{
 const u=route.request().url();if(!u.startsWith(origin))return route.abort();
 const f=new URL(u).pathname.slice(1).replace(/^dalbuseed\/$/,'dalbuseed/index.html')||'index.html';
 if(f==='vendor/supabase.js')return route.fulfill({contentType:'application/javascript',body:'('+mock.toString()+')()'});
 if(f==='perfil-hub.js')return route.fulfill({contentType:'application/javascript',body:''});
 if(f.includes('..')||!fs.existsSync(f)||!fs.statSync(f).isFile())return route.abort();return route.fulfill({path:f});
 });
 await p.goto(origin+'#dalbuseed');await p.fill('#hub-email','admin@example.test');await p.fill('#hub-password','ficticia');await p.press('#hub-password','Enter');
 const f=p.frameLocator('iframe:visible'),list=f.locator('#tagoseed-lista button');await list.nth(4).waitFor();
 const info=await f.locator('body').evaluate(b=>{const foot=b.querySelector('footer'),dlg=b.querySelector('#tagoseed-equipo'),h=b.querySelector('header');const a=foot.getBoundingClientRect(),d=dlg.getBoundingClientRect(),hd=h.getBoundingClientRect();return {height:innerHeight,footTop:a.top,footBottom:a.bottom,footHeight:a.height,dialogTop:d.top,dialogBottom:d.bottom,headerBottom:hd.bottom,overflow:dlg.scrollWidth-dlg.clientWidth,rootX:document.documentElement.scrollWidth-document.documentElement.clientWidth}});
 console.log(width,height,info);
 await p.screenshot({path:'/tmp/seed-menu-'+(process.env.BASELINE?'before':'after')+'-'+width+'x'+height+'.png',animations:'disabled'});
 if(!process.env.BASELINE){
  assert.ok(info.footHeight>0&&Math.abs(info.footBottom-info.height)<=3,JSON.stringify(info));
  assert.ok(info.dialogBottom<=info.footTop+1,JSON.stringify(info));
  assert.ok(info.dialogTop>=info.headerBottom-1,JSON.stringify(info));
  assert.ok(info.overflow<=1&&info.rootX<=1,JSON.stringify(info));
  assert.equal(await f.locator('#seed-nuevo-ensayo').isDisabled(),true);
  await f.locator('#seed-producto-entrada+.cid-picker-trigger').click();
  await f.locator('#seed-producto-entrada+.cid-picker-trigger+.seed-inline-picker').getByRole('button',{name:'Tiametoxam',exact:true}).click();
  await list.nth(1).waitFor();assert.equal(await list.count(),2);
  assert.equal(await f.locator('#seed-nuevo-ensayo').isEnabled(),true);
  await f.locator('#seed-nuevo-ensayo').click();
  await f.locator('#seed-nuevo-dialog[open]').waitFor();
  await f.locator('#seed-nuevo-dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
  await f.locator('#tagoseed-equipo').getByRole('button',{name:'Cerrar',exact:true}).click();
  await f.locator('#tagoseed-online').waitFor();
  await f.locator('#tagoseed-online').click();await list.nth(1).waitFor();
  assert.deepEqual(errors,[]);
 }
 await ctx.close();
}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)})
