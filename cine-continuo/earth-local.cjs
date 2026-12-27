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

 for(const [width,height,first,last] of [[270,480,77,79],[2160,3840,78,176]]){
 const page=await browser.newPage({viewport:{width,height}});
 page.on('pageerror',e=>console.error(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/earth.html');
 await page.waitForFunction(()=>window.readyEarth,null,{timeout:120000});
 for(let i=first;i<last;i++){
 const file=path.join(__dirname,width===270?'test'+i+'.jpg':'cine-2160x3840-8fps/earth/'+String(i).padStart(5,'0')+'.jpg');
 if(fs.existsSync(file))continue;
 const jpg=Buffer.from(await page.evaluate(t=>{setFlight(t);return document.querySelector('canvas').toDataURL('image/jpeg',.96).split(',')[1]},i/176),'base64');
 assert(jpg.length>3000&&jpg.readUInt16BE(jpg.length-2)===0xffd9);
 fs.writeFileSync(file+'.part',jpg);fs.renameSync(file+'.part',file);
 if(i%8===0||width===270)console.log(width,i,new Date());
 }
 await page.close();
 }
 }finally{server.close();if(browser)await browser.close();}
});