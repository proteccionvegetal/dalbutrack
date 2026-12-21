begin;
create table if not exists dalbutrack_private.cidex_directorio(
 id uuid primary key default gen_random_uuid(),
 fuente text unique,
 nombre text not null check (char_length(nombre) between 1 and 100),
 usuario text check (usuario ~ '^[a-z0-9][a-z0-9._-]{1,39}$'),
 correo text check (char_length(correo)<=254 and correo ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
);
create unique index if not exists cidex_directorio_usuario ON dalbutrack_private.cidex_directorio(usuario) where usuario is not null;
alter table dalbutrack_private.cidex_directorio enable row level security;
revoke all on dalbutrack_private.cidex_directorio from public, anon, authenticated;
create or replace function public.dalbu_cidex_listar_directorio()
returns table(id uuid,nombre text,usuario text,correo text,cuenta_confirmada boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.dalbuseed_es_admin() is distinct from true then raise exception using errcode='42501',message='Solo administradores'; end if;
 return query select d.id,d.nombre,d.usuario,d.correo,exists(select 1 from auth.users u where lower(u.email)=d.correo and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())) from dalbutrack_private.cidex_directorio d order by lower(d.nombre),d.id;
end $$;
create or replace function public.dalbu_cidex_guardar_perfil(p_id uuid,p_nombre text,p_usuario text,p_correo text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_nombre text:=trim(p_nombre); v_usuario text:=nullif(lower(trim(p_usuario)),''); v_correo text:=nullif(lower(trim(p_correo)),'');
begin
 if public.dalbuseed_es_admin() is distinct from true then raise exception using errcode='42501',message='Solo administradores'; end if;
 if v_usuario='lemar' then raise exception using errcode='22023',message='Lemar es un usuario reservado'; end if;
 if p_id is null then
  insert into dalbutrack_private.cidex_directorio(nombre,usuario,correo) values(v_nombre,v_usuario,v_correo) returning id into v_id;
 else
  update dalbutrack_private.cidex_directorio set nombre=v_nombre,usuario=v_usuario,correo=v_correo where id=p_id returning id into v_id;
  if not found then raise exception using errcode='P0002',message='Perfil inexistente'; end if;
 end if;
 return v_id;
end $$;
revoke all on function public.dalbu_cidex_listar_directorio() from public,anon,authenticated;
revoke all on function public.dalbu_cidex_guardar_perfil(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.dalbu_cidex_listar_directorio() to authenticated;
grant execute on function public.dalbu_cidex_guardar_perfil(uuid,text,text,text) to authenticated;
commit;
