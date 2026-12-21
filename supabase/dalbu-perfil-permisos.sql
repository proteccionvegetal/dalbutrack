begin;

create table dalbutrack_private.perfil_cuenta_verificada (
 perfil_id uuid primary key references dalbutrack_private.cidex_directorio(id) on delete cascade,
 usuario_id uuid not null unique references auth.users(id) on delete cascade,
 verificado_en timestamptz not null default clock_timestamp()
);
alter table dalbutrack_private.perfil_cuenta_verificada enable row level security;
revoke all on dalbutrack_private.perfil_cuenta_verificada from public,anon,authenticated,service_role;

create table dalbutrack_private.perfil_permiso_intento (
 perfil_id uuid not null references dalbutrack_private.cidex_directorio(id) on delete cascade,
 ensayo_id uuid not null references public.dalbuseed_ensayos(id) on delete cascade,
 ver boolean not null,
 cargar boolean not null,
 editar boolean not null,
 borrar boolean not null,
 calendario boolean not null,
 modificado_por uuid references auth.users(id) on delete set null,
 modificado_en timestamptz not null default clock_timestamp(),
 primary key(perfil_id,ensayo_id),
 check(ver or not(cargar or editar or borrar or calendario))
);
alter table dalbutrack_private.perfil_permiso_intento enable row level security;
revoke all on dalbutrack_private.perfil_permiso_intento from public,anon,authenticated,service_role;

create function public.dalbu_perfil_permisos(p_perfil uuid)
returns table(ensayo_id uuid,nombre text,producto text,ver boolean,cargar boolean,editar boolean,borrar boolean,calendario boolean,guardado boolean,vinculado boolean,aplicado boolean)
language plpgsql stable security definer set search_path='' as $$
declare v_uid uuid;
begin
 if not public.dalbuseed_es_admin() or not exists(select 1 from auth.users a where a.id=auth.uid() and a.email_confirmed_at is not null and not coalesce(a.is_anonymous,false) and (a.banned_until is null or a.banned_until<=now())) then raise exception using errcode='42501',message='Solo administradores activos'; end if;
 if not exists(select 1 from dalbutrack_private.cidex_directorio where id=p_perfil)
 then raise exception using errcode='22023',message='Perfil no encontrado'; end if;
 select u.id into v_uid
 from dalbutrack_private.perfil_cuenta_verificada v join dalbutrack_private.cidex_directorio d on d.id=v.perfil_id
 join auth.users u on u.id=v.usuario_id
 where v.perfil_id=p_perfil and lower(btrim(u.email))=lower(btrim(d.correo))
 and not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null
 and (u.banned_until is null or u.banned_until<=now())
 and not exists(select 1 from public.dalbuseed_admins a where a.usuario_id=u.id);
 return query
 select e.id,e.nombre,e.producto,
 coalesce(i.ver,m.usuario_id is not null),coalesce(i.cargar,m.puede_cargar,false),
 coalesce(i.editar,m.puede_editar,false),coalesce(i.borrar,m.puede_borrar,false),
 coalesce(i.calendario,m.puede_calendario,false),i.perfil_id is not null,v_uid is not null,
 v_uid is not null and i.perfil_id is not null and i.ver=(m.usuario_id is not null)
 and i.cargar=coalesce(m.puede_cargar,false) and i.editar=coalesce(m.puede_editar,false)
 and i.borrar=coalesce(m.puede_borrar,false) and i.calendario=coalesce(m.puede_calendario,false)
 from public.dalbuseed_ensayos e
 left join dalbutrack_private.perfil_permiso_intento i on i.ensayo_id=e.id and i.perfil_id=p_perfil
 left join public.dalbuseed_integrantes m on m.ensayo_id=e.id and m.usuario_id=v_uid
 where not e.dividido order by e.nombre,e.id;
end;
$$;

create function public.dalbu_guardar_perfil_permisos(p_perfil uuid,p_permisos jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare v_item jsonb;v_id uuid;v_ver boolean;v_cargar boolean;v_editar boolean;v_borrar boolean;v_calendario boolean;v_ensayos uuid[]:='{}';
begin
 if not public.dalbuseed_es_admin() or not exists(select 1 from auth.users a where a.id=auth.uid() and a.email_confirmed_at is not null and not coalesce(a.is_anonymous,false) and (a.banned_until is null or a.banned_until<=now())) then raise exception using errcode='42501',message='Solo administradores activos'; end if;
 if jsonb_typeof(p_permisos) is distinct from 'array' or octet_length(p_permisos::text)>65536
 then raise exception using errcode='22023',message='Formato de permisos no válido'; end if;
 if jsonb_array_length(p_permisos)>250 then raise exception using errcode='22023',message='Demasiados ensayos en un guardado'; end if;
 perform 1 from dalbutrack_private.cidex_directorio where id=p_perfil for update;
 if not found then raise exception using errcode='22023',message='Perfil no encontrado'; end if;
 for v_item in select value from jsonb_array_elements(p_permisos) loop
  if jsonb_typeof(v_item) is distinct from 'object'
   or coalesce(v_item->>'ensayo_id','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
   or jsonb_typeof(v_item->'ver') is distinct from 'boolean'
   or jsonb_typeof(v_item->'cargar') is distinct from 'boolean'
   or jsonb_typeof(v_item->'editar') is distinct from 'boolean'
   or jsonb_typeof(v_item->'borrar') is distinct from 'boolean'
   or jsonb_typeof(v_item->'calendario') is distinct from 'boolean'
   or (v_item - 'ensayo_id' - 'ver' - 'cargar' - 'editar' - 'borrar' - 'calendario') <> '{}'::jsonb
  then raise exception using errcode='22023',message='Permiso no válido'; end if;
  v_id:=(v_item->>'ensayo_id')::uuid;
  if v_id=any(v_ensayos) or not exists(select 1 from public.dalbuseed_ensayos where id=v_id and not dividido)
  then raise exception using errcode='22023',message='Ensayo no disponible o repetido'; end if;
  v_ensayos:=array_append(v_ensayos,v_id);
  v_ver:=(v_item->>'ver')::boolean;v_cargar:=(v_item->>'cargar')::boolean;
  v_editar:=(v_item->>'editar')::boolean;v_borrar:=(v_item->>'borrar')::boolean;v_calendario:=(v_item->>'calendario')::boolean;
  if not v_ver and (v_cargar or v_editar or v_borrar or v_calendario)
  then raise exception using errcode='22023',message='Para cargar o modificar primero habilitá Ver'; end if;
  insert into dalbutrack_private.perfil_permiso_intento(
   perfil_id,ensayo_id,ver,cargar,editar,borrar,calendario,modificado_por)
  values(p_perfil,v_id,v_ver,v_cargar,v_editar,v_borrar,v_calendario,auth.uid())
  on conflict(perfil_id,ensayo_id) do update set ver=excluded.ver,cargar=excluded.cargar,editar=excluded.editar,
   borrar=excluded.borrar,calendario=excluded.calendario,modificado_por=excluded.modificado_por,modificado_en=clock_timestamp();
 end loop;
end;
$$;

create function public.dalbu_aplicar_perfil_permiso(p_perfil uuid,p_ensayo uuid,p_correo_confirmado text)
returns void language plpgsql security definer set search_path='' as $$
declare v_correo text;v_uid uuid;v_email_auth text;v_confirmado timestamptz;v_anon boolean;v_baja timestamptz;v_intento dalbutrack_private.perfil_permiso_intento%rowtype;
begin
 if not public.dalbuseed_es_admin() or not exists(select 1 from auth.users a where a.id=auth.uid() and a.email_confirmed_at is not null and not coalesce(a.is_anonymous,false) and (a.banned_until is null or a.banned_until<=now())) then raise exception using errcode='42501',message='Solo administradores activos'; end if;
 select lower(btrim(d.correo)) into v_correo from dalbutrack_private.cidex_directorio d where d.id=p_perfil for update;
 if not found or v_correo is null or v_correo is distinct from lower(btrim(p_correo_confirmado))
 then raise exception using errcode='22023',message='El correo no coincide con el perfil actual'; end if;
 select usuario_id into v_uid from dalbutrack_private.perfil_cuenta_verificada where perfil_id=p_perfil for share;
 if not found then raise exception using errcode='42501',message='El perfil no tiene una cuenta verificada'; end if;
 if auth.uid()=v_uid or exists(select 1 from public.dalbuseed_admins a where a.usuario_id=v_uid)
 then raise exception using errcode='42501',message='No se modifican permisos de administradores desde este panel'; end if;
 select u.email,u.email_confirmed_at,u.is_anonymous,u.banned_until into v_email_auth,v_confirmado,v_anon,v_baja
 from auth.users u where u.id=v_uid for share;
 if not found or v_confirmado is null or coalesce(v_anon,false)
 or lower(btrim(v_email_auth)) is distinct from v_correo
 or (v_baja is not null and v_baja>now())
 then raise exception using errcode='42501',message='No hay una cuenta verificada activa para este perfil'; end if;
 perform 1 from public.dalbuseed_ensayos e where e.id=p_ensayo and not e.dividido for update;
 if not found then raise exception using errcode='22023',message='Ensayo no disponible'; end if;
 select * into v_intento from dalbutrack_private.perfil_permiso_intento where perfil_id=p_perfil and ensayo_id=p_ensayo for update;
 if not found then raise exception using errcode='22023',message='Guardá los permisos de este ensayo antes de aplicarlos'; end if;
 perform public.dalbuseed_admin_permiso(p_ensayo,v_correo,v_intento.ver,v_intento.cargar,v_intento.editar,v_intento.borrar,v_intento.calendario);
 if not v_intento.ver then
  delete from public.dalbuseed_enlaces where ensayo_id=p_ensayo and usuario_id=v_uid and usado is null;
 end if;
end;
$$;

revoke all on function public.dalbu_perfil_permisos(uuid),public.dalbu_guardar_perfil_permisos(uuid,jsonb),public.dalbu_aplicar_perfil_permiso(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.dalbu_perfil_permisos(uuid),public.dalbu_guardar_perfil_permisos(uuid,jsonb),public.dalbu_aplicar_perfil_permiso(uuid,uuid,text) to authenticated;
commit;
