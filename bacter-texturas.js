'use strict';
// Small deterministic, tileable material maps. Visual context, never field measurements.
(()=>{
 const palette=Object.freeze({
  grass:[[53,72,30],[89,105,47],[133,141,77]],
  darkGrass:[[31,52,19],[61,85,36],[111,128,59]],
  earth:[[72,45,27],[115,80,49],[160,125,82]],
  drySoil:[[106,91,66],[157,143,105],[193,179,142]],
  path:[[98,70,42],[161,131,87],[194,168,124]],
  roof:[[97,102,104],[154,158,157],[202,204,196]],
  masonry:[[122,108,84],[198,184,154],[232,218,187]]
 });
 const mix=(a,b,t)=>a+(b-a)*t,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
 function pixels(kind,size=256,seed=58391){
  if(!palette[kind])throw Error('Material desconocido');
  if(!Number.isInteger(size)||size<16||size>512)throw Error('Resolucion fuera de rango');
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const fields=[4,12,32,64,128].map(s=>({s,a:Float32Array.from({length:s*s},random)}));
  const color=new Uint8Array(size*size*4),relief=new Uint8Array(size*size*4);
  function noise(f,x,y){
   const {s,a}=f,u=x*s/size,v=y*s/size,ix=Math.floor(u),iy=Math.floor(v);
   let p=u-ix,q=v-iy;p=p*p*(3-2*p);q=q*q*(3-2*q);
   const at=(dx,dy)=>a[((iy+dy)%s)*s+(ix+dx)%s];
   return mix(mix(at(0,0),at(1,0),p),mix(at(0,1),at(1,1),p),q);
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const [a,b,c,d,e]=fields.map(f=>noise(f,x,y)),grain=random();
   let v=.34*a+.29*b+.13*c+.10*d+.09*e+.05*grain;
   let h=.28*b+.31*d+.30*e+.11*grain;
   if(kind==='grass'||kind==='darkGrass'){
    v=clamp(v+(c>.65?.10:0)-(d<.18?.10:0));
    h=clamp(h+(e>.76?.16:0));
   }else if(kind==='path'){
    const across=(y+.5)/size;
    const rut=Math.exp(-((across-.28)**2)/.006)+Math.exp(-((across-.72)**2)/.006);
    const edge=Math.max(0,1-Math.min(across,1-across)*9);
    v=clamp(v+.07-rut*.13-edge*.12);
    h=clamp(.42*h+.25+.12*grain-rut*.075);
   }else if(kind==='roof'){
    const rib=.5+.5*Math.cos(2*Math.PI*x/size*16);
    v=clamp(v*.67+.18+rib*.13);h=clamp(.28+.52*rib+.16*h);
   }else if((kind==='earth'||kind==='drySoil')){
    v=clamp(v+(grain>.96?.20:0)-(grain<.065?.17:0));
    h=clamp(.23*b+.25*c+.32*e+.20*grain);
   }
   const k=(y*size+x)*4,t=clamp(v)*2,i=t>=1?1:0,p=t-i;
   for(let j=0;j<3;j++){color[k+j]=Math.round(mix(palette[kind][i][j],palette[kind][i+1][j],p));relief[k+j]=Math.round(255*h)}
   color[k+3]=relief[k+3]=255;
  }
  return {color,relief,size};
 }
 const api=Object.freeze({pixels});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else globalThis.BacterTexturas=api;
})();
