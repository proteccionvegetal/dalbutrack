
begin;
-- Adds a single administrative entry point. Existing rows, permissions,
-- triggers and RLS policies remain unchanged.
create function public.dalbuseed_nuevo_ensayo(p_nombre text,p_producto text,p_estado jsonb default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 v_id uuid;v_parent uuid;v_label text;v_name text;
 v_stage text;v_start text;v_rounds jsonb;
begin
 if not public.dalbuseed_es_admin() then
  raise exception using errcode='42501',message='Solo administradores pueden crear ensayos.';
 end if;
 v_label:=case p_producto when 'thiodicarb' then 'Thiodicarb' when 'clothianidin' then 'Clothianidin' when 'tiametoxam' then 'Tiametoxam' when 'imidacloprid' then 'Imidacloprid' end;
 if v_label is null or p_nombre is null or char_length(btrim(p_nombre)) not between 1 and 90 or p_nombre ~ '[[:cntrl:]]' then
  raise exception using errcode='22023',message='Nombre o curasemillas invalido.';
 end if;
 v_name:=btrim(p_nombre)||' · '||v_label;
 -- Prevent accidental retry from creating two trials with the same name.
 perform pg_advisory_xact_lock(hashtextextended(lower(v_name),0));
 if exists(select 1 from public.dalbuseed_ensayos e where lower(e.nombre)=lower(v_name) and e.producto=p_producto) then
  raise exception using errcode='23505',message='Ya existe una repeticion con ese nombre y curasemillas. Abrila desde la lista.';
 end if;
 if p_estado is not null then
  if jsonb_typeof(p_estado) is distinct from 'object' or octet_length(p_estado::text)>4194304
   or p_estado->'protocol2' is distinct from 'true'::jsonb
   or jsonb_typeof(p_estado->'dates') is distinct from 'object'
   or jsonb_typeof(p_estado->'plan') is distinct from 'object'
   or jsonb_typeof(p_estado->'rows') is distinct from 'object'
   or ((p_estado->'dates') - array['VE','V1','V2','V3']::text[]) <> '{}'::jsonb
   or ((p_estado->'plan') - array['VE','V1','V2','V3']::text[]) <> '{}'::jsonb
   or not (p_estado->'dates' ?& array['VE','V1','V2','V3'])
   or not (p_estado->'plan' ?& array['VE','V1','V2','V3'])
   or p_estado->'rows'='{}'::jsonb
  then raise exception using errcode='22023',message='Planilla de importacion invalida.';end if;
  if coalesce(p_estado->'dates'->>'VE','')='' then
   raise exception using errcode='22023',message='Falta el inicio de VE.';
  end if;
  foreach v_stage in array array['VE','V1','V2','V3'] loop
   v_start:=p_estado->'dates'->>v_stage;v_rounds:=p_estado->'plan'->v_stage;
   if jsonb_typeof(p_estado->'dates'->v_stage) is distinct from 'string' or jsonb_typeof(v_rounds) is distinct from 'array'
   then raise exception using errcode='22023',message='Fecha o calendario invalido.';end if;
   if v_start<>'' and (v_start !~ '^\d{4}-\d\d-\d\dT\d\d:\d\d$' or to_char(v_start::timestamp,'YYYY-MM-DD"T"HH24:MI')<>v_start)
   then raise exception using errcode='22023',message='Fecha de inicio invalida.';end if;
   if jsonb_array_length(v_rounds)>240 or exists(select 1 from jsonb_array_elements(v_rounds) r
     where jsonb_typeof(r.value) is distinct from 'object'
       or jsonb_typeof(r.value->'h') is distinct from 'number'
       or coalesce(r.value->>'h','') !~ '^([0-9]|[1-9][0-9]|[1-6][0-9]{2}|7[01][0-9]|720)$'
       or jsonb_typeof(r.value->'d') is distinct from 'number'
       or coalesce(r.value->>'d','') !~ '^([1-9]|[12][0-9]|30)$'
       or (r.value-'h'-'d')<>'{}'::jsonb)
    or exists(select 1 from jsonb_array_elements(v_rounds) a group by a.value->>'h' having count(*)>1)
   then raise exception using errcode='22023',message='Rondas invalidas o duplicadas.';end if;
  end loop;
  if exists(select 1 from jsonb_each(p_estado->'rows') r
     where r.value->>'p' is distinct from p_producto or coalesce(p_estado->'dates'->>(r.value->>'s'),'')=''
       or not exists(select 1 from jsonb_array_elements(coalesce(p_estado->'plan'->(r.value->>'s'),'[]'::jsonb)) a
                     where a.value->'h'=r.value->'h' and a.value->'d'=r.value->'d'))
  then raise exception using errcode='22023',message='Lectura fuera del calendario o curasemillas.';end if;
  if exists (select 1 from jsonb_each(p_estado->'rows') r
    join jsonb_each(p_estado->'rows') d on r.value->>'s'=d.value->>'s'
      and r.value->>'g'=d.value->>'g' and r.value->>'n'=d.value->>'n'
    where d.value->>'state' in ('muerta','muerta_planta')
     and (r.value->>'h')::integer>(d.value->>'h')::integer)
  then raise exception using errcode='22023',message='Lecturas posteriores a una muerte confirmada.';end if;
 end if;
 insert into public.dalbuseed_ensayos(nombre) values(btrim(p_nombre)) returning id into v_parent;
 -- Initialize only the newly created trial's validated dates and plan. The normal
 -- write guard must see these dates before recording the imported readings.
 -- The existing save RPC validates every reading and records one revision.
 insert into public.dalbuseed_ensayos(nombre,padre_id,producto,estado)
 values(v_name,v_parent,p_producto,case when p_estado is null then '{}'::jsonb
   else jsonb_build_object('protocol2',true,'dates',p_estado->'dates','plan',p_estado->'plan','rows','{}'::jsonb)
 end) returning id into v_id;
 -- The existing RPC validates row keys/statuses/scope and records a revision;
 -- failure rolls back both newly inserted rows. No existing row is updated.
 update public.dalbuseed_ensayos set dividido=true where id=v_parent;
 if p_estado is not null then perform public.dalbuseed_guardar(v_id,0,p_estado);end if;
 return v_id;
end;
$$;
revoke all on function public.dalbuseed_nuevo_ensayo(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.dalbuseed_nuevo_ensayo(text,text,jsonb) to authenticated;
commit;
