begin;
create table dalbutrack_private.permiso_catalogo_pausado (
 id uuid primary key,
 nombre text not null unique
);
insert into dalbutrack_private.permiso_catalogo_pausado(id,nombre) values
 ('7a27b03a-ef3c-4dc9-a55e-fca8693d5541','DalbuCidex · Repetición 2'),
 ('37a34d12-fb56-437d-a3d8-ff394791bd0f','Dalbubacter · Infectivas');
do $$
begin
 if exists(select 1 from dalbutrack_private.permiso_catalogo_pausado p join public.dalbuseed_ensayos e on e.id=p.id)
 then raise exception 'UUID reservado coincide con un ensayo activo'; end if;
end $$;
create table dalbutrack_private.perfil_permiso_pausado (
 perfil_id uuid not null references dalbutrack_private.cidex_directorio(id) on delete cascade,
 catalogo_id uuid not null references dalbutrack_private.permiso_catalogo_pausado(id) on delete restrict,
 ver boolean not null,
 cargar boolean not null,
 editar boolean not null,
 borrar boolean not null,
 calendario boolean not null,
 modificado_por uuid references auth.users(id) on delete set null,
 modificado_en timestamptz not null default clock_timestamp(),
 primary key(perfil_id,catalogo_id),
 check(ver or not(cargar or editar or borrar or calendario))
);
alter table dalbutrack_private.permiso_catalogo_pausado enable row level security;
alter table dalbutrack_private.perfil_permiso_pausado enable row level security;
revoke all on dalbutrack_private.permiso_catalogo_pausado,dalbutrack_private.perfil_permiso_pausado from public,anon,authenticated,service_role;

-- No Auth linkage, membership, invite generation, RLS or published realtime stream for these draft scopes.
create function public.dalbu_perfil_permisos_pausados(p_perfil uuid)
returns table(ensayo_id uuid,nombre text,producto text,ver boolean,cargar boolean,editar boolean,borrar boolean,
 calendario boolean,guardado boolean,vinculado boolean,aplicado boolean,pausado boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.dalbuseed_es_admin() or not exists(select 1 from auth.users a
 where a.id=auth.uid() and a.email_confirmed_at is not null and not coalesce(a.is_anonymous,false)
 and (a.banned_until is null or a.banned_until<=now()))
 then raise exception using errcode='42501',message='Solo administradores activos'; end if;
 if not exists(select 1 from dalbutrack_private.cidex_directorio where id=p_perfil)
 then raise exception using errcode='22023',message='Perfil no encontrado'; end if;
 return query select c.id,c.nombre,null::text,
 coalesce(p.ver,false),coalesce(p.cargar,false),coalesce(p.editar,false),
 coalesce(p.borrar,false),coalesce(p.calendario,false),p.perfil_id is not null,false,false,true
 from dalbutrack_private.permiso_catalogo_pausado c
 left join dalbutrack_private.perfil_permiso_pausado p on p.catalogo_id=c.id and p.perfil_id=p_perfil
 order by case when c.nombre like 'DalbuCidex%' then 1 else 2 end,c.id;
end;
$$;

create function public.dalbu_guardar_perfil_permisos_combinados(p_perfil uuid,p_permisos jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare v_item jsonb;v_id uuid;v_ids uuid[]:='{}';v_seed jsonb:='[]';v_ver boolean;v_cargar boolean;v_editar boolean;v_borrar boolean;v_calendario boolean;
begin
 if not public.dalbuseed_es_admin() or not exists(select 1 from auth.users a
 where a.id=auth.uid() and a.email_confirmed_at is not null and not coalesce(a.is_anonymous,false)
 and (a.banned_until is null or a.banned_until<=now()))
 then raise exception using errcode='42501',message='Solo administradores activos'; end if;
 if jsonb_typeof(p_permisos) is distinct from 'array' or octet_length(p_permisos::text)>65536
 then raise exception using errcode='22023',message='Formato de permisos no válido'; end if;
 if jsonb_array_length(p_permisos)>252 then raise exception using errcode='22023',message='Demasiados ensayos en un guardado'; end if;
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
   or (v_item - 'ensayo_id' - 'ver' - 'cargar' - 'editar' - 'borrar' - 'calendario')<>'{}'::jsonb
  then raise exception using errcode='22023',message='Permiso no válido'; end if;
  v_id:=(v_item->>'ensayo_id')::uuid;
  if v_id=any(v_ids) then raise exception using errcode='22023',message='Ensayo repetido'; end if;
  v_ids:=array_append(v_ids,v_id);
  if exists(select 1 from dalbutrack_private.permiso_catalogo_pausado where id=v_id) then
   v_ver:=(v_item->>'ver')::boolean;v_cargar:=(v_item->>'cargar')::boolean;
   v_editar:=(v_item->>'editar')::boolean;v_borrar:=(v_item->>'borrar')::boolean;v_calendario:=(v_item->>'calendario')::boolean;
   if not v_ver and (v_cargar or v_editar or v_borrar or v_calendario)
   then raise exception using errcode='22023',message='Para cargar o modificar primero habilitá Ver'; end if;
   insert into dalbutrack_private.perfil_permiso_pausado(
    perfil_id,catalogo_id,ver,cargar,editar,borrar,calendario,modificado_por)
   values(p_perfil,v_id,v_ver,v_cargar,v_editar,v_borrar,v_calendario,auth.uid())
   on conflict(perfil_id,catalogo_id) do update set ver=excluded.ver,cargar=excluded.cargar,editar=excluded.editar,
    borrar=excluded.borrar,calendario=excluded.calendario,modificado_por=excluded.modificado_por,modificado_en=clock_timestamp();
  else
   v_seed:=v_seed||jsonb_build_array(v_item);
  end if;
 end loop;
 -- The Seed endpoint performs the canonical membership-independent draft validation on the remaining rows.
 -- Any rejection rolls back this entire RPC, including staged paused draft writes.
 if jsonb_array_length(v_seed)>0 then perform public.dalbu_guardar_perfil_permisos(p_perfil,v_seed); end if;
end;
$$;
revoke all on function public.dalbu_perfil_permisos_pausados(uuid),public.dalbu_guardar_perfil_permisos_combinados(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.dalbu_perfil_permisos_pausados(uuid),public.dalbu_guardar_perfil_permisos_combinados(uuid,jsonb) to authenticated;
commit;
