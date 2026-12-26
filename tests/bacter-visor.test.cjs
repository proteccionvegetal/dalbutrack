const {test}=require('node:test');
const assert=require('node:assert/strict');
const g=require('../croquis-3d.js');
test('784 números únicos y márgenes del croquis',()=>{
 const ids=new Set();
 for(let b=1;b<=4;b++)for(const p of g.worldRows)ids.add(g.plantNumber(b,p.row,p.plant));
 assert.equal(ids.size,784);assert.equal(Math.max(...ids),784);
 assert.equal(g.plantZ(1),-3.375);assert.equal(g.rowX(7),1.5);
});
test('fecha real, última observación por variable y posición válida',()=>{
 const r={block:1,row:1,plant:1,stage:'VT',observedOn:'2026-01-20'};
 const rows=[{...r,observedOn:'2026-02-30',stage:'R6'},r,{...r,plant:29},{...r,observedOn:'2026-01-19',heightCm:180,stage:'V10'}];
 for(const input of [rows,rows.slice().reverse()]){
  const m=g.parseStageRows(input);assert.equal(m.size,1);
  assert.equal(m.get(1).stage,'VT');assert.equal(g.renderHeight(m.get(1)),null);
 }
});
test('techo, escala común y conservación de la altura',()=>{
 const a={heightCm:305,observedOn:'2026-03-02',heightOn:'2026-03-02'};
 for(const s of ['VE','V1','V22','VT','R1','R6']){
  const m=g.displayModel(s,false,g.renderHeight(a));
  assert.equal(m.height,g.displayModel(s,true,305).height);
  const profile=require('../bacter-maiz.js');
  assert.ok(m.height*profile.shoulder<g.roofY(1.5+1.28*m.reach));
  assert.ok(m.height<g.roofY(1.5+profile.tipWidth*m.reach));
  assert.ok(g.displayModel(s,false,305,false).height<g.roofY(1.5+1.28*m.reach));
  assert.equal(a.heightCm,305);
 }
});

test('el buscador invierte la numeración original de cada bloque',()=>{
 for(let id=1;id<=784;id++){
  const p=g.positionByNumber(id);
  assert.equal(g.plantNumber(p.block,p.row,p.plant),id);
  assert.equal(p.group,g.groupOf(p.plant));
  assert.ok(g.validPosition(p.block,p.row,p.plant));
 }
 for(const id of [0,785,-1,1.1,NaN,'16'])assert.equal(g.positionByNumber(id),null);
});
test('la cubierta se puede seleccionar desde los cuatro alzados',()=>{
 for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2]){
  const project=(x,y,z)=>g.rawProject(x,y,z,yaw,0);
  const hull=g.tunnelHull(project);
  assert.ok(g.pointInPolygon(0,-g.ROOF_HEIGHT+.10,hull));
  assert.ok(!g.pointInPolygon(0,-g.ROOF_HEIGHT-.10,hull));
 }
});

test('envolvente de cada malla en la hilera exterior, incluida la rotación más desfavorable',()=>{
 const T=require('../vendor/three.min.js'),botany=require('../bacter-maiz.js');
 for(const [stage,plant] of Object.entries(g.STAGE_MODELS)){
  if(plant.seed)continue;
  const model=g.displayModel(stage,false,1000);
  for(const level of [0,1,2]){
   const geometry=botany.mesh(T,stage,model,level);
   const vertices=geometry.getAttribute('position'),normal=geometry.getAttribute('normal');
   let maximum=0,minClearance=Infinity;
   for(let i=0;i<vertices.count;i++){
    const r=Math.hypot(vertices.getX(i),vertices.getZ(i))*model.reach;
    const y=.007+(model.height-.007)*vertices.getY(i);
    maximum=Math.max(maximum,y);
    minClearance=Math.min(minClearance,g.roofY(g.rowX(7)+r)-y);
    assert.ok(Number.isFinite(normal.getX(i)+normal.getY(i)+normal.getZ(i)));
   }
   assert.ok(Math.abs(maximum-model.height)<.00001,stage+' altura');
   assert.ok(minClearance>=g.ROOF_CLEARANCE-.00001,stage+' holgura '+minClearance);
   geometry.dispose();
  }
 }
});
test('la altura debajo de la panoja no se reduce por el ancho de las hojas inferiores',()=>{
 assert.equal(g.displayModel('R3',false,182).height,1.82);
 assert.equal(g.displayModel('R3',false,305).scaled,true);
});

// 182 cm must span 1.82 metres at the actual scene scale, not 182 metres.
test('regla del visor individual: conversion de centimetros a pixeles',()=>{
 const {bacterRulerGeometry}=require('../bacter-inspeccion.js');
 const a=bacterRulerGeometry(182,500,200);
 assert.equal(a.pxPerCm,2);
 assert.equal(a.top,136);
 const b=bacterRulerGeometry(12,420,1000);
 assert.equal(b.top,300);
});

test('presupuesto de raster WebGL en PC y movil sin reducir el modelo',()=>{
 assert.equal(g.renderPixelRatio(1366,800,1),1);
 assert.equal(g.renderPixelRatio(390,844,3),1.6);
 const ratio=g.renderPixelRatio(3840,2160,2);
 assert.ok(3840*2160*ratio*ratio<=1600000.000001);
 const inspector=g.renderPixelRatio(1920,1080,2,2,1200000);
 assert.ok(1920*1080*inspector*inspector<=1200000.000001);
});

test('texturas de maiz: UV por vertice y dentro del rango',()=>{
 const T=require('../vendor/three.min.js'),botany=require('../bacter-maiz.js');
 for(const stage of ['VE','V3','R3','R6'])for(const level of [0,1,2]){
  const geo=botany.mesh(T,stage,g.displayModel(stage,false),level);
  const uv=geo.getAttribute('uv');assert.equal(uv.count,geo.getAttribute('position').count);
  for(let i=0;i<uv.count;i++){assert.ok(uv.getX(i)>=0&&uv.getX(i)<=1);assert.ok(uv.getY(i)>=0&&uv.getY(i)<=1)}geo.dispose();
 }
});

test('four rows of contextual maize plots: aligned length, final row uncovered',()=>{
 const p=g.CONTEXT_PLOTS;assert.equal(p.length,12);
 const tunnels=[...g.sceneBlocks(0),...g.OTHER_TUNNELS];
 for(let row=1;row<=4;row++){
  const plots=p.filter(x=>x.row===row);assert.equal(plots.length,3);
  for(const x of plots){
   assert.equal(x.l,g.LENGTH);assert.equal(x.crop,'maiz');assert.equal(x.covered,false);
   assert.ok(x.z>=g.SITE.rear && x.z+x.l<=g.SITE.front);
   assert.equal(tunnels.filter(t=>t.z===x.z+x.l/2).length,row===4?0:4);
  }
 }
 assert.equal(tunnels.length,12);assert.equal(g.worldRows.length*4,784);
});
test('GPS approximate centre pitch and CEV frontage; prior 30 percent path width retained',()=>{
 assert.ok(Math.abs((g.SITE_PATHS[0][3]-g.SITE_PATHS[0][2])/1.6-.3)<1e-8);
 assert.equal(g.GPS_CALIBRATION.approximate,true);
 assert.equal(g.GPS_CALIBRATION.columnPitch,5.9);assert.equal(g.GPS_CALIBRATION.rowPitch,9.5);
 const main=g.BUILDINGS.find(b=>b.kind==='cev');
 assert.equal(main.z,20.5);assert.equal(main.w,11.5);assert.equal(main.d,6.8);
 assert.ok(main.z-main.d/2>g.LENGTH/2);
 assert.ok(g.GPS_TREES.length>0&&g.GPS_ORCHARD.length>0);
});
test('only the middle four tunnels are experimental; outer groups empty and uncovered',()=>{
 const blocks=g.sceneBlocks(0);assert.equal(blocks.length,4);
 assert.ok(blocks.every(b=>b.z===-9.5));
 assert.ok(g.sceneBlocks(0,false).every(b=>b.z===0));
 assert.equal(g.OTHER_TUNNELS.length,8);
 assert.equal(g.OTHER_TUNNELS.filter(b=>b.z===0).length,4);
 assert.equal(g.OTHER_TUNNELS.filter(b=>b.z===-19).length,4);
 assert.ok(g.OTHER_TUNNELS.every(b=>b.covered===false&&b.empty));
 assert.equal(g.sceneBlocks(2)[0].z,0);
});

test('procedural materials deterministic, distinct, opaque and local',()=>{
 const {pixels}=require('../bacter-texturas.js');
 for(const kind of ['grass','darkGrass','earth','drySoil','path','roof','masonry']){
  const a=pixels(kind,32),b=pixels(kind,32);
  assert.deepEqual(a,b);assert.equal(a.color.length,4096);
  assert.equal(a.relief.length,a.color.length);
  for(let i=3;i<a.color.length;i+=4){assert.equal(a.color[i],255);assert.equal(a.relief[i],255)}
  assert.ok(new Set(a.relief).size>20);
 }
 assert.notDeepEqual(pixels('grass',32).color,pixels('earth',32).color);
 assert.throws(()=>pixels('grass',8192));assert.throws(()=>pixels('other',32));
});

test('experimental area omits buildings and clips contextual roads without changing the site',()=>{
 assert.ok(g.AREA_SITE.front<g.SITE.front);
 assert.ok(g.AREA_PATHS.every(p=>p[2]<p[3]&&p[3]<=g.AREA_SITE.front));
 assert.ok(g.CONTEXT_PLOTS.every(p=>p.z+p.l<=g.AREA_SITE.front));
});

test('plano acotado: 8 m por 4.20 m, 7 hileras, 28 posiciones, margenes teoricos',()=>{
 assert.equal(g.WIDTH,4.2);assert.equal(g.LENGTH,8);
 assert.equal(g.ROWS,7);assert.equal(g.PLANTS,28);
 assert.ok(Math.abs(g.ROW_MARGIN-.60)<1e-10);assert.equal(g.PLANT_MARGIN,.625);
 for(let r=1;r<g.ROWS;r++)assert.ok(Math.abs(g.rowX(r+1)-g.rowX(r)-.50)<1e-10);
 for(let n=1;n<g.PLANTS;n++)assert.ok(Math.abs(g.plantZ(n+1)-g.plantZ(n)-.25)<1e-10);
 assert.equal(g.worldRows.length,196);
});

test('PBR photographic assets are embedded and complete, no network URLs',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
 const ctx={window:{}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../bacter-pbr-assets.js'),'utf8'),ctx);
 const assets=ctx.window.BacterPBR;
 assert.deepEqual(Object.keys(assets).sort(),['drySoil','grass','masonry','path','roof']);
 for(const item of Object.values(assets))for(const key of ['color','roughness','normal']){
  assert.ok(item[key].startsWith('data:image/jpeg;base64,'));
  const bytes=Buffer.from(item[key].split(',')[1],'base64');
  assert.equal(bytes[0],255);assert.equal(bytes[1],216);assert.ok(bytes.length<150000);
 }
});
