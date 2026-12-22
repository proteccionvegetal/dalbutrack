begin;
-- Existing readings remain untouched. Only new readings require a previously saved start.
create or replace function dalbutrack_private.dalbuseed_exigir_inicio_ve()
returns trigger language plpgsql set search_path='' as $$
declare
 v_etapa text;
 v_previa text;
 v_nueva text;
 v_pendiente text;
begin
 foreach v_etapa in array array['VE','V1','V2','V3'] loop
  v_previa:=old.estado#>>array['dates',v_etapa];
  v_nueva:=new.estado#>>array['dates',v_etapa];
  if v_nueva is distinct from v_previa and coalesce(v_nueva,'')<>'' then
   if v_nueva !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$'
      or to_char(v_nueva::timestamp,'YYYY-MM-DD"T"HH24:MI')<>v_nueva then
    raise exception using errcode='22023',message='Fecha y hora inválidas para '||v_etapa;
   end if;
   if v_etapa<>'VE' and coalesce(old.estado#>>'{dates,VE}','')='' then
    raise exception using errcode='22023',message='Guardá la fecha de VE primero';
   end if;
  end if;
  if coalesce(v_previa,'')<>'' and coalesce(v_nueva,'')='' then
   raise exception using errcode='22023',message='No se puede dejar sin fecha de inicio al estadio '||v_etapa;
  end if;
 end loop;
 select x.value->>'s' into v_pendiente
  from jsonb_each(coalesce(new.estado->'rows','{}'::jsonb)) x
  where not(coalesce(old.estado->'rows','{}'::jsonb) ? x.key)
    and (coalesce(old.estado#>>'{dates,VE}','')='' or coalesce(old.estado#>>array['dates',x.value->>'s'],'')='')
  limit 1;
 if found then
  raise exception using errcode='22023',message='Guardá la fecha y hora de inicio antes de cargar lecturas de '||coalesce(v_pendiente,'este estadio');
 end if;
 return new;
end;
$$;
revoke all on function dalbutrack_private.dalbuseed_exigir_inicio_ve() from public,anon,authenticated,service_role;
drop trigger if exists dalbuseed_exigir_inicio_ve on public.dalbuseed_ensayos;
create trigger dalbuseed_exigir_inicio_ve before update of estado on public.dalbuseed_ensayos
for each row execute function dalbutrack_private.dalbuseed_exigir_inicio_ve();
commit;
