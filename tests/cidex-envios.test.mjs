import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,cid,uid} from './fixture.mjs';

test('Servidor local de Cidex · acceso, atomicidad, revisiones y reintento',async t=>{
 const {db,rpc}=await fixture();t.after(()=>db.close());
 const ok=async(...args)=>{const response=await rpc(...args);assert.equal(response.error,undefined);return response.data};
 const fails=async(code,...args)=>assert.equal((await rpc(...args)).error?.code,code);
 const key='dalbu_cidex_dispositivo',read='dalbu_cidex_foto',write='dalbu_cidex_enviar';
 const actor=uid('operador');
 const device=await ok('operador',key);
 assert.equal(device.usuario,actor);
 assert.equal((await ok('operador',key)).clave,device.clave);
 assert.notEqual((await ok('carga',key)).clave,device.clave);
 await fails('42501','lector',key);
 await ok('admin','dalbu_real_autorizar_inicio',{p_ensayo:cid,p_perfil:null,p_correo_confirmado:null});
 await ok('admin','dalbu_real_fijar_inicio',{p_ensayo:cid,p_fecha:'2025-01-01',p_revision:0});
 const data={p_id:null,p_revision:null,p_dia:1,p_hora:'09:00',p_tratamiento:'Prueba A',p_maceta:5,p_vivos:3,p_en_planta:2,p_muertos:2,p_no_encontrados:0,p_nota:''};
 await ok('operador','dalbu_cidex_guardar',data);
 const args={p_usuario:actor,p_operacion:crypto.randomUUID(),p_inicio:1,p_datos:{...data,p_maceta:2},p_foto:null};
 await fails('42501','carga',write,args);
 await fails('42501','lector',write,{...args,p_usuario:uid('lector')});
 await fails('40001','operador',write,{...args,p_inicio:0});
 await fails('22023','operador',write,{...args,p_foto:'AAAA'});
 assert.equal((await ok('lector','dalbu_cidex_lecturas')).length,1);
 const result=await ok('operador',write,args);
 assert.deepEqual(await ok('operador',write,args),result);
 await fails('40001','operador',write,{...args,p_datos:{...data,p_maceta:3}});
 const loc={p_id:result.id,p_revision:result.revision};
 assert.equal(await ok('lector',read,loc),null);
 await fails('42501','otro',read,loc);
 const correction={...args,p_operacion:crypto.randomUUID(),p_datos:{...args.p_datos,...loc,p_nota:'Nueva revisión'}};
 await ok('operador',write,correction);
 await fails('40001','operador',write,{...correction,p_operacion:crypto.randomUUID()});
 await fails('40001','lector',read,loc);
 assert.equal((await ok('lector','dalbu_cidex_lecturas')).length,2);
 // Permisos por operación y ensayo, incluida la recuperación de recibos tras revocación.
 for(const role of ['otro','sin','lector','archivo','edicion']){
   await fails('42501',role,write,{...args,p_usuario:uid(role)});
 }
 for(const role of ['otro','sin','lector','archivo','carga']){
   await fails('42501',role,write,{...correction,p_usuario:uid(role)});
 }
 await db.query('update dalbutrack_private.dalbu_real_miembros set cargar=false,editar=false where usuario_id=$1 and ensayo_id=$2',[actor,cid]);
 await fails('42501','operador',write,args);
 await fails('42501','operador',key);
 await ok('archivo','dalbu_cidex_archivar',{p_id:result.id,p_revision:2});
 await fails('40001','lector',read,{p_id:result.id,p_revision:3});
 assert.equal((await db.query('select actor from dalbutrack_private.dalbu_cidex_captura_audit where captura_id=$1',[result.id])).rows.length,3);
});
