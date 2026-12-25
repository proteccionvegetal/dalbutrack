-- Bucket privado de informes históricos. Sin archivos ni metadatos de ensayos reales.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('dalbuseed-informes-historicos','dalbuseed-informes-historicos',false,20971520,array['application/pdf'])
 on conflict(id) do nothing;
do $$begin
 if not exists(select 1 from storage.buckets where id='dalbuseed-informes-historicos' and name=id and public=false and file_size_limit=20971520 and allowed_mime_types=array['application/pdf']) then
  raise exception 'Configuración de bucket inesperada; no se alterará.';
 end if;
end;$$;
create table if not exists dalbutrack_private.dalbu_seed_informes (
 repeticion integer primary key references dalbutrack_private.dalbu_seed_historico(repeticion),
 archivo text not null unique check(archivo=('rep-'||repeticion||'/informe-'||sha256||'.pdf')),
 nombre text not null check(length(nombre) between 5 and 240 and right(nombre,4)='.pdf' and position('/' in nombre)=0 and position(chr(92) in nombre)=0),
 sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
 bytes bigint not null check(bytes between 1 and 20971520)
);
alter table dalbutrack_private.dalbu_seed_informes enable row level security;
revoke all on dalbutrack_private.dalbu_seed_informes from public,anon,authenticated,service_role;
create or replace function public.dalbu_seed_informe_acceso(p_archivo text) returns boolean
language sql stable security definer set search_path='' as $$
 select dalbutrack_private.dalbu_real_actor() is not null and public.dalbuseed_es_admin() is true and exists(
 select 1 from dalbutrack_private.dalbu_seed_informes i where i.archivo=p_archivo)
$$;
create or replace function public.dalbu_seed_informe_leer(p_repeticion integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if dalbutrack_private.dalbu_real_actor() is null or public.dalbuseed_es_admin() is distinct from true then
   raise exception using errcode='42501',message='Solo administradores activos';
 end if;
 return (select to_jsonb(i) from dalbutrack_private.dalbu_seed_informes i where i.repeticion=p_repeticion);
end;$$;
revoke all on function public.dalbu_seed_informe_acceso(text), public.dalbu_seed_informe_leer(integer) from public,anon,authenticated,service_role;
grant execute on function public.dalbu_seed_informe_acceso(text), public.dalbu_seed_informe_leer(integer) to authenticated;
-- Restrictive policies ensure unrelated permissive policies cannot expose this bucket.
drop policy if exists seed_informes_anon_guard on storage.objects;
create policy seed_informes_anon_guard on storage.objects as restrictive for all to anon
 using(bucket_id <> 'dalbuseed-informes-historicos') with check(bucket_id <> 'dalbuseed-informes-historicos');
drop policy if exists seed_informes_auth_read_guard on storage.objects;
create policy seed_informes_auth_read_guard on storage.objects as restrictive for select to authenticated
 using(bucket_id <> 'dalbuseed-informes-historicos' or public.dalbu_seed_informe_acceso(name));
drop policy if exists seed_informes_auth_read on storage.objects;
create policy seed_informes_auth_read on storage.objects for select to authenticated
 using(bucket_id='dalbuseed-informes-historicos' and public.dalbu_seed_informe_acceso(name));
drop policy if exists seed_informes_insert_guard on storage.objects;
create policy seed_informes_insert_guard on storage.objects as restrictive for insert to authenticated
 with check(bucket_id <> 'dalbuseed-informes-historicos');
drop policy if exists seed_informes_update_guard on storage.objects;
create policy seed_informes_update_guard on storage.objects as restrictive for update to authenticated
 using(bucket_id <> 'dalbuseed-informes-historicos') with check(bucket_id <> 'dalbuseed-informes-historicos');
drop policy if exists seed_informes_delete_guard on storage.objects;
create policy seed_informes_delete_guard on storage.objects as restrictive for delete to authenticated
 using(bucket_id <> 'dalbuseed-informes-historicos');
commit;
