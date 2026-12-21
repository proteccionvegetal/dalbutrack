begin;
alter table dalbutrack_private.dalbu_cidex_catalogo
 add column etiqueta text check (etiqueta=btrim(etiqueta) and char_length(etiqueta) between 1 and 120 and etiqueta !~ '[[:cntrl:]]'),
 add column archivado boolean not null default false,
 add column revision integer not null default 1 check (revision>0);
insert into dalbutrack_private.dalbu_cidex_catalogo(clave,nombre)
select distinct on (lower(l.tratamiento)) lower(l.tratamiento),l.tratamiento
from dalbutrack_private.dalbu_cidex_capturas l
order by lower(l.tratamiento),l.registrado_en,l.id on conflict(clave) do nothing;
create unique index dalbu_cidex_etiqueta_unica on dalbutrack_private.dalbu_cidex_catalogo(lower(coalesce(etiqueta,nombre)));
create function public.dalbu_cidex_catalogo_v2()
returns table(clave text,nombre text,etiqueta text,archivado boolean,revision integer)
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from public.dalbu_real_acceso() a where a.ensayo_id='7a27b03a-ef3c-4dc9-a55e-fca8693d5541'::uuid and a.ver)
 then raise insufficient_privilege; end if;
 return query select c.clave,c.nombre,coalesce(c.etiqueta,c.nombre),c.archivado,c.revision
 from dalbutrack_private.dalbu_cidex_catalogo c order by coalesce(c.etiqueta,c.nombre);
end $$;
create function public.dalbu_cidex_editar_tratamiento(p_clave text,p_revision integer,p_etiqueta text,p_archivado boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare n text:=btrim(p_etiqueta);
begin
 if not exists(select from public.dalbu_real_acceso() a where a.ensayo_id='7a27b03a-ef3c-4dc9-a55e-fca8693d5541'::uuid and a.admin)
 then raise insufficient_privilege; end if;
 if n is not null and (char_length(n) not between 1 and 120 or n ~ '[[:cntrl:]]') then raise invalid_parameter_value; end if;
 if n is not null and exists(select from dalbutrack_private.dalbu_cidex_catalogo c where c.clave<>p_clave and c.clave=lower(n)) then raise unique_violation; end if;
 if n is null and p_archivado is null then raise invalid_parameter_value; end if;
 update dalbutrack_private.dalbu_cidex_catalogo c set etiqueta=coalesce(n,c.etiqueta),archivado=coalesce(p_archivado,c.archivado),revision=c.revision+1
 where c.clave=p_clave and c.revision=p_revision;
 if not found then raise serialization_failure; end if;
 return true;
end $$;
create function dalbutrack_private.dalbu_cidex_respetar_archivo()
returns trigger language plpgsql security definer set search_path='' as $$
declare inactivo boolean;
begin
 if tg_op='UPDATE' then
  if old.tratamiento=new.tratamiento then return new; end if;
 end if;
 select c.archivado into inactivo from dalbutrack_private.dalbu_cidex_catalogo c
 where c.clave=lower(new.tratamiento) for share;
 if inactivo is true then raise exception using errcode='40001',message='El tratamiento fue archivado'; end if;
 return new;
end $$;
create trigger dalbu_cidex_respetar_archivo before insert or update of tratamiento
 on dalbutrack_private.dalbu_cidex_capturas for each row execute function dalbutrack_private.dalbu_cidex_respetar_archivo();
revoke all on function public.dalbu_cidex_catalogo_v2(),public.dalbu_cidex_editar_tratamiento(text,integer,text,boolean),dalbutrack_private.dalbu_cidex_respetar_archivo() from public,anon,authenticated,service_role;
grant execute on function public.dalbu_cidex_catalogo_v2(),public.dalbu_cidex_editar_tratamiento(text,integer,text,boolean) to authenticated;
commit;
