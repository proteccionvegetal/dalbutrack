begin;
alter table public.dalbuseed_ensayos add column archivado_en timestamptz;
do $$
begin
 update public.dalbuseed_ensayos
 set archivado_en=transaction_timestamp()
 where id='c6b8c0e9-51b5-4b0e-8cb9-20ad0027a711'::uuid
 and nombre='Prueba ficticia · DalbuSeed' and producto is null and not dividido;
 if not found then raise exception 'No se encontró exactamente el entorno de prueba'; end if;
end $$;
create policy dalbuseed_no_archivo on public.dalbuseed_ensayos as restrictive
 for select to authenticated using(archivado_en is null);
create policy dalbuseed_cambios_no_archivo on public.dalbuseed_cambios as restrictive
 for select to authenticated using(exists(
  select 1 from public.dalbuseed_ensayos e where e.id=dalbuseed_cambios.ensayo_id and e.archivado_en is null
 ));
create function public.dalbuseed_proteger_archivo()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='dalbuseed_ensayos' then
  if old.archivado_en is not null then
   raise exception using errcode='42501',message='El ensayo está archivado';
  end if;
 elsif exists(select 1 from public.dalbuseed_ensayos e where e.id=new.ensayo_id and e.archivado_en is not null) then
  raise exception using errcode='42501',message='El ensayo está archivado';
 end if;
 return new;
end $$;
revoke all on function public.dalbuseed_proteger_archivo() from public,anon,authenticated,service_role;
create trigger dalbuseed_proteger_archivo before update of estado,revision on public.dalbuseed_ensayos
 for each row execute function public.dalbuseed_proteger_archivo();
create trigger dalbuseed_no_membresias_archivo before insert or update on public.dalbuseed_integrantes
 for each row execute function public.dalbuseed_proteger_archivo();
create trigger dalbuseed_no_enlaces_archivo before insert or update on public.dalbuseed_enlaces
 for each row execute function public.dalbuseed_proteger_archivo();
commit;
