begin;

create function public.dalbu_aplicar_curasemillas_lote(
 p_perfil uuid, p_ensayos uuid[], p_correo_confirmado text, p_vincular boolean default false
) returns integer language plpgsql security definer set search_path='' as $$
declare
 v_correo text; v_uid uuid; v_vinculado uuid; v_ensayo uuid; v_total integer;
begin
 if public.dalbuseed_es_admin() is distinct from true
 or not exists(select 1 from auth.users a where a.id=auth.uid() and a.email_confirmed_at is not null
 and not coalesce(a.is_anonymous,false) and (a.banned_until is null or a.banned_until<=now())) then
  raise exception using errcode='42501',message='Solo administradores activos';
 end if;

 v_total:=coalesce(cardinality(p_ensayos),0);
 if v_total not between 1 and 40 or array_ndims(p_ensayos)<>1
 or v_total<>(select count(distinct id) from unnest(p_ensayos) as x(id)) then
  raise exception using errcode='22023',message='La selección de curasemillas no es válida';
 end if;
 select lower(btrim(d.correo)) into v_correo from dalbutrack_private.cidex_directorio d where d.id=p_perfil for update;
 if v_correo is null or v_correo is distinct from lower(btrim(p_correo_confirmado)) then
  raise exception using errcode='22023',message='El correo de la ficha no coincide';
 end if;

 select a.id into strict v_uid from auth.users a
 where lower(btrim(a.email))=v_correo and a.email_confirmed_at is not null
 and not coalesce(a.is_anonymous,false) and (a.banned_until is null or a.banned_until<=now())
 for share;
 if v_uid=auth.uid() or exists(select 1 from public.dalbuseed_admins a where a.usuario_id=v_uid) then
  raise exception using errcode='42501',message='No se modifican permisos de administradores desde este panel';
 end if;
 select v.usuario_id into v_vinculado from dalbutrack_private.perfil_cuenta_verificada v where v.perfil_id=p_perfil for share;
 if v_vinculado is not null and v_vinculado<>v_uid then
  raise exception using errcode='42501',message='La ficha ya está vinculada a otra cuenta';
 end if;

 for v_ensayo in select id from unnest(p_ensayos) as x(id) order by id loop
  perform 1 from public.dalbuseed_ensayos e where e.id=v_ensayo
   and e.producto is not null and not e.dividido and e.archivado_en is null for update;
  if not found then raise exception using errcode='22023',message='El lote solo admite curasemillas activos'; end if;
  perform 1 from dalbutrack_private.perfil_permiso_intento i where i.perfil_id=p_perfil and i.ensayo_id=v_ensayo for update;
  if not found then raise exception using errcode='22023',message='Guardá los permisos elegidos antes de aplicarlos'; end if;
 end loop;

 if v_vinculado is null then
  if p_vincular is distinct from true then raise exception using errcode='42501',message='Confirmá la vinculación del correo guardado'; end if;
  if exists(select 1 from dalbutrack_private.cidex_directorio d where d.id<>p_perfil and lower(btrim(d.correo))=v_correo)
   or exists(select 1 from dalbutrack_private.perfil_cuenta_verificada v where v.usuario_id=v_uid) then
   raise exception using errcode='42501',message='La cuenta ya está asociada a otra ficha';
  end if;
  insert into dalbutrack_private.perfil_cuenta_verificada(perfil_id,usuario_id) values(p_perfil,v_uid);
 end if;

 for v_ensayo in select id from unnest(p_ensayos) as x(id) order by id loop
  perform public.dalbu_aplicar_perfil_permiso(p_perfil,v_ensayo,v_correo);
 end loop;
 return v_total;
exception
 when no_data_found or too_many_rows then
  raise exception using errcode='22023',message='No hay una única cuenta activa con este correo confirmado';
 when unique_violation then
  raise exception using errcode='42501',message='La cuenta ya está vinculada a otro perfil; revisá la ficha';
end $$;
revoke all on function public.dalbu_aplicar_curasemillas_lote(uuid,uuid[],text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.dalbu_aplicar_curasemillas_lote(uuid,uuid[],text,boolean) to authenticated;

commit;
