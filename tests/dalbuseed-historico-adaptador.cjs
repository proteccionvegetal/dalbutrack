const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
vm.runInThisContext(fs.readFileSync('dalbuseed/modelo.js','utf8'));
vm.runInThisContext(fs.readFileSync('dalbuseed/historico-adaptador.js','utf8'));
const ficticio={repeticion:99,nombre:'Ficticio',titulo:'Registro de prueba',fuente:'Ficticio.xlsx',sha256:'a'.repeat(64),matrices:['VE','V1','V2','V3'].flatMap(estadio=>[1,2,3].map(tratamiento_id=>({estadio,tratamiento_id,tratamiento:'Grupo '+tratamiento_id,hoja:'Fixture',fila_cabecera:9,col_primera:4,fecha_cabecera:null,fecha_matriz:null,hora_inicio:null,rondas:Array.from({length:24},(_,i)=>[10+i,i===0?'Dia 1':i===12?'Dia 2':i===16?'Dia 3':i>=20?'Dia '+(i-16):null,'09:00:00','0.5','float','0.5',estadio==='VE'&&tratamiento_id===1&&i>0&&i!==2?'011111111111111':'111111111111111'])})))};
const raw=process.env.PRIVATE_JSON?JSON.parse(fs.readFileSync(process.env.PRIVATE_JSON,'utf8')):ficticio,x=DalbuSeedHistorico.proyectar(raw,raw.repeticion);
assert.equal(Object.keys(x.data.rows).length,4320);assert.equal(x.data.plan.VE[0].h,0.5);
for(const matrix of raw.matrices)for(const [i,r] of matrix.rondas.entries())for(const [j,b] of [...r[6]].entries()){
 const row=x.data.rows[Espomero.key({p:'thiodicarb',s:matrix.estadio,h:DalbuSeedHistorico.horas[i],g:['testigo','baja','alta'][matrix.tratamiento_id-1],n:j+1})];
 assert.ok(row);assert.equal(row.original.estado,Number(b));assert.equal(row.at,null);assert.equal(row.original.reloj,r[2]);assert.equal(row.original.serial,r[5]);assert.equal(row.original.fecha_matriz,matrix.fecha_matriz);
}
assert.equal(Object.values(x.data.rows).filter(r=>r.note).length,1);
const mal=structuredClone(raw);mal.matrices[0].rondas[0][6]='011';assert.throws(()=>DalbuSeedHistorico.proyectar(mal,raw.repeticion));
assert.equal(DalbuSeedHistorico.csv(Object.values(x.data.rows)).split('\r\n').length,4321);
if(process.env.R_INPUT)fs.writeFileSync(process.env.R_INPUT,DalbuSeedHistorico.csv(Object.values(x.data.rows)));
console.log('PASS: 4320 originales cotejados, fecha/reloj/serial, 0.5h, una reversión');
