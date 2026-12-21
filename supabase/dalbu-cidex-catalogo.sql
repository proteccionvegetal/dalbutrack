-- Catalogo de nombres de DalbuCidex. No modifica lecturas ni permisos existentes.
begin;
create table dalbutrack_private.dalbu_cidex_catalogo (
  clave text primary key,
  nombre text not null check (char_length(nombre) between 1 and 120
    and nombre=btrim(nombre) and nombre !~ '[[:cntrl:]]' and clave=lower(nombre)),
  creado_por uuid references auth.users(id) on delete set null,
  creado_en timestamptz not null default now()
);
alter table dalbutrack_private.dalbu_cidex_catalogo enable row level security;
revoke all on dalbutrack_private.dalbu_cidex_catalogo from public,anon,authenticated,service_role;

create function public.dalbu_cidex_catalogo()
returns table(nombre text)
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.dalbu_real_acceso() a where
    a.ensayo_id='7a27b03a-ef3c-4dc9-a55e-fca8693d5541'::uuid and a.ver) then
    raise exception using errcode='42501',message='Sin acceso a DalbuCidex';
  end if;
  return query select c.nombre from dalbutrack_private.dalbu_cidex_catalogo c order by c.nombre;
end $$;

create function public.dalbu_cidex_agregar_tratamiento(p_nombre text)
returns text
language plpgsql security definer set search_path='' as $$
declare n text:=btrim(p_nombre); k text; historico text;
  actor uuid:=dalbutrack_private.dalbu_real_actor();
begin
  if actor is null or not exists(select from public.dalbu_real_acceso() a where
    a.ensayo_id='7a27b03a-ef3c-4dc9-a55e-fca8693d5541'::uuid and a.admin) then
    raise exception using errcode='42501',message='Solo el administrador puede agregar tratamientos';
  end if;
  if coalesce(char_length(n),0) not between 1 and 120 or n ~ '[[:cntrl:]]' then
    raise exception using errcode='22023',message='Nombre de tratamiento no valido';
  end if;
  k:=lower(n);
  select l.tratamiento into historico from dalbutrack_private.dalbu_cidex_capturas l
    where l.archivado_en is null and lower(l.tratamiento)=k order by l.registrado_en,l.id limit 1;
  n:=coalesce(historico,n);
  insert into dalbutrack_private.dalbu_cidex_catalogo (clave,nombre,creado_por)
    values(k,n,actor) on conflict(clave) do nothing;
  return (select c.nombre from dalbutrack_private.dalbu_cidex_catalogo c where c.clave=k);
end $$;

revoke all on function public.dalbu_cidex_catalogo(),public.dalbu_cidex_agregar_tratamiento(text) from public,anon,authenticated,service_role;
grant execute on function public.dalbu_cidex_catalogo(),public.dalbu_cidex_agregar_tratamiento(text) to authenticated;
commit;
