begin;

create table dalbutrack_private.dalbu_bacter_observaciones (
 id uuid primary key default gen_random_uuid(),
 ensayo_id uuid not null default '37a34d12-fb56-437d-a3d8-ff394791bd0f'
  references dalbutrack_private.dalbu_real_revistas(ensayo_id) on delete restrict
  check(ensayo_id='37a34d12-fb56-437d-a3d8-ff394791bd0f'::uuid),
 sector integer not null check(sector between 1 and 4),
 hilera integer not null check(hilera between 1 and 999),
 planta integer not null check(planta between 1 and 999),
 fecha date not null check(isfinite(fecha)),
 estado text not null check(estado in ('sin_observaciones','con_observaciones','no_evaluada')),
 altura_cm numeric check(altura_cm between 0 and 1000),
 nota text not null default '' check(char_length(nota)<=2000),
 usuario_creador uuid references auth.users(id) on delete set null,
 registrado_en timestamptz not null default clock_timestamp(),
 actualizado_en timestamptz not null default clock_timestamp(),
 revision integer not null default 1 check(revision>0),
 archivado_en timestamptz
);
create unique index dalbu_bacter_una_observacion_activa
 on dalbutrack_private.dalbu_bacter_observaciones(ensayo_id,fecha desc,sector,hilera,planta) where archivado_en is null;
create table dalbutrack_private.dalbu_bacter_observacion_audit (
 observacion_id uuid not null references dalbutrack_private.dalbu_bacter_observaciones(id) on delete restrict,
 revision integer not null check(revision>0),
 actor uuid references auth.users(id) on delete set null,
 accion text not null check(accion in ('cargar','editar','archivar')),
 ocurrido_en timestamptz not null default clock_timestamp(),
 primary key(observacion_id,revision)
);
alter table dalbutrack_private.dalbu_bacter_observaciones enable row level security;
alter table dalbutrack_private.dalbu_bacter_observacion_audit enable row level security;
revoke all on dalbutrack_private.dalbu_bacter_observaciones,dalbutrack_private.dalbu_bacter_observacion_audit
 from public,anon,authenticated,service_role;

create function public.dalbu_bacter_plantas()
returns table(id uuid,sector integer,hilera integer,planta integer,fecha date,estado text,altura_cm numeric,nota text,revision integer)
language plpgsql stable security definer set search_path='' as $$
declare v_scope constant uuid:='37a34d12-fb56-437d-a3d8-ff394791bd0f';
begin
 if not exists(select 1 from public.dalbu_real_acceso() a where a.ensayo_id=v_scope and a.ver)
 then raise exception using errcode='42501',message='Sin acceso a Dalbubacter'; end if;
 return query select o.id,o.sector,o.hilera,o.planta,o.fecha,o.estado,o.altura_cm,o.nota,o.revision
 from dalbutrack_private.dalbu_bacter_observaciones o where o.ensayo_id=v_scope and o.archivado_en is null
 order by o.fecha desc,o.sector,o.hilera,o.planta,o.id limit 1000;
end $$;

create function public.dalbu_bacter_guardar(p_id uuid,p_revision integer,p_sector integer,p_hilera integer,p_planta integer,
 p_fecha date,p_estado text,p_altura_cm numeric,p_nota text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_scope constant uuid:='37a34d12-fb56-437d-a3d8-ff394791bd0f';
 v_actor uuid:=dalbutrack_private.dalbu_real_actor();v_id uuid;v_rev integer;v_inicio date;
 v_nota text:=btrim(coalesce(p_nota,''));
begin
 if v_actor is null then raise exception using errcode='42501',message='Sin acceso a Dalbubacter'; end if;
 -- Serialize changing the notebook start with the date prerequisite of writes.
 select e.fecha into v_inicio from dalbutrack_private.dalbu_real_inicio_estado e where e.ensayo_id=v_scope for share;
 perform 1 from dalbutrack_private.dalbu_real_miembros m where m.ensayo_id=v_scope and m.usuario_id=v_actor for share;
 if not exists(select 1 from public.dalbu_real_acceso() a where a.ensayo_id=v_scope
  and case when p_id is null then a.cargar else a.editar end)
 then raise exception using errcode='42501',message='Sin permiso para guardar esta observación'; end if;
 if v_inicio is null then raise exception using errcode='22023',message='Falta una fecha de inicio confirmada'; end if;
 if coalesce(p_sector,0) not between 1 and 4 or coalesce(p_hilera,0) not between 1 and 999
  or coalesce(p_planta,0) not between 1 and 999 or p_fecha is null or not isfinite(p_fecha)
  or coalesce(p_estado,'') not in ('sin_observaciones','con_observaciones','no_evaluada')
  or (p_altura_cm is not null and p_altura_cm not between 0 and 1000)
  or char_length(coalesce(p_nota,''))>2000 or (p_id is null and coalesce(p_revision,0)<>0)
  or (p_id is not null and coalesce(p_revision,0)<1)
 then raise exception using errcode='22023',message='Datos de observación no válidos'; end if;
 if p_fecha<v_inicio then raise exception using errcode='22023',message='La observación no puede ser anterior a la fecha de inicio'; end if;
 begin
  if p_id is null then
   insert into dalbutrack_private.dalbu_bacter_observaciones(sector,hilera,planta,fecha,estado,altura_cm,nota,usuario_creador)
   values(p_sector,p_hilera,p_planta,p_fecha,p_estado,p_altura_cm,v_nota,v_actor)
   returning id,revision into v_id,v_rev;
  else
   update dalbutrack_private.dalbu_bacter_observaciones o
   set sector=p_sector,hilera=p_hilera,planta=p_planta,fecha=p_fecha,estado=p_estado,altura_cm=p_altura_cm,
    nota=v_nota,actualizado_en=clock_timestamp(),revision=o.revision+1
   where o.id=p_id and o.ensayo_id=v_scope and o.revision=p_revision and o.archivado_en is null
   returning o.id,o.revision into v_id,v_rev;
   if not found then raise exception using errcode='40001',message='La observación cambió o ya no está disponible'; end if;
  end if;
 exception when unique_violation then
  raise exception using errcode='23505',message='Ya hay una observación activa para esa planta y fecha';
 end;
 insert into dalbutrack_private.dalbu_bacter_observacion_audit(observacion_id,revision,actor,accion)
 values(v_id,v_rev,v_actor,case when p_id is null then 'cargar' else 'editar' end);
 return jsonb_build_object('id',v_id,'revision',v_rev);
end $$;

create function public.dalbu_bacter_archivar(p_id uuid,p_revision integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_scope constant uuid:='37a34d12-fb56-437d-a3d8-ff394791bd0f';
 v_actor uuid:=dalbutrack_private.dalbu_real_actor();v_rev integer;
begin
 if v_actor is null then raise exception using errcode='42501',message='Sin acceso a Dalbubacter'; end if;
 perform 1 from dalbutrack_private.dalbu_real_miembros m where m.ensayo_id=v_scope and m.usuario_id=v_actor for share;
 if not exists(select 1 from public.dalbu_real_acceso() a where a.ensayo_id=v_scope and a.borrar)
 then raise exception using errcode='42501',message='Sin permiso para archivar esta observación'; end if;
 if p_id is null or coalesce(p_revision,0)<1
 then raise exception using errcode='22023',message='Datos de observación no válidos'; end if;
 update dalbutrack_private.dalbu_bacter_observaciones o
 set archivado_en=clock_timestamp(),actualizado_en=clock_timestamp(),revision=o.revision+1
 where o.id=p_id and o.ensayo_id=v_scope and o.revision=p_revision and o.archivado_en is null
 returning o.revision into v_rev;
 if not found then raise exception using errcode='40001',message='La observación cambió o ya no está disponible'; end if;
 insert into dalbutrack_private.dalbu_bacter_observacion_audit(observacion_id,revision,actor,accion)
 values(p_id,v_rev,v_actor,'archivar');
 return true;
end $$;

revoke all on function public.dalbu_bacter_plantas(),
 public.dalbu_bacter_guardar(uuid,integer,integer,integer,integer,date,text,numeric,text),
 public.dalbu_bacter_archivar(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.dalbu_bacter_plantas(),
 public.dalbu_bacter_guardar(uuid,integer,integer,integer,integer,date,text,numeric,text),
 public.dalbu_bacter_archivar(uuid,integer) to authenticated;
commit;
