-- Almacenamiento privado de informes y presentaciones. No contiene materiales reales.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('dalbuseed-resultados-artefactos','dalbuseed-resultados-artefactos',false,52428800,array['application/pdf','text/html'])
 on conflict(id) do nothing;
do $$begin
 if not exists(select 1 from storage.buckets where id='dalbuseed-resultados-artefactos' and name=id and public=false and file_size_limit=52428800 and allowed_mime_types=array['application/pdf','text/html']) then
 raise exception 'Configuración de bucket inesperada; no se alterará.';end if;
end;$$;
create table if not exists dalbutrack_private.dalbu_seed_eventos_artefactos(
 clave text not null references dalbutrack_private.dalbu_seed_resultados_eventos(clave),
 tipo text not null check(tipo in ('informe','presentacion','integrado')),
 archivo text not null unique check(archivo=clave||'/'||tipo||'-'||sha256||case when tipo='presentacion' then '.html' else '.pdf' end),
 nombre text not null check(length(nombre) between 5 and 240 and position('/' in nombre)=0 and position(chr(92) in nombre)=0 and nombre ~ case when tipo='presentacion' then '\.html$' else '\.pdf$' end),
 sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
 bytes bigint not null check(bytes between 1 and 52428800),
 primary key(clave,tipo)
);
alter table dalbutrack_private.dalbu_seed_eventos_artefactos enable row level security;
revoke all on table dalbutrack_private.dalbu_seed_eventos_artefactos from public,anon,authenticated,service_role;
create or replace function public.dalbu_seed_eventos_artefactos_listar(p_clave text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if dalbutrack_private.dalbu_real_actor() is null or public.dalbuseed_es_admin() is distinct from true then raise exception using errcode='42501',message='Solo administradores activos';end if;
 return coalesce((select jsonb_agg(to_jsonb(a) order by a.tipo) from dalbutrack_private.dalbu_seed_eventos_artefactos a where a.clave=p_clave),'[]'::jsonb);
end;$$;
create or replace function public.dalbu_seed_eventos_artefactos_acceso(p_archivo text) returns boolean
language sql stable security definer set search_path='' as $$
 select dalbutrack_private.dalbu_real_actor() is not null and public.dalbuseed_es_admin() is true and exists(select 1 from dalbutrack_private.dalbu_seed_eventos_artefactos a where a.archivo=p_archivo)
$$;
revoke all on function public.dalbu_seed_eventos_artefactos_listar(text), public.dalbu_seed_eventos_artefactos_acceso(text) from public,anon,authenticated,service_role;
grant execute on function public.dalbu_seed_eventos_artefactos_listar(text), public.dalbu_seed_eventos_artefactos_acceso(text) to authenticated;
drop policy if exists seed_eventos_artefactos_anon_guard on storage.objects;
create policy seed_eventos_artefactos_anon_guard on storage.objects as restrictive for all to anon
 using(bucket_id <> 'dalbuseed-resultados-artefactos') with check(bucket_id <> 'dalbuseed-resultados-artefactos');
drop policy if exists seed_eventos_artefactos_auth_read_guard on storage.objects;
create policy seed_eventos_artefactos_auth_read_guard on storage.objects as restrictive for select to authenticated
 using(bucket_id <> 'dalbuseed-resultados-artefactos' or public.dalbu_seed_eventos_artefactos_acceso(name));
drop policy if exists seed_eventos_artefactos_auth_read on storage.objects;
create policy seed_eventos_artefactos_auth_read on storage.objects for select to authenticated
 using(bucket_id='dalbuseed-resultados-artefactos' and public.dalbu_seed_eventos_artefactos_acceso(name));
drop policy if exists seed_eventos_artefactos_insert_guard on storage.objects;
create policy seed_eventos_artefactos_insert_guard on storage.objects as restrictive for insert to authenticated
 with check(bucket_id <> 'dalbuseed-resultados-artefactos');
drop policy if exists seed_eventos_artefactos_update_guard on storage.objects;
create policy seed_eventos_artefactos_update_guard on storage.objects as restrictive for update to authenticated
 using(bucket_id <> 'dalbuseed-resultados-artefactos') with check(bucket_id <> 'dalbuseed-resultados-artefactos');
drop policy if exists seed_eventos_artefactos_delete_guard on storage.objects;
create policy seed_eventos_artefactos_delete_guard on storage.objects as restrictive for delete to authenticated
 using(bucket_id <> 'dalbuseed-resultados-artefactos');
commit;
