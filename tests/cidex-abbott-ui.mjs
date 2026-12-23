import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const webr=process.argv.includes('--webr');
const origin='http://127.0.0.1:43573';
const id='7a27b03a-ef3c-4dc9-a55e-fca8693d5541';
const row=(i,tratamiento,hora,vivos,muertos,no_encontrados)=>({id:String(i),revision:1,dia:1,maceta:1,hora,tratamiento,vivos,muertos,no_encontrados,en_planta:vivos,registrado_en:'2026-12-21T09:00:00Z'});
const routes={
 dalbu_real_acceso:[{ensayo_id:id,ver:true,admin:false}],dalbu_real_inicio:[{revision:1,fecha:'2026-12-21',puede_fijar:false}],
 dalbu_real_listar:[],dalbu_cidex_catalogo_v2:[{nombre:'Testigo'},{nombre:'Producto'}],
 dalbu_cidex_lecturas:[row(1,'Testigo','09:00',4,1,0),row(2,'Producto','09:00',1,3,1),row(3,'Producto','11:00',1,3,1)]
};
const parent=`<!doctype html><meta charset=utf-8><style>iframe{width:100%;height:98vh;border:0}body{margin:0}</style><script>
const data=${JSON.stringify(routes)},client={auth:{onAuthStateChange(){},getUser:async()=>({data:{user:{id:'1666b7b8-475f-484d-9371-ce805c0dec2a'}}})},rpc:async name=>({data:data[name]??null})};
window.dalbuSesionParaModulo=frame=>frame===document.querySelector('iframe').contentWindow?client:null;
</script><iframe src="/cidex/index.html"></iframe>`;
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const mobile of [false,true]){
  const ctx=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce',viewport:mobile?{width:390,height:844}:{width:1366,height:900},isMobile:mobile,hasTouch:mobile});
  const page=await ctx.newPage(); const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin)return webr&&u.origin==='https://webr.r-wasm.org'?route.continue():route.abort();
   const p=u.pathname.slice(1);
   if(!p)return route.fulfill({contentType:'text/html',body:parent});
   if(!webr&&p==='dalbuseed/analisis-r.js')return route.fulfill({contentType:'application/javascript',body:`
    window.LemarR={csv:(cols,rows)=>JSON.stringify({cols,rows}),mount:(el,cfg)=>({update(){
    if(!el.getClientRects().length)return;
    const input=cfg.getInput(); el.dataset.testInput=input?.csv||'';
    el.dataset.testR=cfg.runCode; el.dataset.source=cfg.scriptUrl;
    }})};
   `});
   if(!/^[\w./-]+$/.test(p)||p.includes('..')||!fs.existsSync(p)||!fs.statSync(p).isFile())return route.abort();
   return route.fulfill({path:p});
  });
  await page.goto(origin);
  const f=page.frameLocator('iframe').first(); await f.locator('#start-table').click();
  await f.locator('#tab-abbott').click();
  assert.equal(await f.locator('#tab-abbott').getAttribute('aria-pressed'),'true');
  assert.equal(await f.locator('#mam-abbott').isVisible(),true);
  assert.equal(await f.locator('#mam-stats').isVisible(),false);
  assert.equal(await f.locator('#mam-readings').isVisible(),false);
  if(webr){
   await f.getByText('68.75',{exact:true}).waitFor({timeout:105000});
   await f.locator('.r-metodo summary').click();
   assert.match(await f.locator('.r-metodo').innerText(),/No|no encontrados/);
   await f.locator('.r-metodo summary').click();
   await f.locator('.r-codigo>summary').click();
   await f.locator('.r-fuente').filter({hasText:'abbott_pct <- function'}).waitFor();
   assert.equal(await f.locator('.r-fuente').textContent(),fs.readFileSync('cidex/abbott.R','utf8'));
   await f.locator('.r-codigo>summary').click();
   await f.getByText('Sin lectura del testigo en esta ronda',{exact:true}).waitFor();
  }else{
   assert.match(await f.locator('#stats-abbott').getAttribute('data-test-r'),/cidex_abbott\(d\)/);
   assert.equal(await f.locator('#stats-abbott').getAttribute('data-source'),'./abbott.R?v=survival1');
   const {cols,rows}=JSON.parse(await f.locator('#stats-abbott').getAttribute('data-test-input'));
   assert.deepEqual(rows.map(r=>r.slice(3)),[[540,'testigo',1,4,1,0],[540,'tratado',1,1,3,1],[660,'tratado',1,1,3,1]]);
   const quote=s=>'"'+String(s).replaceAll('"','""')+'"';
   const csv=[cols,...rows].map(r=>r.map(quote).join(';')).join('\n')+'\n';
   const r=spawnSync(process.env.RSCRIPT||'Rscript',['--vanilla','-e','Sys.setlocale("LC_CTYPE","English_United States.utf8"); source("cidex/abbott.R", encoding="UTF-8"); d<-read.csv2(file("stdin"), dec=".", check.names=FALSE); print(cidex_abbott(d))'],{encoding:'utf8',input:csv});
   assert.equal(r.status,0,r.stderr||String(r.error));assert.match(r.stdout,/68\.75/);assert.match(r.stdout,/Sin lectura del testigo en esta ronda/);
  }
  await page.evaluate(()=>{Object.assign(data.dalbu_cidex_lecturas[1],{vivos:2,muertos:2,revision:2});});
  if(webr)await f.getByText('37.5',{exact:true}).waitFor({timeout:105000});
  else {
   await f.locator('#stats-abbott').evaluate(el=>new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{watch.disconnect();reject(Error('Analysis did not receive the refreshed recording'));},15000);
    const watch=new MutationObserver(()=>{
     if(JSON.parse(el.dataset.testInput).rows[1][6]!==2)return;
     clearTimeout(timeout);watch.disconnect();resolve();
    });watch.observe(el,{attributes:true,attributeFilter:['data-test-input']});
   }));
  }
  await f.locator('#tab-stats').click(); assert.equal(await f.locator('#mam-abbott').isVisible(),false);
  assert.equal(await f.locator('#mam-stats').isVisible(),true);
  assert.deepEqual(errors.filter(x=>!x.includes("Service worker is disabled because the context is sandboxed")),[]);
  await ctx.close();console.log('Cidex Análisis R OK',mobile?'celular':'PC',webr?'WebR':'R nativo + interfaz');
 }
}finally{await browser.close()}
