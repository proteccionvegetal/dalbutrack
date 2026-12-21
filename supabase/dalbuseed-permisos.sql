begin;
alter table public.dalbuseed_integrantes
 add column puede_cargar boolean not null default false,
 add column puede_editar boolean not null default false,
 add column puede_borrar boolean not null default false,
 add column puede_calendario boolean not null default false;
update public.dalbuseed_integrantes set puede_cargar=true, puede_editar=true, puede_calendario=true where rol='edicion';

create table public.dalbuseed_admins (
 usuario_id uuid primary key references auth.users(id) on delete cascade,
 nombre text not null check(char_length(nombre) between 1 and 120)
);
alter table public.dalbuseed_admins enable row level security;
revoke all on public.dalbuseed_admins from public, anon, authenticated;

create function public.dalbuseed_es_admin() returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false') <> 'true'
 and exists(select 1 from public.dalbuseed_admins where usuario_id=auth.uid());
$$;

create function public.dalbuseed_admin_integrantes(p_ensayo uuid)
returns table(email text, puede_cargar boolean, puede_editar boolean, puede_borrar boolean, puede_calendario boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.dalbuseed_es_admin() then raise exception using errcode='42501',message='Solo administradores'; end if;
 return query select u.email::text,m.puede_cargar,m.puede_editar,m.puede_borrar,m.puede_calendario
 from public.dalbuseed_integrantes m join auth.users u on u.id=m.usuario_id where m.ensayo_id=p_ensayo order by u.email;
end;
$$;

create function public.dalbuseed_admin_permiso(p_ensayo uuid,p_email text,p_ver boolean,p_cargar boolean,p_editar boolean,p_borrar boolean,p_calendario boolean)
returns void language plpgsql security definer set search_path='' as $$
declare v_uid uuid;
begin
 if not public.dalbuseed_es_admin() then raise exception using errcode='42501',message='Solo administradores'; end if;
 if p_ver is null or p_cargar is null or p_editar is null or p_borrar is null or p_calendario is null then
   raise exception using errcode='22023',message='Permisos no válidos';
 end if;
 perform 1 from public.dalbuseed_ensayos where id=p_ensayo for update;
 if not found then raise exception using errcode='22023',message='Ensayo no encontrado'; end if;
 select id into strict v_uid from auth.users
 where lower(email)=lower(btrim(p_email)) and email_confirmed_at is not null and not coalesce(is_anonymous,false);
 if not p_ver then
   delete from public.dalbuseed_integrantes where ensayo_id=p_ensayo and usuario_id=v_uid;
 else
   insert into public.dalbuseed_integrantes values(p_ensayo,v_uid,
    case when p_cargar or p_editar or p_borrar or p_calendario then 'edicion' else 'lectura' end,
    p_cargar,p_editar,p_borrar,p_calendario)
   on conflict(ensayo_id,usuario_id) do update set rol=excluded.rol,
    puede_cargar=excluded.puede_cargar,puede_editar=excluded.puede_editar,
    puede_borrar=excluded.puede_borrar,puede_calendario=excluded.puede_calendario;
 end if;
exception when no_data_found or too_many_rows then
 raise exception using errcode='22023',message='La cuenta debe existir y tener correo confirmado';
end;
$$;
revoke all on function public.dalbuseed_es_admin(),public.dalbuseed_admin_integrantes(uuid),public.dalbuseed_admin_permiso(uuid,text,boolean,boolean,boolean,boolean,boolean) from public,anon,authenticated;
grant execute on function public.dalbuseed_es_admin(),public.dalbuseed_admin_integrantes(uuid),public.dalbuseed_admin_permiso(uuid,text,boolean,boolean,boolean,boolean,boolean) to authenticated;

alter policy dalbuseed_ensayos_equipo on public.dalbuseed_ensayos using (
 (select public.dalbuseed_es_admin()) or exists(select 1 from public.dalbuseed_integrantes m where m.ensayo_id=id and m.usuario_id=(select auth.uid()))
);
alter policy dalbuseed_cambios_equipo on public.dalbuseed_cambios using (
 (select public.dalbuseed_es_admin()) or exists(select 1 from public.dalbuseed_integrantes m where m.ensayo_id=dalbuseed_cambios.ensayo_id and m.usuario_id=(select auth.uid()))
);

create or replace function public.dalbuseed_guardar(p_ensayo uuid,p_revision integer,p_estado jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare
 v_revision integer; v_prior jsonb; v_permissions public.dalbuseed_integrantes%rowtype; v_admin boolean;
 v_old_rows jsonb; v_new_rows jsonb;
 v_dates jsonb := '{"VE":"","V1":"","V2":"","V3":""}';
 v_plan jsonb := '{"VE":[{"d":1,"h":2},{"d":1,"h":4},{"d":1,"h":6},{"d":1,"h":8},{"d":1,"h":10},{"d":1,"h":12},{"d":1,"h":14},{"d":1,"h":16},{"d":1,"h":18},{"d":1,"h":20},{"d":1,"h":22},{"d":1,"h":24},{"d":2,"h":28},{"d":2,"h":32},{"d":2,"h":36},{"d":2,"h":40},{"d":2,"h":44},{"d":2,"h":48},{"d":3,"h":72},{"d":4,"h":96},{"d":5,"h":120},{"d":6,"h":144},{"d":7,"h":168}],"V1":[{"d":1,"h":4},{"d":1,"h":8},{"d":1,"h":12},{"d":1,"h":16},{"d":1,"h":20},{"d":1,"h":24},{"d":2,"h":48},{"d":3,"h":72},{"d":4,"h":96},{"d":5,"h":120},{"d":6,"h":144},{"d":7,"h":168}],"V2":[{"d":1,"h":24},{"d":2,"h":48},{"d":3,"h":72},{"d":4,"h":96},{"d":5,"h":120},{"d":6,"h":144},{"d":7,"h":168}],"V3":[{"d":1,"h":24},{"d":2,"h":48},{"d":3,"h":72},{"d":4,"h":96},{"d":5,"h":120},{"d":6,"h":144},{"d":7,"h":168}]}';
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
  raise exception using errcode='42501',message='Sin acceso al ensayo';
 end if;
 v_admin:=public.dalbuseed_es_admin();
 if not v_admin and not exists(select 1 from public.dalbuseed_integrantes where ensayo_id=p_ensayo and usuario_id=auth.uid()) then
  raise exception using errcode='42501',message='Sin acceso al ensayo';
 end if;
 if p_revision is null or p_revision<0 or jsonb_typeof(p_estado) is distinct from 'object'
  or octet_length(p_estado::text)>4194304 or p_estado->'protocol2' is distinct from 'true'::jsonb
  or jsonb_typeof(p_estado->'rows') is distinct from 'object'
  or jsonb_typeof(p_estado->'dates') is distinct from 'object'
  or jsonb_typeof(p_estado->'plan') is distinct from 'object'
  or (p_estado - 'rows' - 'dates' - 'plan' - 'protocol2' - 'user') <> '{}'::jsonb
  or (p_estado ? 'user' and jsonb_typeof(p_estado->'user') is distinct from 'string')
 then raise exception using errcode='22023',message='Estado de ensayo inválido'; end if;
 select e.revision,e.estado into v_revision,v_prior from public.dalbuseed_ensayos e where e.id=p_ensayo for update;
 if not found or v_revision<>p_revision then
  raise exception using errcode='40001',message='El ensayo cambió. Actualizá antes de guardar.';
 end if;
 if not v_admin then
  select * into v_permissions from public.dalbuseed_integrantes where ensayo_id=p_ensayo and usuario_id=auth.uid();
  if not found then raise exception using errcode='42501',message='Sin acceso al ensayo'; end if;
 end if;
 v_old_rows:=coalesce(v_prior->'rows','{}'::jsonb); v_new_rows:=p_estado->'rows';
 if exists(select 1 from jsonb_each(v_new_rows) r where jsonb_typeof(r.value)<>'object'
   or jsonb_typeof(r.value->'n') is distinct from 'number' or coalesce(r.value->>'n','') !~ '^([1-9]|1[0-5])$'
   or jsonb_typeof(r.value->'h') is distinct from 'number' or coalesce(r.value->>'h','') !~ '^([0-9]|[1-9][0-9]|[1-6][0-9]{2}|7[01][0-9]|720)$'
   or jsonb_typeof(r.value->'d') is distinct from 'number' or coalesce(r.value->>'d','') !~ '^([1-9]|[12][0-9]|30)$'
   or coalesce(r.value->>'p','') not in ('thiodicarb','clothianidin','tiametoxam','imidacloprid')
   or coalesce(r.value->>'s','') not in ('VE','V1','V2','V3')
   or coalesce(r.value->>'g','') not in ('alta','baja','testigo')
   or coalesce(r.value->>'state','') not in ('viva_planta','viva_fuera','muerta','debil','viva','muerta_planta')
   or jsonb_typeof(r.value->'at') is distinct from 'string'
   or coalesce(r.value->>'at','') !~ '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$'
   or not isfinite((r.value->>'at')::timestamptz)
   or r.key is distinct from (r.value->>'p')||'|'||(r.value->>'s')||'|'||(r.value->>'h')||'|'||(r.value->>'g')||'|'||(r.value->>'n'))
 then raise exception using errcode='22023',message='Identificador de lectura no válido'; end if;
 if not v_admin then
  if not v_permissions.puede_calendario and
   (p_estado->'plan' is distinct from coalesce(v_prior->'plan',v_plan)
    or p_estado->'dates' is distinct from coalesce(v_prior->'dates',v_dates))
  then raise exception using errcode='42501',message='Sin permiso para cambiar el calendario'; end if;
  if not v_permissions.puede_cargar and exists(select 1 from jsonb_object_keys(v_new_rows) as r(k) where not (v_old_rows ? r.k))
  then raise exception using errcode='42501',message='Sin permiso para cargar lecturas'; end if;
  if not v_permissions.puede_editar and exists(select 1 from jsonb_each(v_new_rows) as r(k,v) where v_old_rows ? r.k and (v_old_rows->r.k) is distinct from r.v)
  then raise exception using errcode='42501',message='Sin permiso para editar lecturas'; end if;
  if not v_permissions.puede_borrar and exists(select 1 from jsonb_object_keys(v_old_rows) as r(k) where not(v_new_rows ? r.k))
  then raise exception using errcode='42501',message='Sin permiso para borrar lecturas'; end if;
  if not(v_permissions.puede_calendario or v_permissions.puede_cargar or v_permissions.puede_editar or v_permissions.puede_borrar)
  then raise exception using errcode='42501',message='Acceso de lectura únicamente'; end if;
 end if;
 update public.dalbuseed_ensayos e set estado=p_estado,revision=e.revision+1,actualizado=now() where e.id=p_ensayo returning e.revision into v_revision;
 insert into public.dalbuseed_cambios(ensayo_id,revision) values(p_ensayo,v_revision)
  on conflict(ensayo_id) do update set revision=excluded.revision;
 return v_revision;
end;
$$;
commit;
