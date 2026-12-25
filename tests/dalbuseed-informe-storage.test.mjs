import {createRequire} from 'node:module';
const {PGlite}=createRequire(import.meta.url)('@electric-sql/pglite');
import fs from 'node:fs';import assert from 'node:assert/strict';
const db=new PGlite(); await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema storage;create schema dalbutrack_private;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id serial primary key,bucket_id text not null,name text not null);
alter table storage.objects enable row level security;
grant usage on schema storage to anon,authenticated;
grant all on storage.objects to anon,authenticated;grant usage,select on sequence storage.objects_id_seq to anon,authenticated;
create policy existing_broad_policy on storage.objects for all to anon,authenticated using(true) with check(true);
create table dalbutrack_private.dalbu_seed_historico(repeticion int primary key);
insert into dalbutrack_private.dalbu_seed_historico values(99);
create function dalbutrack_private.dalbu_real_actor() returns uuid language sql stable as $$ select case when current_setting('test.verified',true)='yes' then 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid else null end $$;
create function public.dalbuseed_es_admin() returns boolean language sql stable as $$select current_setting('test.admin',true)='yes'$$;
`);
const sql=fs.readFileSync(new URL('../supabase/dalbu-seed-informes-historicos.sql',import.meta.url),'utf8');
await db.exec(sql);await db.exec(sql);
const hash='a'.repeat(64),path='rep-99/informe-'+hash+'.pdf';
await db.query('insert into dalbutrack_private.dalbu_seed_informes values($1,$2,$3,$4,$5)',[99,path,'ficticio.pdf',hash,123]);
await db.query("insert into storage.objects(bucket_id,name)values('dalbuseed-informes-historicos',$1),('dalbuseed-informes-historicos','unregistered.pdf'),('other','other.pdf')",[path]);
const auth=async(role,verified,admin)=>{await db.exec('reset role; set role '+role);await db.query("select set_config('test.verified',$1,false),set_config('test.admin',$2,false)",[verified,admin]);};
const list=async()=> (await db.query("select name from storage.objects order by name")).rows.map(x=>x.name);
for(const [role,verified,admin] of [['anon','yes','yes'],['authenticated','yes','no'],['authenticated','no','yes']]){
 await auth(role,verified,admin);assert.deepEqual(await list(),['other.pdf']);await assert.rejects(()=>db.query('select public.dalbu_seed_informe_leer(99)'));
}
await auth('authenticated','yes','yes');assert.deepEqual(await list(),['other.pdf',path]);
assert.equal((await db.query('select public.dalbu_seed_informe_leer(99) as m')).rows[0].m.sha256,hash);
await assert.rejects(()=>db.query("insert into storage.objects(bucket_id,name)values('dalbuseed-informes-historicos','no.pdf')"));
assert.equal((await db.query("update storage.objects set name='bad' where bucket_id='dalbuseed-informes-historicos' returning id")).rows.length,0);
assert.equal((await db.query("delete from storage.objects where bucket_id='dalbuseed-informes-historicos' returning id")).rows.length,0);
await assert.rejects(()=>db.query('select * from dalbutrack_private.dalbu_seed_informes'));
await auth('authenticated','no','yes');assert.deepEqual(await list(),['other.pdf']);
await db.exec('reset role');assert.equal((await db.query("select public from storage.buckets where id='dalbuseed-informes-historicos'")).rows[0].public,false);
console.log('PASS bucket privado idempotente, admin verificado, anon/noadmin/no verificado denegado, revocación, objetos no registrados denegados, otras políticas no alteradas, escritura/direct select denegados.');
await db.close();
