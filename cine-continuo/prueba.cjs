const {chromium}=require('playwright'), http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert');
const server=http.createServer((req,res)=>{
 const file=path.resolve(__dirname,'.'+new URL(req.url,'http://localhost').pathname);
 if(!file.startsWith(__dirname+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html'})[path.extname(file)]||'application/octet-stream');
 res.setHeader('Content-Length',fs.statSync(file).size);fs.createReadStream(file).pipe(res);
});
server.listen(0,'127.0.0.1',async()=>{
 let browser;
 try{
 browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 for(let [width,height] of [[1200,720],[360,800]]){
 const page=await browser.newPage({viewport:{width,height},isMobile:width<500,hasTouch:width<500});
 page.on('pageerror',e=>console.error(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/viewer.html');
 await page.waitForFunction(()=>window.ready3D,null,{timeout:120000});
 const before=await page.evaluate(()=>stats());console.log(width,before);
 assert.equal(before.groups.BakedMaizCercano,784);
 await page.screenshot({path:path.join(__dirname,'vista-'+width+'.jpg')});
 const pos=()=>page.evaluate(()=>stats().eye);
 const start=await pos();
 await page.mouse.move(width/2,height/2);await page.mouse.down();await page.mouse.move(width*.7,height*.55,{steps:5});await page.mouse.up();
 await page.mouse.wheel(0,-260);await page.waitForTimeout(700);
 assert.notDeepEqual(start,await pos());assert.ok(await page.evaluate(()=>stats().distance)<before.distance);
 await page.locator('[data-view=inside]').click();
 await page.waitForTimeout(500);
 await page.screenshot({path:path.join(__dirname,'interior-'+width+'.jpg')});
 console.log('OK giro, zoom, interior',width);await page.close();
 }
 }finally{server.close();if(browser)await browser.close();}
});