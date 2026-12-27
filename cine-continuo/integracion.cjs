const {chromium}=require('playwright'),assert=require('node:assert'),fs=require('node:fs');
const source=fs.readFileSync('bacter-prerender.js','utf8');
const ids=new Set([...source.matchAll(/\$\('(prerender-[^']+)'\)/g)].map(m=>m[1]));
const markup=[...ids].map(id=>{
 const tag=id==='prerender-angle'?'select':id==='prerender-image'?'img':'div';
 return '<'+tag+' id="'+id+'"></'+tag+'>';
}).join('');
(async()=>{
 const harness=require('node:http').createServer((req,res)=>{if(!req.url.startsWith('/cine-continuo/')){res.setHeader('Content-Type','text/html');return res.end(markup)}
 const path=require('node:path'),file=path.resolve('.'+req.url);
 if(!file.startsWith(__dirname+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.mp4':'video/mp4'})[path.extname(file)]||'application/octet-stream');
 res.setHeader('Content-Length',fs.statSync(file).size);fs.createReadStream(file).pipe(res)});
 await new Promise(resolve=>harness.listen(18767,'127.0.0.1',resolve));
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const p=await browser.newPage();
  p.on('requestfailed',r=>console.log('FAIL',r.url(),r.failure()));
  p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
  for(const q of ['']){
   await p.goto('http://127.0.0.1:18767/'+q);
   await p.addScriptTag({content:source});
   await p.evaluate(()=>{window.BacterPrerender(document.body);document.querySelector('#prerender-angle').selectedIndex=7});
   assert.equal(await p.locator('#recorrido-cine').count(),1);
   
   await p.click('#recorrido-cine');
   const menu=p.frameLocator('dialog iframe');
   await menu.locator('video').evaluate(v=>v.play());
   await menu.locator('#explorar').click();
   const frame=menu.frameLocator('iframe');
   await frame.locator('button[data-view=inside]').waitFor({timeout:30000});
   await frame.locator('.status').filter({hasText:'Giro libre'}).waitFor({timeout:180000});
   await frame.locator('button[data-view=inside]').click();
   await p.click('dialog button');
   await p.locator('dialog').waitFor({state:'detached'});
   assert.equal(await p.locator('#prerender-angle').evaluate(s=>s.selectedIndex),7);
   console.log('OK video, 3D, iframe, cierre, selección');
  }
 }finally{harness.close();await browser.close()}
})();