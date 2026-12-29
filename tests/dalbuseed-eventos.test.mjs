import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,uid} from './fixture.mjs';
const {db}=await fixture({propuesta:false});
try{
const migration=readFileSync(new URL('../supabase/dalbu-seed-eventos.sql',import.meta.url),'utf8');
await db.exec(migration);
const etapas=['VE','V1','V2','V3'],grupos=['testigo','baja','alta'];
const eventos=etapas.flatMap(estadio=>grupos.flatMap(grupo=>Array.from({length:15},(_,i)=>({estadio,grupo,id:i+1,hora:168,evento:0}))));
const matrices=etapas.flatMap(estadio=>grupos.map(grupo=>({estadio,grupo,fuente:'Ficticia.xlsx',sha256:'a'.repeat(64),hoja:'Ficticia',fila_cabecera:8,col_primera:2,fecha_literal:'ficticia',n_total:15,n_analizado:15,rondas:[{fila:9,hora:0,rotulo:'0',valores:Array(15).fill(1)},{fila:10,hora:168,rotulo:'168',valores:Array(15).fill(1)}]})));
const insert="insert into dalbutrack_private.dalbu_seed_resultados_eventos values ($1,'clothianidin','Ficticia','Título de prueba','Ficticia.xlsx',repeat('f',64),'Datos ficticios',$2::jsonb,$3::jsonb)";
await db.query(insert,['ficticia',JSON.stringify(eventos),JSON.stringify(matrices)]);
const q=(role,sql,pgrole='authenticated')=>db.transaction(async tx=>{await tx.query("select set_config('fixture.uid',$1,true)",[role?uid(role):'']);await tx.exec('set local role '+pgrole);return tx.query(sql);});
for(const role of ['lector','carga','edicion','archivo','sin','operador','otro',null])for(const sql of ['select public.dalbu_seed_eventos_listar()',"select public.dalbu_seed_eventos_leer('ficticia')"])await assert.rejects(q(role,sql),{code:'42501'});
await assert.rejects(q(null,"select public.dalbu_seed_eventos_leer('ficticia')",'anon'),{code:'42501'});
assert.equal((await q('admin','select public.dalbu_seed_eventos_listar() v')).rows[0].v[0].cantidad,180);
assert.deepEqual((await q('admin',"select public.dalbu_seed_eventos_leer('ficticia') v")).rows[0].v.matrices,matrices);
await assert.rejects(q('admin','select * from dalbutrack_private.dalbu_seed_resultados_eventos'),{code:'42501'});
await assert.rejects(db.query("update dalbutrack_private.dalbu_seed_resultados_eventos set nombre='cambio'"),{code:'42501'});
await assert.rejects(db.query("delete from dalbutrack_private.dalbu_seed_resultados_eventos"),{code:'42501'});
for(const change of ["banned_until=now()+interval '1 hour'","email_confirmed_at=null","is_anonymous=true"]){await db.query("update auth.users set "+change+" where id=$1",[uid('admin')]);await assert.rejects(q('admin',"select public.dalbu_seed_eventos_leer('ficticia')"),{code:'42501'});await db.query("update auth.users set banned_until=null,email_confirmed_at=now(),is_anonymous=false where id=$1",[uid('admin')]);}
const bad=structuredClone(matrices);bad[0].rondas[0].valores[0]=2;await assert.rejects(db.query(insert,['incorrecta',JSON.stringify(eventos),JSON.stringify(bad)]),{code:'23514'});
const bad2=structuredClone(eventos);bad2[0].id=16;await assert.rejects(db.query(insert,['incorrecta',JSON.stringify(bad2),JSON.stringify(matrices)]),{code:'23514'});
await db.exec(migration);
console.log('PASS: registro admin-only, datos ficticios, cuentas revocadas, inmutabilidad, validación de matrices/eventos e idempotencia.');
}finally{await db.close();}
