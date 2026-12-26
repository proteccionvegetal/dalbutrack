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
  assert.ok(m.height<g.roofY(1.5+1.28*m.reach));assert.equal(a.heightCm,305);
 }
});
