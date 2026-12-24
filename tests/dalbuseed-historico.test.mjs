import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,uid} from './fixture.mjs';
const {db}=await fixture({propuesta:false});
const migration=readFileSync(new URL('../supabase/dalbu-seed-historico.sql',import.meta.url),'utf8');
await db.exec(migration);
const matrices=['VE','V1','V2','V3'].flatMap(estadio=>[1,2,3].map(tratamiento_id=>({estadio,tratamiento_id,tratamiento:'Grupo sintético '+tratamiento_id,hoja:'Ficticio',fila_cabecera:9,col_primera:4,fecha_cabecera:null,fecha_matriz:null,hora_inicio:null,rondas:Array.from({length:24},(_,i)=>[10+i,null,'09:00:00',i===0?'0.5':'2','float','0.5',i===1?'011111111111111':'111111111111111'])})));
const insert="insert into dalbutrack_private.dalbu_seed_historico values (99,'Prueba ficticia','Título de prueba','ficticio',repeat('f',64),$1::jsonb)";
await db.query(insert,[JSON.stringify(matrices)]);
const q=(role,sql,pgrole='authenticated')=>db.transaction(async tx=>{await tx.query("select set_config('fixture.uid',$1,true)",[role?uid(role):'']);await tx.exec('set local role '+pgrole);return tx.query(sql);});
for(const role of ['lector','carga','edicion','archivo','sin','operador','otro',null])for(const sql of ['select public.dalbu_seed_historico_listar()','select public.dalbu_seed_historico_leer(99)'])await assert.rejects(q(role,sql),{code:'42501'});
await assert.rejects(q(null,'select public.dalbu_seed_historico_leer(99)','anon'),{code:'42501'});
assert.equal((await q('admin','select public.dalbu_seed_historico_listar() v')).rows[0].v[0].cantidad,4320);
assert.deepEqual((await q('admin','select public.dalbu_seed_historico_leer(99) v')).rows[0].v.matrices,matrices);
await assert.rejects(q('admin','select * from dalbutrack_private.dalbu_seed_historico'),{code:'42501'});
await assert.rejects(db.query("update dalbutrack_private.dalbu_seed_historico set nombre='cambio'"),{code:'42501'});
await assert.rejects(db.query("delete from dalbutrack_private.dalbu_seed_historico"),{code:'42501'});
for(const change of ["banned_until=now()+interval '1 hour'","email_confirmed_at=null","is_anonymous=true"]){await db.query("update auth.users set "+change+" where id=$1",[uid('admin')]);await assert.rejects(q('admin','select public.dalbu_seed_historico_leer(99)'),{code:'42501'});await db.query("update auth.users set banned_until=null,email_confirmed_at=now(),is_anonymous=false where id=$1",[uid('admin')]);}
const bad=structuredClone(matrices);bad[0].rondas[0][6]='211111111111111';await assert.rejects(db.query(insert.replace('99','98'),[JSON.stringify(bad)]),{code:'23514'});
await db.exec(migration);
if(process.env.PRIVATE_SEED){
 const sql=readFileSync(process.env.PRIVATE_SEED,'utf8');
 await db.exec(sql);await db.exec(sql);
 const x=(await q('admin','select public.dalbu_seed_historico_leer(2) v')).rows[0].v;
 const expected=JSON.parse(readFileSync(process.env.PRIVATE_JSON,'utf8'));assert.deepEqual(x,expected);
 const d=(await db.query('select md5(matrices::text) v from dalbutrack_private.dalbu_seed_historico where repeticion=2')).rows[0].v;
 console.log('Private seed verified; digest',d);
}
await db.close();console.log('PASS synthetic RLS, revoked/invalid actors, immutable rows, exact matrices');
