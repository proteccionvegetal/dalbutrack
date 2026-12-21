begin;

create table dalbutrack_private.dalbu_real_revistas (
 ensayo_id uuid primary key references dalbutrack_private.permiso_catalogo_pausado(id) on delete restrict,
 nombre text not null unique
);
insert into dalbutrack_private.dalbu_real_revistas(ensayo_id,nombre) values
 ('7a27b03a-ef3c-4dc9-a55e-fca8693d5541','DalbuCidex · Repetición 2'),
 ('37a34d12-fb56-437d-a3d8-ff394791bd0f','Dalbubacter · Infectivas');

create table dalbutrack_private.dalbu_real_miembros (
 ensayo_id uuid not null references dalbutrack_private.dalbu_real_revistas(ensayo_id) on delete restrict,
 usuario_id uuid not null references auth.users(id) on delete cascade,
 perfil_id uuid not null references dalbutrack_private.cidex_directorio(id) on delete cascade,
 cargar boolean not null,
 editar boolean not null,
 borrar boolean not null,
 primary key(ensayo_id,usuario_id),
 unique(ensayo_id,perfil_id)
);
create table dalbutrack_private.dalbu_real_registros (
 id uuid primary key default gen_random_uuid(),
 ensayo_id uuid not null references dalbutrack_private.dalbu_real_revistas(ensayo_id) on delete restrict,
 fecha date not null check(isfinite(fecha)),
 referencia text not null check(char_length(referencia) between 1 and 120),
 observacion text not null check(char_length(observacion)<=2000),
 revision integer not null default 1 check(revision>0),
 archivado_en timestamptz,
 unique(ensayo_id,id)
);
create index dalbu_real_registros_activos on dalbutrack_private.dalbu_real_registros(ensayo_id,fecha desc,id) where archivado_en is null;
create table dalbutrack_private.dalbu_real_bitacora (
 id bigint generated always as identity primary key,
 ensayo_id uuid not null references dalbutrack_private.dalbu_real_revistas(ensayo_id) on delete restrict,
 registro_id uuid,
 gestor uuid references auth.users(id) on delete set null,
 destinatario uuid references auth.users(id) on delete set null,
 evento text not null check(evento in ('cargar','editar','archivar','conceder','revocar')),
 revision integer,
 fecha timestamptz not null default clock_timestamp(),
 foreign key(ensayo_id,registro_id) references dalbutrack_private.dalbu_real_registros(ensayo_id,id) on delete restrict
);
alter table dalbutrack_private.dalbu_real_revistas enable row level security;
alter table dalbutrack_private.dalbu_real_miembros enable row level security;
alter table dalbutrack_private.dalbu_real_registros enable row level security;
alter table dalbutrack_private.dalbu_real_bitacora enable row level security;
revoke all on dalbutrack_private.dalbu_real_revistas,dalbutrack_private.dalbu_real_miembros,dalbutrack_private.dalbu_real_registros,dalbutrack_private.dalbu_real_bitacora from public,anon,authenticated,service_role;

create function dalbutrack_private.dalbu_real_actor()
returns uuid language sql stable security definer set search_path='' as $$
 select u.id from auth.users u where u.id=auth.uid()
 and coalesce(auth.jwt()->>'is_anonymous','false')<>'true'
 and not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null
 and (u.banned_until is null or u.banned_until<=now());
$$;
create function dalbutrack_private.dalbu_real_destino(p_perfil uuid)
returns uuid language sql stable security definer set search_path='' as $$
 select u.id
 from dalbutrack_private.perfil_cuenta_verificada v
 join dalbutrack_private.cidex_directorio d on d.id=v.perfil_id
 join auth.users u on u.id=v.usuario_id
 where v.perfil_id=p_perfil and lower(btrim(u.email))=lower(btrim(d.correo))
 and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
 and (u.banned_until is null or u.banned_until<=now())
 and not exists(select 1 from public.dalbuseed_admins a where a.usuario_id=u.id);
$$;
create function public.dalbu_real_acceso()
returns table(ensayo_id uuid,nombre text,ver boolean,cargar boolean,editar boolean,borrar boolean,admin boolean)
language sql stable security definer set search_path='' as $$
 with a as (
  select dalbutrack_private.dalbu_real_actor() as uid,public.dalbuseed_es_admin() as administrador
 )
 select e.ensayo_id,e.nombre,true,
 (a.administrador or coalesce(m.cargar,false)),
 (a.administrador or coalesce(m.editar,false)),
 (a.administrador or coalesce(m.borrar,false)),a.administrador
 from dalbutrack_private.dalbu_real_revistas e cross join a
 left join dalbutrack_private.dalbu_real_miembros m on m.ensayo_id=e.ensayo_id and m.usuario_id=a.uid
  and dalbutrack_private.dalbu_real_destino(m.perfil_id)=a.uid
 where a.uid is not null and (a.administrador or m.usuario_id is not null)
 order by e.nombre;
$$;
create function public.dalbu_real_listar(p_ensayo uuid)
returns table(id uuid,fecha date,referencia text,observacion text,revision integer)
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.dalbu_real_acceso() a where a.ensayo_id=p_ensayo and a.ver) then
  raise exception using errcode='42501',message='Sin acceso al ensayo';
 end if;
 return query select r.id,r.fecha,r.referencia,r.observacion,r.revision
 from dalbutrack_private.dalbu_real_registros r
 where r.ensayo_id=p_ensayo and r.archivado_en is null order by r.fecha desc,r.id;
end $$;

create function public.dalbu_real_guardar(p_ensayo uuid,p_id uuid,p_revision integer,p_fecha date,p_referencia text,p_observacion text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=dalbutrack_private.dalbu_real_actor();v_id uuid;v_rev integer;
begin
 if v_actor is null then raise exception using errcode='42501',message='Sin acceso al ensayo'; end if;
 perform 1 from dalbutrack_private.dalbu_real_miembros m where m.ensayo_id=p_ensayo and m.usuario_id=v_actor for share;
 if not exists(select 1 from public.dalbu_real_acceso() a where a.ensayo_id=p_ensayo
  and case when p_id is null then a.cargar else a.editar end) then
  raise exception using errcode='42501',message='Sin permiso para guardar';
 end if;
 if p_fecha is null or not isfinite(p_fecha) or p_referencia is null
  or char_length(btrim(p_referencia)) not between 1 and 120 or p_observacion is null
  or char_length(p_observacion)>2000
  or (p_id is null and coalesce(p_revision,0)<>0)
  or (p_id is not null and coalesce(p_revision,0)<1)
 then raise exception using errcode='22023',message='Datos del registro inválidos'; end if;
 if p_id is null then
  insert into dalbutrack_private.dalbu_real_registros(ensayo_id,fecha,referencia,observacion)
  values(p_ensayo,p_fecha,btrim(p_referencia),btrim(p_observacion)) returning id,revision into v_id,v_rev;
 else
  update dalbutrack_private.dalbu_real_registros r
  set fecha=p_fecha,referencia=btrim(p_referencia),observacion=btrim(p_observacion),revision=r.revision+1
  where r.ensayo_id=p_ensayo and r.id=p_id and r.revision=p_revision and r.archivado_en is null
  returning r.id,r.revision into v_id,v_rev;
  if not found then raise exception using errcode='40001',message='El registro ya cambió o no está disponible'; end if;
 end if;
 insert into dalbutrack_private.dalbu_real_bitacora(ensayo_id,registro_id,gestor,evento,revision)
 values(p_ensayo,v_id,v_actor,case when p_id is null then 'cargar' else 'editar' end,v_rev);
 return jsonb_build_object('id',v_id,'revision',v_rev);
end $$;

create function public.dalbu_real_archivar(p_ensayo uuid,p_id uuid,p_revision integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=dalbutrack_private.dalbu_real_actor();v_rev integer;
begin
 if v_actor is null then raise exception using errcode='42501',message='Sin acceso al ensayo'; end if;
 perform 1 from dalbutrack_private.dalbu_real_miembros m where m.ensayo_id=p_ensayo and m.usuario_id=v_actor for share;
 if not exists(select 1 from public.dalbu_real_acceso() a where a.ensayo_id=p_ensayo and a.borrar) then
  raise exception using errcode='42501',message='Sin permiso para archivar';
 end if;
 if p_id is null or coalesce(p_revision,0)<1 then
  raise exception using errcode='22023',message='Datos del registro inválidos';
 end if;
 update dalbutrack_private.dalbu_real_registros r
 set archivado_en=clock_timestamp(),revision=r.revision+1
 where r.ensayo_id=p_ensayo and r.id=p_id and r.revision=p_revision and r.archivado_en is null
 returning r.revision into v_rev;
 if not found then raise exception using errcode='40001',message='El registro ya cambió o no está disponible'; end if;
 insert into dalbutrack_private.dalbu_real_bitacora(ensayo_id,registro_id,gestor,evento,revision)
 values(p_ensayo,p_id,v_actor,'archivar',v_rev);
 return true;
end $$;

create function public.dalbu_real_aplicar_permiso(p_perfil uuid,p_ensayo uuid,p_correo_confirmado text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=dalbutrack_private.dalbu_real_actor();v_uid uuid;v_email text;
 v_draft dalbutrack_private.perfil_permiso_pausado%rowtype;
begin
 if v_actor is null or not public.dalbuseed_es_admin() then
  raise exception using errcode='42501',message='Solo administradores activos';
 end if;
 if not exists(select 1 from dalbutrack_private.dalbu_real_revistas e where e.ensayo_id=p_ensayo) then
  raise exception using errcode='22023',message='Ensayo no válido';
 end if;
 select correo into v_email from dalbutrack_private.cidex_directorio where id=p_perfil for update;
 v_uid:=dalbutrack_private.dalbu_real_destino(p_perfil);
 if v_uid is null or v_email is null or p_correo_confirmado is null
  or lower(btrim(p_correo_confirmado))<>lower(btrim(v_email)) then
  raise exception using errcode='22023',message='Verificá la cuenta confirmada y vinculada del perfil';
 end if;
 select * into v_draft from dalbutrack_private.perfil_permiso_pausado
 where perfil_id=p_perfil and catalogo_id=p_ensayo for update;
 if not found then raise exception using errcode='22023',message='No hay permisos guardados para aplicar'; end if;
 if v_draft.calendario then
  raise exception using errcode='22023',message='Calendario no disponible: desmarcalo y guardá los permisos';
 end if;
 -- If the profile acquired a different verified account, do not retain the old membership.
 delete from dalbutrack_private.dalbu_real_miembros m where m.ensayo_id=p_ensayo and m.perfil_id=p_perfil
 and (not v_draft.ver or m.usuario_id<>v_uid);
 if v_draft.ver then
  insert into dalbutrack_private.dalbu_real_miembros(ensayo_id,usuario_id,perfil_id,cargar,editar,borrar)
  values(p_ensayo,v_uid,p_perfil,v_draft.cargar,v_draft.editar,v_draft.borrar)
  on conflict(ensayo_id,usuario_id) do update
   set perfil_id=excluded.perfil_id,cargar=excluded.cargar,editar=excluded.editar,borrar=excluded.borrar;
 end if;
 insert into dalbutrack_private.dalbu_real_bitacora(ensayo_id,gestor,destinatario,evento)
 values(p_ensayo,v_actor,v_uid,case when v_draft.ver then 'conceder' else 'revocar' end);
 return true;
end $$;

create or replace function public.dalbu_perfil_permisos_pausados(p_perfil uuid)
returns table(ensayo_id uuid,nombre text,producto text,ver boolean,cargar boolean,editar boolean,borrar boolean,
 calendario boolean,guardado boolean,vinculado boolean,aplicado boolean,pausado boolean)
language plpgsql stable security definer set search_path='' as $$
declare v_uid uuid;
begin
 if dalbutrack_private.dalbu_real_actor() is null or not public.dalbuseed_es_admin() then
  raise exception using errcode='42501',message='Solo administradores activos';
 end if;
 if not exists(select 1 from dalbutrack_private.cidex_directorio where id=p_perfil) then
  raise exception using errcode='22023',message='Perfil no encontrado';
 end if;
 v_uid:=dalbutrack_private.dalbu_real_destino(p_perfil);
 return query select c.id,c.nombre,null::text,
 coalesce(p.ver,m.usuario_id is not null),coalesce(p.cargar,m.cargar,false),
 coalesce(p.editar,m.editar,false),coalesce(p.borrar,m.borrar,false),coalesce(p.calendario,false),
 p.perfil_id is not null, e.ensayo_id is not null and v_uid is not null,
 coalesce(e.ensayo_id is not null and v_uid is not null and p.perfil_id is not null and not p.calendario
  and p.ver=(m.usuario_id is not null)
  and p.cargar=coalesce(m.cargar,false) and p.editar=coalesce(m.editar,false) and p.borrar=coalesce(m.borrar,false),false),
 e.ensayo_id is null
 from dalbutrack_private.permiso_catalogo_pausado c
 left join dalbutrack_private.dalbu_real_revistas e on e.ensayo_id=c.id
 left join dalbutrack_private.perfil_permiso_pausado p on p.catalogo_id=c.id and p.perfil_id=p_perfil
 left join dalbutrack_private.dalbu_real_miembros m on m.ensayo_id=e.ensayo_id and m.usuario_id=v_uid and m.perfil_id=p_perfil
 order by c.nombre,c.id;
end $$;

revoke all on function dalbutrack_private.dalbu_real_actor(),dalbutrack_private.dalbu_real_destino(uuid) from public,anon,authenticated,service_role;
revoke all on function public.dalbu_real_acceso(),public.dalbu_real_listar(uuid),
 public.dalbu_real_guardar(uuid,uuid,integer,date,text,text),public.dalbu_real_archivar(uuid,uuid,integer),
 public.dalbu_real_aplicar_permiso(uuid,uuid,text),public.dalbu_perfil_permisos_pausados(uuid)
 from public,anon,authenticated,service_role;
grant execute on function public.dalbu_real_acceso(),public.dalbu_real_listar(uuid),
 public.dalbu_real_guardar(uuid,uuid,integer,date,text,text),public.dalbu_real_archivar(uuid,uuid,integer),
 public.dalbu_real_aplicar_permiso(uuid,uuid,text),public.dalbu_perfil_permisos_pausados(uuid) to authenticated;
commit;
