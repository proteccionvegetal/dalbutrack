// Integration QA, isolated PGlite. Every reading is fictitious.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,cid,uid} from './fixture.mjs';

const scope='d3fbf7b4-53ea-42dc-a917-01de8fdd235e';
const times=[30,60,120,180,1440,2880,4320,10080];
const dates=new Map(times.map(t=>[t,'Momento '+t]));
const regs=Array.from({length:8},(_,i)=>i+1).flatMap(tratamiento_id=>
 Array.from({length:5},(_,i)=>i+1).flatMap(unidad=>times.map(tiempo_min=>({
  tratamiento_id,tratamiento:'Grupo ficticio '+tratamiento_id,unidad,tiempo_min,
  tiempo:dates.get(tiempo_min),vivos:3,muertos:2,total_archivo:5,control_pct_archivo:40,
  fila_origen:(tratamiento_id-1)*5+unidad+2,reloj_archivo:null,alerta:null,total_analitico:null,motivo_ajuste:null
 }))));
regs[16]={...regs[16],vivos:4,alerta:'Ejemplo ficticio: ajuste confirmado.',total_analitico:6,motivo_ajuste:'Denominador de ejemplo confirmado.'};
regs[80]={...regs[80],muertos:0,alerta:'Ejemplo ficticio: excepción de lectura.'};
assert.equal(regs.length,320);
const {db,rpc}=await fixture({propuesta:false});
const schema=readFileSync(new URL('../supabase/dalbu-mambrin-tesis.sql',import.meta.url),'utf8');
const count=async(t)=>(await db.query('select count(*)::integer as n from '+t)).rows[0].n;
async function as(role,who,sql,args=[],anonClaim=false){
 return db.transaction(async tx=>{
  await tx.query("select set_config('fixture.uid',$1,true),set_config('fixture.anon',$2,true)",[who?uid(who):'',anonClaim?'true':'false']);
  await tx.exec('set local role '+role);
  return (await tx.query(sql,args)).rows;
 });
}
async function denied(fn){await assert.rejects(fn,e=>e.code==='42501');}
const read=who=>as('authenticated',who,'select public.dalbu_mambrin_leer(1) as dato');
const list=who=>as('authenticated',who,'select * from public.dalbu_mambrin_listar()');
const load=(p=regs,rep=1)=>db.query('select dalbutrack_private.dalbu_mambrin_importar($1,$2,$3,$4,$5::jsonb) as nueva',
 [rep,'Tesis ficticia – repetición '+rep,'origen ficticio','a'.repeat(64),JSON.stringify(p)]);

try{
 // An unrelated note is retained byte for byte by the new migration.
 const note=await rpc('admin','dalbu_real_guardar',{p_ensayo:cid,p_id:null,p_revision:0,p_fecha:'2026-01-01',p_referencia:'Prueba aislada',p_observacion:'Ficticia'});
 assert.ok(note.data?.id);
 const prior=await rpc('admin','dalbu_real_listar',{p_ensayo:cid});
 const members=await count('dalbutrack_private.dalbu_real_miembros');
 const captures=await count('dalbutrack_private.dalbu_cidex_capturas');
 const scopes=await count('dalbutrack_private.dalbu_real_revistas');
 await db.exec(schema);
 await db.exec("grant usage on schema dalbutrack_private to authenticated,anon,service_role");
 assert.equal(await count('dalbutrack_private.dalbu_real_miembros'),members);
 assert.equal(await count('dalbutrack_private.dalbu_real_revistas'),scopes+1);
 assert.equal(await count('dalbutrack_private.dalbu_cidex_capturas'),captures);
 assert.deepEqual(await rpc('admin','dalbu_real_listar',{p_ensayo:cid}),prior);
 assert.equal((await db.query('select count(*)::integer n from dalbutrack_private.dalbu_real_inicio_estado where ensayo_id=$1 and fecha is null and revision=0',[scope])).rows[0].n,1);
 assert.ok((await rpc('admin','dalbu_real_acceso')).data.some(x=>x.ensayo_id===scope));
 assert.ok(!(await rpc('lector','dalbu_real_acceso')).data.some(x=>x.ensayo_id===scope));

 // Strict grid and shape validation; warnings are retained, never corrected.
 assert.equal((await load()).rows[0].nueva,true);
 assert.equal((await load()).rows[0].nueva,false);
 assert.equal(await count('dalbutrack_private.dalbu_mambrin_repeticiones'),1);
 for(const invalid of [
  regs.slice(0,319),
  [...regs.slice(0,319),regs[0]],
  [{...regs[0],tratamiento_id:9},...regs.slice(1)],
  [{...regs[0],unidad:'1'},...regs.slice(1)],
  [{...regs[0],alerta:{}},...regs.slice(1)],
  [{...regs[0],tiempo_min:999},...regs.slice(1)],
  [{...regs[0],fila_origen:999},...regs.slice(1)],
  [{...regs[0],otro:'dato extra'},...regs.slice(1)],
  [{...regs[0],total_analitico:5,motivo_ajuste:null},...regs.slice(1)],
  [{...regs[0],total_analitico:null,motivo_ajuste:'Sin ajuste'},...regs.slice(1)],
  [{...regs[0],total_analitico:6,motivo_ajuste:'No coincide'},...regs.slice(1)],
  [{...regs[0],total_analitico:0,motivo_ajuste:'No es positivo'},...regs.slice(1)],
  [{...regs[0],total_analitico:5,motivo_ajuste:'  '},...regs.slice(1)],
  [{...regs[0],total_analitico:5.5,motivo_ajuste:'No entero'},...regs.slice(1)]
 ])await assert.rejects(()=>load(invalid,2),e=>e.code==='22023');
 await assert.rejects(()=>load([{...regs[0],vivos:4},...regs.slice(1)]),e=>e.code==='23505');
 assert.equal(await count('dalbutrack_private.dalbu_mambrin_repeticiones'),1);
 assert.deepEqual(await list('admin'),[{repeticion:1,nombre:'Tesis ficticia – repetición 1',fuente:'origen ficticio',sha256:'a'.repeat(64),cantidad:320}]);
 const first=(await read('admin'))[0].dato;
 assert.equal(first.repeticion,1);
 assert.deepEqual(first.registros,regs);
 assert.deepEqual(Object.keys(first).sort(),['repeticion','nombre','fuente','sha256','registros'].sort());
 assert.equal((await as('authenticated','admin','select public.dalbu_mambrin_leer(2) as dato'))[0].dato,null);

 for(const who of ['lector','carga','edicion','archivo','operador','otro','sin',null]){
  await denied(()=>read(who)); await denied(()=>list(who));
 }
 for(const role of ['anon','service_role']){
  await denied(()=>as(role,'admin','select public.dalbu_mambrin_leer(1)'));
  await denied(()=>as(role,'admin','select * from public.dalbu_mambrin_listar()'));
 }
 for(const role of ['authenticated','anon','service_role']){
  await denied(()=>as(role,'admin','select * from dalbutrack_private.dalbu_mambrin_repeticiones'));
  await denied(()=>as(role,'admin','select dalbutrack_private.dalbu_mambrin_importar($1,$2,$3,$4,$5::jsonb)',[2,'x','x','a'.repeat(64),JSON.stringify(regs)]));
 }
 const tableinfo=(await db.query("select relrowsecurity from pg_class where oid='dalbutrack_private.dalbu_mambrin_repeticiones'::regclass")).rows;
 assert.equal(tableinfo[0].relrowsecurity,true);
 await assert.rejects(()=>db.exec("update dalbutrack_private.dalbu_mambrin_repeticiones set nombre='cambiado'"),e=>e.code==='55000');
 await assert.rejects(()=>db.exec("delete from dalbutrack_private.dalbu_mambrin_repeticiones"),e=>e.code==='55000');
 await assert.rejects(()=>db.exec("truncate dalbutrack_private.dalbu_mambrin_repeticiones"),e=>e.code==='55000');

 // The existing grant/revoke feature works, without assigning original Cidex.
 const actor=uid('sin');
 await db.query('insert into dalbutrack_private.perfil_permiso_pausado(catalogo_id,perfil_id,ver,cargar,editar,borrar,calendario) values($1,$2,true,false,false,false,false)',[scope,actor]);
 assert.equal((await as('authenticated','admin','select public.dalbu_real_aplicar_permiso($1,$2,$3) as ok',[actor,scope,'sin@example.test']))[0].ok,true);
 const rights=(await rpc('sin','dalbu_real_acceso')).data;
 assert.equal(rights.length,1); assert.equal(rights[0].ensayo_id,scope);
 assert.deepEqual((await read('sin'))[0].dato,first);
 assert.equal((await list('sin'))[0].cantidad,320);

 await db.query("update auth.users set banned_until=now()+interval '1 day' where id=$1",[actor]);
 await denied(()=>read('sin')); await denied(()=>list('sin'));
 await db.query('update auth.users set banned_until=null,email_confirmed_at=null where id=$1',[actor]);
 await denied(()=>read('sin')); await denied(()=>list('sin'));
 await db.query('update auth.users set email_confirmed_at=now(),is_anonymous=true where id=$1',[actor]);
 await denied(()=>read('sin')); await denied(()=>list('sin'));
 await db.query('update auth.users set is_anonymous=false where id=$1',[actor]);
 await db.exec("create or replace function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('is_anonymous', coalesce(current_setting('fixture.anon',true),'false')='true')$$");
 await denied(()=>as('authenticated','sin','select public.dalbu_mambrin_leer(1)',[],true));
 await denied(()=>as('authenticated','admin','select * from public.dalbu_mambrin_listar()',[],true));
 assert.deepEqual((await read('sin'))[0].dato,first);

 await db.query('update dalbutrack_private.perfil_permiso_pausado set ver=false where catalogo_id=$1 and perfil_id=$2',[scope,actor]);
 assert.equal((await as('authenticated','admin','select public.dalbu_real_aplicar_permiso($1,$2,$3) as ok',[actor,scope,'sin@example.test']))[0].ok,true);
 await denied(()=>read('sin')); await denied(()=>list('sin'));
 assert.deepEqual((await read('admin'))[0].dato,first);
 assert.deepEqual(await rpc('admin','dalbu_real_listar',{p_ensayo:cid}),prior);
 console.log('OK: 320 observaciones ficticias; grilla/ACL/identidad/revocación/RLS/inmutabilidad/carga idempotente/ensayos previos.');
}finally{await db.close();}
