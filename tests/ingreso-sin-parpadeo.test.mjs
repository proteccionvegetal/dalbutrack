import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-gpu']});
const origin='http://127.0.0.1:43589/';
function stub(){
 if(window!==parent)return;
 const user={id:'11111111-1111-4111-8111-000000000001',email:'ficticia@example.test'};
 let solve;
 const gate=new Promise(r=>{solve=r});
 window.resolverSesion=(ok)=>solve(ok?{data:{user}}:{error:{name:'AuthSessionMissingError'}});
 window.supabase={createClient:()=>({
   auth:{getUser:()=>gate,onAuthStateChange(){},async signOut(){return {}}},
   rpc:async name=>({data:name==='dalbuseed_es_admin'?false:name==='dalbu_real_acceso'?[{ensayo_id:'7a27b03a-ef3c-4dc9-a55e-fca8693d5541',ver:true}]:[]}),
   from:()=>({select(){return this},eq(){return this},limit(){return {data:[]}}})
 })};
}
try{
 for(const mode of ['válida','vencida','sin sesión']){
  const ctx=await browser.newContext({serviceWorkers:'block',isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
  const page=await ctx.newPage();page.setDefaultTimeout(7500);
  await page.addInitScript(saved=>{
   if(window===parent&&saved){
    localStorage.setItem('dalbutrack-conservar-sesion-v2','1');
    localStorage.setItem('dalbutrack-autenticacion-v2','estado ficticio sin credenciales');
   }
  },mode!=='sin sesión');
  await ctx.route('**/*',async route=>{
   const u=route.request().url();if(!u.startsWith(origin))return route.abort();
   const path=new URL(u).pathname.slice(1)||'index.html';
   if(path==='vendor/supabase.js')return route.fulfill({contentType:'application/javascript',body:'('+stub.toString()+')()'});
   if(path==='perfil-hub.js')return route.fulfill({body:'',contentType:'application/javascript'});
   if(!fs.existsSync(path)||!fs.statSync(path).isFile())return route.abort();
   return route.fulfill({path});
  });
  await page.goto(origin+'#dalbucidex',{waitUntil:'domcontentloaded'});
  if(mode==='sin sesión'){
   await page.locator('#hub-login').waitFor();
   assert.equal(await page.locator('#hub-verificando').isVisible(),false);
  }else{
   await page.locator('#hub-verificando').waitFor();
   assert.equal(await page.locator('#hub-login').isVisible(),false);
   assert.equal(await page.locator('#hub-module iframe').count(),0);
   await page.evaluate(ok=>resolverSesion(ok),mode==='válida');
   if(mode==='válida'){
    await page.locator('#hub-module iframe').waitFor();
    assert.equal(await page.locator('#hub-login').isVisible(),false);
   }else{
    await page.locator('#hub-login').waitFor();
    assert.match(await page.locator('#hub-auth-status').innerText(),/ya no es válida/);
    assert.equal(await page.locator('#hub-module iframe').count(),0);
   }
   assert.equal(await page.locator('#hub-verificando').isVisible(),false);
  }
  await ctx.close();
  console.log('OK ingreso: '+mode);
 }
}finally{await browser.close()}
