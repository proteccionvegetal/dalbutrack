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


 const preview=process.argv.includes('--preview'), fps=24;
 const [width,height]=preview?[270,480]:[2160,3840];
 const page=await browser.newPage({viewport:{width,height}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await page.goto('http://127.0.0.1:'+server.address().port+'/viewer.html?film=1&aa=1');
 await page.waitForFunction(()=>window.ready3D,null,{timeout:180000});
 console.log(await page.evaluate(()=>stats()));
 assert(await page.evaluate(()=>!!window.doorMesh),'No se encontró la malla móvil');
 const earthalt=t=>2e7*Math.exp(Math.log(250/2e7)*(t/22)**2*(3-2*t/22));
 const ts=[0,4,8,12,17,21,25,28,33,37,39,42];
const eye=[[-18,earthalt(18),21.10],[-18,250,21.10],[-18,108,30],[-18,52,30],[-18,24,21],[-9.8,5.5,1.2],[-8.85,1.85,-4.2],[-8.85,1.68,-6.15],[-8.80,1.62,-9.2],[-8.85,1.66,-12.1],[-8.85,1.90,-14.5],[-15,20,-22]];
const focus=[[-18,0,21],[-18,0,21],[-14,0,8],[-6,0,-2],[-3,.8,-7],[-8.85,1.2,-10],[-8.85,1.15,-11],[-8.85,1,-12.4],[-8.85,1.12,-13.7],[-8.85,1.18,-16.3],[-8.85,1.4,-18],[-6,1,-5]];
const lens=[50,50,48,46,47,53,55,52,52,54,54,48];
 function spline(y){
  const h=ts.slice(1).map((t,i)=>t-ts[i]),d=h.map((x,i)=>(y[i+1]-y[i])/x);
  function edge(a,b,u,v){
    let r=((2*a+b)*u-a*v)/(a+b);
    if(r*u<=0)return 0;
    return u*v<0&&Math.abs(r)>3*Math.abs(u)?3*u:r;
  }
  const slopes=ts.map((t,i)=>{
   if(!i)return edge(h[0],h[1],d[0],d[1]);
   if(i===h.length)return edge(h[i-1],h[i-2],d[i-1],d[i-2]);
   if(d[i-1]*d[i]<=0)return 0;
   const a=2*h[i]+h[i-1],b=h[i]+2*h[i-1];
   return (a+b)/(a/d[i-1]+b/d[i]);
  });
  return t=>{
    let i=ts.findIndex(v=>v>t)-1;
    if(i<0)return y.at(-1);
    let s=(t-ts[i])/h[i];
    return y[i]+(y[i+1]-y[i])*s*s*(3-2*s)+s*(1-s)*h[i]*((1-s)*slopes[i]-s*slopes[i+1]);
  }
 }
 const vec=a=>[0,1,2].map(i=>spline(a.map(p=>p[i])));
 const e=vec(eye),f=vec(focus),l=spline(lens);
 const times=preview?[0,4,8,12,17,21,25,27,30,34,38,41.9]:Array.from({length:42*fps},(_,i)=>i/fps);
 const folder=path.join(__dirname,preview?'prueba-puertas':'cine-2160x3840-24fps-puertas','ground');
 fs.mkdirSync(folder,{recursive:true});
 for(const [i,t] of times.entries()){
  const file=path.join(folder,String(i).padStart(5,'0')+'.jpg');
  if(fs.existsSync(file))continue;
  if(!preview&&i<=540&&fs.existsSync(path.join(__dirname,'cine-2160x3840-24fps','ground',path.basename(file)))){
   fs.copyFileSync(path.join(__dirname,'cine-2160x3840-24fps','ground',path.basename(file)),file);continue;
  }
  const jpg=Buffer.from(await page.evaluate(a=>{setCamera(...a);return document.querySelector('canvas').toDataURL('image/jpeg',.96).split(',')[1]},[e.map(g=>g(t)),f.map(g=>g(t)),l(t),t]),'base64');
  assert(!errors.length&&jpg.length>3000&&jpg.readUInt16BE(jpg.length-2)===0xffd9);
  fs.writeFileSync(file+'.part',jpg);fs.renameSync(file+'.part',file);
  if(i%48===0||preview)console.log(width,i,new Date());
 }
 await page.close();
 }finally{server.close();if(browser)await browser.close();}
});