import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,cid,bac,uid} from './fixture.mjs';
const {db,rpc}=await fixture();
try{
 await db.query('update dalbutrack_private.permiso_catalogo_pausado set nombre=(select nombre from dalbutrack_private.dalbu_real_revistas where ensayo_id=$1) where id=$1',[cid]);
 const consulta=async rol=>(await rpc(rol,'dalbu_real_acceso')).data;
 const before=await consulta('operador'), otro=await consulta('otro');
 const miembros=(await db.query('select * from dalbutrack_private.dalbu_real_miembros order by ensayo_id,usuario_id')).rows;
 const script=readFileSync(new URL('../supabase/dalbu-cidex-nombre.sql',import.meta.url),'utf8');
 await db.exec(script);await db.exec(script);
 assert.deepEqual((await consulta('operador')).sort((a,b)=>a.ensayo_id.localeCompare(b.ensayo_id)),before.map(x=>x.ensayo_id===cid?{...x,nombre:'DalbuCidex'}:x).sort((a,b)=>a.ensayo_id.localeCompare(b.ensayo_id)));
 assert.equal(otro[0].ensayo_id,bac);assert.deepEqual(await consulta('otro'),otro);
 assert.deepEqual(await consulta('sin'),[]);
 assert.deepEqual((await db.query('select * from dalbutrack_private.dalbu_real_miembros order by ensayo_id,usuario_id')).rows,miembros);
 const catalogo=await db.transaction(async tx=>{
  await tx.query("select set_config('fixture.uid',$1,true)",[uid('admin')]);
  await tx.exec('set local role authenticated');
  return (await tx.query("select nombre from public.dalbu_perfil_permisos_pausados($1) where ensayo_id=$2",[uid('operador'),cid])).rows[0].nombre;
 });
 assert.equal(catalogo,'DalbuCidex');
 console.log('OK: nombre de DalbuCidex corregido en permisos y acceso; mismos permisos');
}finally{await db.close()}
