begin;
create table public.dalbuseed_ensayos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 120),
  revision integer not null default 0 check (revision >= 0),
  estado jsonb not null default '{}'::jsonb check (jsonb_typeof(estado) = 'object' and octet_length(estado::text) <= 4194304),
  actualizado timestamptz not null default now()
);
create table public.dalbuseed_integrantes (
  ensayo_id uuid not null references public.dalbuseed_ensayos(id) on delete cascade,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  rol text not null check (rol in ('lectura','edicion')),
  primary key(ensayo_id, usuario_id)
);
create index dalbuseed_integrantes_usuario_idx on public.dalbuseed_integrantes(usuario_id);
-- Realtime only transmits a small revision notification, never the readings themselves.
create table public.dalbuseed_cambios (
  ensayo_id uuid primary key references public.dalbuseed_ensayos(id) on delete cascade,
  revision integer not null check (revision >= 0)
);
alter table public.dalbuseed_ensayos enable row level security;
alter table public.dalbuseed_integrantes enable row level security;
alter table public.dalbuseed_cambios enable row level security;
revoke all on public.dalbuseed_ensayos, public.dalbuseed_integrantes, public.dalbuseed_cambios from public, anon, authenticated;
grant select on public.dalbuseed_ensayos, public.dalbuseed_integrantes, public.dalbuseed_cambios to authenticated;
create policy dalbuseed_integrantes_propio on public.dalbuseed_integrantes for select to authenticated using (
  usuario_id = (select auth.uid()) and not coalesce((select auth.jwt())->>'is_anonymous','false') = 'true'
);
create policy dalbuseed_ensayos_equipo on public.dalbuseed_ensayos for select to authenticated using (
  exists (select 1 from public.dalbuseed_integrantes m where m.ensayo_id = id and m.usuario_id = (select auth.uid()))
);
create policy dalbuseed_cambios_equipo on public.dalbuseed_cambios for select to authenticated using (
  exists (select 1 from public.dalbuseed_integrantes m where m.ensayo_id = dalbuseed_cambios.ensayo_id and m.usuario_id = (select auth.uid()))
);
create function public.dalbuseed_guardar(p_ensayo uuid, p_revision integer, p_estado jsonb)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare v_revision integer;
begin
  if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false') = 'true'
    or not exists (select 1 from public.dalbuseed_integrantes m where m.ensayo_id = p_ensayo and m.usuario_id = auth.uid() and m.rol = 'edicion') then
    raise exception using errcode='42501', message='Sin permiso de edición';
  end if;
  if p_revision is null or p_revision < 0 or p_estado is null or jsonb_typeof(p_estado) <> 'object'
    or octet_length(p_estado::text) > 4194304 or p_estado->'protocol2' is distinct from 'true'::jsonb
    or jsonb_typeof(p_estado->'rows') is distinct from 'object' or jsonb_typeof(p_estado->'dates') is distinct from 'object'
    or jsonb_typeof(p_estado->'plan') is distinct from 'object' then
    raise exception using errcode='22023', message='Estado de ensayo inválido';
  end if;
  update public.dalbuseed_ensayos as e set estado=p_estado, revision=e.revision+1, actualizado=now()
    where e.id=p_ensayo and e.revision=p_revision
    returning e.revision into v_revision;
  if not found then
    raise exception using errcode='40001', message='El ensayo cambió. Actualizá antes de guardar.';
  end if;
  insert into public.dalbuseed_cambios(ensayo_id,revision) values(p_ensayo,v_revision)
    on conflict(ensayo_id) do update set revision=excluded.revision;
  return v_revision;
end;
$$;
revoke all on function public.dalbuseed_guardar(uuid,integer,jsonb) from public, anon, authenticated;
grant execute on function public.dalbuseed_guardar(uuid,integer,jsonb) to authenticated;
do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime' and not puballtables) then
    alter publication supabase_realtime add table public.dalbuseed_cambios;
  elsif not exists(select 1 from pg_publication where pubname='supabase_realtime') then
    raise exception 'No se encontró la publicación Realtime del proyecto';
  else
    raise exception 'La publicación incluye todas las tablas; revisar antes de activar TagoSeed';
  end if;
end;
$$;
commit;
