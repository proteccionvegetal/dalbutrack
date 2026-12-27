const {chromium}=require('playwright'),assert=require('node:assert'),fs=require('node:fs');
const source=fs.readFileSync('bacter-prerender.js','utf8');
const ids=new Set([...source.matchAll(/\$\('(prerender-[^']+)'\)/g)].map(m=>m[1]));
const markup=[...ids].map(id=>{
 const tag=id==='prerender-angle'?'select':id==='prerender-image'?'img':'div';
 return '<'+tag+' id="'+id+'"></'+tag+'>';
}).join('');
(async()=>{
 const harness=require('node:http').createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(markup)});
 await new Promise(resolve=>harness.listen(18767,'127.0.0.1',resolve));
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const p=await browser.newPage();
  p.on('requestfailed',r=>console.log('FAIL',r.url(),r.failure()));
  p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
  for(const q of ['','?recorrido=1']){
   await p.goto('http://127.0.0.1:18767/'+q);
   await p.addScriptTag({content:source});
   await p.evaluate(()=>{window.BacterPrerender(document.body);document.querySelector('#prerender-angle').selectedIndex=7});
   assert.equal(await p.locator('#recorrido-local').count(),q?1:0);
   if(!q)continue;
   await p.click('#recorrido-local');
   const frame=p.frameLocator('dialog iframe');
   await frame.locator('button[data-view=inside]').waitFor({timeout:30000});
   await frame.locator('.status').filter({hasText:'Giro libre'}).waitFor({timeout:180000});
   await frame.locator('button[data-view=inside]').click();
   await p.click('dialog button');
   await p.locator('dialog').waitFor({state:'detached'});
   assert.equal(await p.locator('#prerender-angle').evaluate(s=>s.selectedIndex),7);
   console.log('OK local, opt-in, iframe, cierre, selección');
  }
 }finally{harness.close();await browser.close()}
})();