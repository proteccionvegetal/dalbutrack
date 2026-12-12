
begin;

create table if not exists public.trial_access (
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null check (scope in ('curasemillas/thiodicarb','curasemillas/clothianidin','curasemillas/tiametoxam','curasemillas/imidacloprid','insecticidas','infectivas')),
  primary key (user_id, scope)
);
alter table public.trial_access enable row level security;
revoke all on public.trial_access from anon, authenticated;
grant select on public.trial_access to authenticated;
drop policy if exists read_own_scopes on public.trial_access;
create policy read_own_scopes on public.trial_access for select to authenticated using ( user_id = (select auth.uid()) );

create table if not exists public.monitoreos (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  scope text not null,
  lot text not null check (lot in ('Lote Norte','Lote Sur')),
  day date not null,
  count integer not null check (count >= 0),
  created_at timestamptz not null default now()
);
create table if not exists public.puntos (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  scope text not null,
  lot text not null check (lot in ('Lote Norte','Lote Sur')),
  "when" date not null,
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  note text not null default '' check (char_length(note) <= 1200),
  accuracy double precision check (accuracy is null or accuracy >= 0),
  photo text check (photo is null or (char_length(photo) <= 125000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')),
  created_at timestamptz not null default now()
);
create index if not exists monitoreos_scope_recent on public.monitoreos (scope, id desc);
create index if not exists puntos_scope_recent on public.puntos (scope, id desc);

do $$
declare item text;
begin
  foreach item in array array['monitoreos','puntos']
  loop
    execute format('alter table public.%I enable row level security',item);
    execute format('revoke all on public.%I from anon, authenticated',item);
    execute format('grant select, insert on public.%I to authenticated',item);
    execute format('drop policy if exists trial_read on public.%I',item);
    execute format('drop policy if exists trial_insert on public.%I',item);
    execute format('create policy trial_read on public.%1$I for select to authenticated using (exists (select 1 from public.trial_access a where a.user_id = (select auth.uid()) and a.scope = %1$I.scope))',item);
    execute format('create policy trial_insert on public.%1$I for insert to authenticated with check (user_id = (select auth.uid()) and exists (select 1 from public.trial_access a where a.user_id = (select auth.uid()) and a.scope = %1$I.scope))',item);
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=item) then
      execute format('alter publication supabase_realtime add table public.%I',item);
    end if;
  end loop;
end $$;
commit;

-- Luego de crear la cuenta de prueba desde Authentication > Users:
-- insert into public.trial_access (user_id, scope)
-- values ('UUID-DE-AUTH-USERS', 'infectivas') on conflict do nothing;
-- Agregar una fila por cada ensayo o tratamiento autorizado.
