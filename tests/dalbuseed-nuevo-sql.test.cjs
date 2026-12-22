
const fs=require('fs'),assert=require('assert/strict'),{PGlite}=require(process.env.PGLITE_PATH||'@electric-sql/pglite'),vm=require('vm');(async()=>{const db=new PGlite();try{
 const scope={};vm.runInNewContext(fs.readFileSync('dalbuseed/modelo.js','utf8'),scope);const m=scope.Espomero;
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create schema dalbutrack_private;create table auth.users(id uuid primary key,email text);create publication supabase_realtime;create function auth.uid() returns uuid language sql as $$select nullif(current_setting('fixture.uid',true),'')::uuid$$;create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;");
 for(const f of ['dalbuseed.sql','dalbuseed-permisos.sql','dalbuseed-subensayos.sql','dalbuseed-debil.sql','dalbuseed-inicio-ve.sql','dalbuseed-nuevo-ensayo.sql'])await db.exec(fs.readFileSync('supabase/'+f,'utf8'));
 const admin='aaaa0000-0000-4000-8000-000000000000',otro='bbbb0000-0000-4000-8000-000000000000',old='11111111-0000-4000-8000-000000000001';
 await db.query('insert into auth.users values($1,$2),($3,$4)',[admin,'admin@example.test',otro,'otro@example.test']);await db.query('insert into public.dalbuseed_admins values($1,$2)',[admin,'Admin']);await db.query('insert into public.dalbuseed_ensayos(id,nombre) values($1,$2)',[old,'Anterior']);
 const crear=(nombre,producto,estado,actor=admin)=>db.transaction(async t=>{await t.query("select set_config('fixture.uid',$1,true)",[actor]);await t.exec('set local role authenticated');return (await t.query('select public.dalbuseed_nuevo_ensayo($1,$2,$3::jsonb) as id',[nombre,producto,estado===null?null:JSON.stringify(estado)])).rows[0].id;});
 await assert.rejects(crear('No autorizado','thiodicarb',null,otro),e=>e.code==='42501');
 const state=m.init();state.dates.VE='2027-09-13T08:00';const row=m.makeRow({p:'thiodicarb',s:'VE',h:2,d:1,g:'testigo',n:1},'debil_planta','','','2027-09-13T13:00:00.000Z');state.rows[m.key(row)]=row;state.dates.V1='2027-09-16T08:00';const row1=m.makeRow({p:'thiodicarb',s:'V1',h:4,d:1,g:'alta',n:2},'muerta','','','2027-09-16T15:00:00.000Z');state.rows[m.key(row1)]=row1;
 const id=await crear('Prueba 1','thiodicarb',state);const got=(await db.query('select estado,revision,producto from public.dalbuseed_ensayos where id=$1',[id])).rows[0];assert.equal(got.revision,1);assert.equal(got.producto,'thiodicarb');assert.equal(Object.keys(got.estado.rows).length,2);assert.equal(got.estado.dates.V1,state.dates.V1);
 await assert.rejects(crear('Prueba 1','thiodicarb',null),e=>e.code==='23505');await assert.rejects(crear('Otro producto','clothianidin',state),e=>e.code==='22023');
 const bad=JSON.parse(JSON.stringify(state));bad.dates.VE='2027-02-30T08:00';await assert.rejects(crear('Fecha errónea','thiodicarb',bad));
 const dead=JSON.parse(JSON.stringify(state));dead.rows[m.key(row)].state='muerta';dead.rows['thiodicarb|VE|4|testigo|1']={...row,h:4,state:'viva_planta'};await assert.rejects(crear('Posterior a muerte','thiodicarb',dead),e=>e.code==='22023');
 const empty=await crear('Prueba 2','thiodicarb',null);assert.equal((await db.query('select revision from public.dalbuseed_ensayos where id=$1',[empty])).rows[0].revision,0);
 assert.equal((await db.query('select count(*)::int n from public.dalbuseed_ensayos')).rows[0].n,5);
 assert.deepEqual((await db.query('select estado,revision from public.dalbuseed_ensayos where id=$1',[old])).rows[0],{estado:{},revision:0});
 assert.equal((await db.query('select count(*)::int n from public.dalbuseed_integrantes')).rows[0].n,0);console.log('OK SQL: creación atómica, admin, importación, rollback, duplicados y datos anteriores.');
}finally{await db.close()}})().catch(e=>{console.error(e);process.exit(1)});
