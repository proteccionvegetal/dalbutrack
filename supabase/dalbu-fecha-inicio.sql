begin;

create table dalbutrack_private.dalbu_real_inicio_estado (
 ensayo_id uuid primary key references dalbutrack_private.dalbu_real_revistas(ensayo_id) on delete restrict,
 fecha date check(fecha is null or isfinite(fecha)),
 revision integer not null default 0 check(revision>=0),
 check((revision=0 and fecha is null) or (revision>0 and fecha is not null))
);
insert into dalbutrack_private.dalbu_real_inicio_estado(ensayo_id)
select ensayo_id from dalbutrack_private.dalbu_real_revistas
where ensayo_id in ('7a27b03a-ef3c-4dc9-a55e-fca8693d5541','37a34d12-fb56-437d-a3d8-ff394791bd0f');
do $$ begin
 if (select count(*) from dalbutrack_private.dalbu_real_inicio_estado)<>2 then
  raise exception 'Faltan los dos cuadernos reales';
 end if;
end $$;

create table dalbutrack_private.dalbu_real_inicio_autorizaciones (
 ensayo_id uuid not null references dalbutrack_private.dalbu_real_inicio_estado(ensayo_id) on delete restrict,
 usuario_id uuid not null references auth.users(id) on delete cascade,
 revision integer not null check(revision>=0),
 perfil_id uuid references dalbutrack_private.cidex_directorio(id) on delete cascade,
 autorizado_por uuid references auth.users(id) on delete set null,
 autorizado_en timestamptz not null default clock_timestamp(),
 consumido_en timestamptz,
 invalidado_en timestamptz,
 check(consumido_en is null or invalidado_en is null),
 primary key(ensayo_id,revision,usuario_id)
);
create table dalbutrack_private.dalbu_real_inicio_auditoria (
 ensayo_id uuid not null references dalbutrack_private.dalbu_real_inicio_estado(ensayo_id) on delete restrict,
 revision integer not null check(revision>0),
 actor uuid references auth.users(id) on delete set null,
 autorizador uuid references auth.users(id) on delete set null,
 fecha_anterior date,
 fecha_nueva date not null,
 cambiado_en timestamptz not null default clock_timestamp(),
 check(fecha_anterior is distinct from fecha_nueva),
 primary key(ensayo_id,revision)
);
alter table dalbutrack_private.dalbu_real_inicio_estado enable row level security;
alter table dalbutrack_private.dalbu_real_inicio_autorizaciones enable row level security;
alter table dalbutrack_private.dalbu_real_inicio_auditoria enable row level security;
revoke all on dalbutrack_private.dalbu_real_inicio_estado,dalbutrack_private.dalbu_real_inicio_autorizaciones,
 dalbutrack_private.dalbu_real_inicio_auditoria from public,anon,authenticated,service_role;

create function dalbutrack_private.dalbu_real_inicio_vigente(p_ensayo uuid,p_revision integer,p_actor uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(exists(
  select 1 from dalbutrack_private.dalbu_real_inicio_autorizaciones g
  where g.ensayo_id=p_ensayo and g.revision=p_revision and g.usuario_id=p_actor
   and g.consumido_en is null and g.invalidado_en is null
   and case when g.perfil_id is null then public.dalbuseed_es_admin()
    else dalbutrack_private.dalbu_real_destino(g.perfil_id)=p_actor
     and exists(select 1 from dalbutrack_private.dalbu_real_miembros m
      where m.ensayo_id=p_ensayo and m.usuario_id=p_actor and m.perfil_id=g.perfil_id)
    end
 ),false);
$$;

create function public.dalbu_real_inicio(p_ensayo uuid)
returns table(fecha date,revision integer,puede_fijar boolean)
language plpgsql stable security definer set search_path='' as $$
declare v_actor uuid:=dalbutrack_private.dalbu_real_actor();
begin
 if v_actor is null or not exists(select 1 from public.dalbu_real_acceso() a where a.ensayo_id=p_ensayo and a.ver)
 then raise exception using errcode='42501',message='Sin acceso al ensayo'; end if;
 return query select e.fecha,e.revision,
  dalbutrack_private.dalbu_real_inicio_vigente(e.ensayo_id,e.revision,v_actor)
 from dalbutrack_private.dalbu_real_inicio_estado e where e.ensayo_id=p_ensayo;
 if not found then raise exception using errcode='42501',message='Sin acceso al ensayo'; end if;
end $$;

create function public.dalbu_real_autorizar_inicio(p_ensayo uuid,p_perfil uuid,p_correo_confirmado text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=dalbutrack_private.dalbu_real_actor();v_rev integer;v_uid uuid;v_email text;
begin
 if v_actor is null or not public.dalbuseed_es_admin()
 then raise exception using errcode='42501',message='Solo administradores activos'; end if;
 select e.revision into v_rev from dalbutrack_private.dalbu_real_inicio_estado e where e.ensayo_id=p_ensayo for update;
 if not found then raise exception using errcode='22023',message='Ensayo no válido'; end if;
 if p_perfil is null then
  if p_correo_confirmado is not null then
   raise exception using errcode='22023',message='Para autorizarte, no indiques otra cuenta';
  end if;
  v_uid:=v_actor;
 else
  select d.correo into v_email from dalbutrack_private.cidex_directorio d where d.id=p_perfil for share;
  v_uid:=dalbutrack_private.dalbu_real_destino(p_perfil);
  if v_uid is null or v_email is null or p_correo_confirmado is null
   or lower(btrim(v_email))<>lower(btrim(p_correo_confirmado))
  then raise exception using errcode='22023',message='Verificá la cuenta confirmada y vinculada del perfil'; end if;
  perform 1 from dalbutrack_private.dalbu_real_miembros m
  where m.ensayo_id=p_ensayo and m.usuario_id=v_uid and m.perfil_id=p_perfil for share;
  if not found then raise exception using errcode='42501',message='La cuenta todavía no tiene acceso al ensayo'; end if;
 end if;
 insert into dalbutrack_private.dalbu_real_inicio_autorizaciones(ensayo_id,usuario_id,revision,perfil_id,autorizado_por)
 values(p_ensayo,v_uid,v_rev,p_perfil,v_actor)
 on conflict(ensayo_id,revision,usuario_id) do update
 set perfil_id=excluded.perfil_id,autorizado_por=excluded.autorizado_por,autorizado_en=excluded.autorizado_en,invalidado_en=null
 where dalbu_real_inicio_autorizaciones.invalidado_en is not null
   and dalbu_real_inicio_autorizaciones.consumido_en is null;
 if not found then raise exception using errcode='23505',message='La cuenta ya tiene un permiso para esta revisión'; end if;
 return true;
end $$;

create function public.dalbu_real_fijar_inicio(p_ensayo uuid,p_revision integer,p_fecha date)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=dalbutrack_private.dalbu_real_actor();v_rev integer;v_anterior date;v_autorizador uuid;
 v_hora timestamptz;
begin
 if v_actor is null then raise exception using errcode='42501',message='Sin acceso al ensayo'; end if;
 -- Serialize authorizations and writes for this scope; no lock crosses notebooks.
 select e.revision,e.fecha into v_rev,v_anterior
 from dalbutrack_private.dalbu_real_inicio_estado e where e.ensayo_id=p_ensayo for update;
 if not found then raise exception using errcode='42501',message='Sin acceso al ensayo'; end if;
 perform 1 from dalbutrack_private.dalbu_real_miembros m
 where m.ensayo_id=p_ensayo and m.usuario_id=v_actor for share;
 if not exists(select 1 from public.dalbu_real_acceso() a where a.ensayo_id=p_ensayo and a.ver)
 then raise exception using errcode='42501',message='Sin acceso al ensayo'; end if;
 if coalesce(p_revision,-1)<>v_rev then raise exception using errcode='40001',message='La fecha cambió. Actualizá antes de continuar'; end if;
 if not dalbutrack_private.dalbu_real_inicio_vigente(p_ensayo,v_rev,v_actor) then
  raise exception using errcode='42501',message='Falta una autorización de un solo uso para esta revisión';
 end if;
 if p_fecha is null or not isfinite(p_fecha) or p_fecha is not distinct from v_anterior then
  raise exception using errcode='22023',message='Ingresá una fecha de inicio válida y distinta';
 end if;
 v_hora:=clock_timestamp();
 update dalbutrack_private.dalbu_real_inicio_autorizaciones g set consumido_en=v_hora
 where g.ensayo_id=p_ensayo and g.revision=v_rev and g.usuario_id=v_actor
 and g.consumido_en is null and g.invalidado_en is null returning g.autorizado_por into v_autorizador;
 if not found then raise exception using errcode='42501',message='Falta una autorización de un solo uso para esta revisión'; end if;
 update dalbutrack_private.dalbu_real_inicio_autorizaciones g set invalidado_en=v_hora
 where g.ensayo_id=p_ensayo and g.revision=v_rev and g.usuario_id<>v_actor
 and g.consumido_en is null and g.invalidado_en is null;
 update dalbutrack_private.dalbu_real_inicio_estado e set fecha=p_fecha,revision=v_rev+1
 where e.ensayo_id=p_ensayo and e.revision=v_rev;
 if not found then raise exception using errcode='40001',message='La fecha cambió. Actualizá antes de continuar'; end if;
 insert into dalbutrack_private.dalbu_real_inicio_auditoria(ensayo_id,revision,actor,autorizador,fecha_anterior,fecha_nueva)
 values(p_ensayo,v_rev+1,v_actor,v_autorizador,v_anterior,p_fecha);
 return true;
end $$;

-- A revoked membership must not reactivate a dormant grant if re-added later.
create function dalbutrack_private.dalbu_real_inicio_revocar_miembro()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
  update dalbutrack_private.dalbu_real_inicio_autorizaciones g set invalidado_en=clock_timestamp()
  where g.ensayo_id=old.ensayo_id and g.usuario_id=old.usuario_id and g.perfil_id=old.perfil_id
    and g.consumido_en is null and g.invalidado_en is null;
 elsif (new.ensayo_id,new.usuario_id,new.perfil_id) is distinct from (old.ensayo_id,old.usuario_id,old.perfil_id) then
  update dalbutrack_private.dalbu_real_inicio_autorizaciones g set invalidado_en=clock_timestamp()
  where g.ensayo_id=old.ensayo_id and g.usuario_id=old.usuario_id and g.perfil_id=old.perfil_id
    and g.consumido_en is null and g.invalidado_en is null;
 end if;
 return null;
end $$;
create trigger dalbu_real_inicio_revocar_miembro
after delete or update of ensayo_id,usuario_id,perfil_id on dalbutrack_private.dalbu_real_miembros
for each row execute function dalbutrack_private.dalbu_real_inicio_revocar_miembro();
revoke all on function dalbutrack_private.dalbu_real_inicio_revocar_miembro() from public,anon,authenticated,service_role;

revoke all on function dalbutrack_private.dalbu_real_inicio_vigente(uuid,integer,uuid),
 public.dalbu_real_inicio(uuid),public.dalbu_real_autorizar_inicio(uuid,uuid,text),public.dalbu_real_fijar_inicio(uuid,integer,date)
 from public,anon,authenticated,service_role;
grant execute on function public.dalbu_real_inicio(uuid),public.dalbu_real_autorizar_inicio(uuid,uuid,text),
 public.dalbu_real_fijar_inicio(uuid,integer,date) to authenticated;
commit;
