-- Aplicar después de dalbu-bacter-plantas.sql. No cambia las RPC anteriores.
begin;
alter table dalbutrack_private.dalbu_bacter_observaciones
 add column fenologia text check(fenologia ~ '^(SEMILLA|VE|V([1-9]|1[0-9]|2[0-2])|VT|R[1-6])$'),
 add column foto_privada bytea check(octet_length(foto_privada)<=2000000);

create function public.dalbu_bacter_visor()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.dalbu_real_acceso() a where a.ensayo_id='37a34d12-fb56-437d-a3d8-ff394791bd0f' and a.ver)
 then raise exception using errcode='42501',message='Acceso denegado'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'revision',revision,'sector',sector,'hilera',hilera,
 'planta',planta,'fecha',fecha,'estado',estado,'altura_cm',altura_cm,'nota',nota,'fenologia',fenologia,
 'foto',foto_privada is not null) order by fecha desc,sector,hilera,planta),'[]'::jsonb)
 from dalbutrack_private.dalbu_bacter_observaciones where ensayo_id='37a34d12-fb56-437d-a3d8-ff394791bd0f' and archivado_en is null);
end $$;

create function public.dalbu_bacter_imagen(p_id uuid)
returns text language sql stable security definer set search_path='' as $$
 select encode(o.foto_privada,'base64') from dalbutrack_private.dalbu_bacter_observaciones o
 where o.id=p_id and o.archivado_en is null and o.ensayo_id='37a34d12-fb56-437d-a3d8-ff394791bd0f'
 and exists(select 1 from public.dalbu_real_acceso() a where a.ensayo_id=o.ensayo_id and a.ver)
$$;

-- El lote se confirma en una única transacción. Cada fila usa los controles
-- originales de acceso, fecha, unicidad, revisión y auditoría.
create function public.dalbu_bacter_lote(p_filas jsonb,p_foto text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; saved jsonb; img bytea; n int:=jsonb_array_length(p_filas);
begin
 if n is null or n not between 1 and 196 then raise exception 'Selección inválida'; end if;
 if p_foto is not null then
  if n<>1 or length(p_foto)>2666668 then raise exception 'Foto inválida'; end if;
  img:=decode(p_foto,'base64');
  if substring(img from 1 for 3)<>decode('ffd8ff','hex') and substring(img from 1 for 8)<>decode('89504e470d0a1a0a','hex')
  then raise exception 'Formato inválido'; end if;
 end if;
 for r in select * from jsonb_to_recordset(p_filas) as x(p_id uuid,p_revision integer,p_sector integer,
 p_hilera integer,p_planta integer,p_fecha date,p_estado text,p_altura_cm numeric,p_nota text,fenologia text)
 order by p_sector,p_hilera,p_planta loop
  if r.p_hilera not between 1 and 7 or r.p_planta not between 1 and 28 or r.p_fecha>(now() at time zone 'America/Argentina/Cordoba')::date
   or (n>1 and (r.p_id is not null or r.p_altura_cm is not null)) then raise exception 'Datos inválidos'; end if;
  saved:=public.dalbu_bacter_guardar(r.p_id,r.p_revision,r.p_sector,r.p_hilera,r.p_planta,r.p_fecha,r.p_estado,r.p_altura_cm,r.p_nota);
  update dalbutrack_private.dalbu_bacter_observaciones set fenologia=r.fenologia,foto_privada=coalesce(img,foto_privada)
   where id=(saved->>'id')::uuid;
 end loop;
 return saved||jsonb_build_object('cantidad',n);
end $$;
revoke all on function public.dalbu_bacter_visor(),public.dalbu_bacter_imagen(uuid),public.dalbu_bacter_lote(jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.dalbu_bacter_visor(),public.dalbu_bacter_imagen(uuid),public.dalbu_bacter_lote(jsonb,text) to authenticated;
commit;
