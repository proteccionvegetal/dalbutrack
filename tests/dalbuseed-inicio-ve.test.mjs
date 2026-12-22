import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {PGlite}=process.env.PGLITE_PATH?await import(process.env.PGLITE_PATH):createRequire(import.meta.url)('@electric-sql/pglite');
const pg=new PGlite();
try{
 await pg.exec("create role anon; create role authenticated; create role service_role;create schema dalbutrack_private;create table public.dalbuseed_ensayos(id integer primary key,estado jsonb);insert into public.dalbuseed_ensayos values (1,'{}'), (2,'{\"rows\":{\"vieja\":{}}}');");
 const sql=readFileSync(new URL('../supabase/dalbuseed-inicio-ve.sql',import.meta.url),'utf8');
 await pg.exec(sql);await pg.exec(sql);
 const save=(id,VE,rows,otras={})=>pg.query('update public.dalbuseed_ensayos set estado=$2::jsonb where id=$1',[id,JSON.stringify({dates:{VE,...otras},rows})]);
 await assert.rejects(save(1,'',{nueva:{s:'VE'}}),e=>e.code==='22023');
 await assert.rejects(save(1,'2026-12-21T13:00',{nueva:{s:'VE'}}),e=>e.code==='22023');
 await assert.rejects(save(1,'2026-02-31T13:00',{}));
 await save(1,'2026-12-21T13:00',{});
 await save(1,'2026-12-21T13:00',{nueva:{s:'VE'}});
 const rows={nueva:{s:'VE'}};
 const fechas={};
 for(const stage of ['V1','V2','V3']){
  const id='nueva_'+stage;
  await assert.rejects(save(1,'2026-12-21T13:00',{...rows,[id]:{s:stage}},fechas),e=>e.code==='22023');
  fechas[stage]='2026-12-22T13:00';
  await assert.rejects(save(1,'2026-12-21T13:00',{...rows,[id]:{s:stage}},fechas),e=>e.code==='22023');
  await save(1,'2026-12-21T13:00',rows,fechas);
  rows[id]={s:stage};await save(1,'2026-12-21T13:00',rows,fechas);
 }
 await assert.rejects(save(2,'',{vieja:{}},{V1:'2026-12-22T13:00'}),e=>e.code==='22023');

 await assert.rejects(save(1,'',{nueva:{s:'VE'}}),e=>e.code==='22023');
 await save(2,'',{vieja:{corregida:true}});
 await assert.rejects(save(2,'',{vieja:{},nueva:{}}),e=>e.code==='22023');
 console.log('VE obligatorio antes de nuevas lecturas; el historial se conserva.');
}finally{await pg.close()}
