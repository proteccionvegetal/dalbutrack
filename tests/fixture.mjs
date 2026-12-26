// Base efímera, sin conexión a Supabase. Ningún secreto, sesión o registro real.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
export const cid='7a27b03a-ef3c-4dc9-a55e-fca8693d5541',bac='37a34d12-fb56-437d-a3d8-ff394791bd0f';
export const roles=['admin','lector','carga','edicion','archivo','sin','operador','otro'];
export const uid=r=>'11111111-1111-4111-8111-00000000000'+roles.indexOf(r);
export async function fixture({propuesta=true,bacterVisor=false}={}){
 const {PGlite}=process.env.PGLITE_PATH?await import(process.env.PGLITE_PATH):createRequire(import.meta.url)('@electric-sql/pglite');
 const db=new PGlite();
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema auth;create schema dalbutrack_private;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz default now(),is_anonymous bool default false,banned_until timestamptz);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('fixture.uid',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
 create table public.dalbuseed_admins(usuario_id uuid);
 create function public.dalbuseed_es_admin() returns boolean language sql security definer as $$select exists(select from public.dalbuseed_admins where usuario_id=auth.uid())$$;
 create table dalbutrack_private.cidex_directorio(id uuid primary key,correo text);
 create table dalbutrack_private.perfil_cuenta_verificada(perfil_id uuid,usuario_id uuid);
 create table dalbutrack_private.permiso_catalogo_pausado(id uuid primary key,nombre text);
 create table dalbutrack_private.perfil_permiso_pausado(catalogo_id uuid,perfil_id uuid,ver bool,cargar bool,editar bool,borrar bool,calendario bool);
 insert into dalbutrack_private.permiso_catalogo_pausado values ('${cid}','C'),('${bac}','B');
 `);
 for(const file of ['registros-reales','fecha-inicio','cidex-captura','bacter-plantas']){
  await db.exec(readFileSync(new URL('../supabase/dalbu-'+file+'.sql',import.meta.url),'utf8'));
 }
 if(bacterVisor)await db.exec(readFileSync(new URL('../supabase/dalbu-bacter-visor.sql',import.meta.url),'utf8'));
 await db.exec(readFileSync(new URL('../supabase/dalbu-cidex-catalogo.sql',import.meta.url),'utf8'));
 await db.exec(readFileSync(new URL('../supabase/dalbu-cidex-catalogo-v2.sql',import.meta.url),'utf8'));
 if(propuesta)await db.exec(readFileSync(new URL('./cidex-propuesta.sql',import.meta.url),'utf8'));
 for(const r of roles){
  const id=uid(r);
  await db.query("insert into auth.users(id,email) values ($1,$2)",[id,r+'@example.test']);
  await db.query('insert into dalbutrack_private.cidex_directorio values ($1,$2)',[id,r+'@example.test']);
  await db.query('insert into dalbutrack_private.perfil_cuenta_verificada values ($1,$1)',[id]);
  if(r==='admin')await db.query('insert into public.dalbuseed_admins values ($1)',[id]);
  else if(r!=='sin')for(const scope of r==='otro'?[bac]:[cid,bac])
    await db.query('insert into dalbutrack_private.dalbu_real_miembros values ($1,$2,$2,$3,$4,$5)',[scope,id,...['carga','edicion','archivo'].map(x=>x===r||r==='operador')]);
 }
 const allowed=new Set(['dalbu_cidex_catalogo_v2','dalbu_cidex_editar_tratamiento','dalbu_cidex_catalogo','dalbu_cidex_agregar_tratamiento','dalbu_cidex_foto','dalbu_cidex_enviar','dalbu_cidex_dispositivo','dalbu_real_acceso','dalbu_real_inicio','dalbu_real_autorizar_inicio','dalbu_real_fijar_inicio','dalbu_real_listar','dalbu_real_guardar','dalbu_real_archivar','dalbu_cidex_lecturas','dalbu_cidex_guardar','dalbu_cidex_archivar','dalbu_bacter_plantas','dalbu_bacter_guardar','dalbu_bacter_archivar','dalbuseed_es_admin']);
 if(bacterVisor)for(const name of ['dalbu_bacter_visor','dalbu_bacter_lote','dalbu_bacter_imagen'])allowed.add(name);
 async function rpc(role,name,args={}){
  if(!roles.includes(role)||!allowed.has(name)||Object.keys(args).some(k=>!/^p_[a-z_]+$/.test(k)))return {error:{code:'42501'}};
  try{return await db.transaction(async tx=>{
   await tx.query("select set_config('fixture.uid',$1,true)",[uid(role)]);
   await tx.exec('set local role authenticated');
   const result=await tx.query('select * from public.'+name+'('+Object.keys(args).map((k,i)=>k+'=> $'+(i+1)).join(',')+')',Object.values(args).map(v=>v && typeof v==="object"?JSON.stringify(v):v));
   const rows=result.rows;
   for(const row of rows){
    if(row.fecha instanceof Date)row.fecha=row.fecha.toISOString().slice(0,10);
    if(row.altura_cm!=null)row.altura_cm=Number(row.altura_cm);
   }
   return {data:rows.length===1&&Object.hasOwn(rows[0],name)?rows[0][name]:rows};
  })}catch(e){if(!['42501','40001','23505'].includes(e.code))console.error(name,e.code,e.message);return {error:{code:e.code}}}
 }
 return {db,rpc};
}
