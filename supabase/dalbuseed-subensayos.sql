begin;
alter table public.dalbuseed_ensayos
 add column padre_id uuid references public.dalbuseed_ensayos(id) on delete restrict,
 add column producto text check(producto in ('thiodicarb','clothianidin','tiametoxam','imidacloprid')),
 add column dividido boolean not null default false,
 add constraint dalbuseed_alcance_valido check (
   (padre_id is null and producto is null) or
   (padre_id is not null and producto is not null and not dividido and padre_id<>id)
 );
create unique index dalbuseed_subensayo_unico on public.dalbuseed_ensayos(padre_id,producto) where padre_id is not null;

-- El contenedor deja de exponer su snapshot tan pronto se divide; no concede ningún permiso sobre los hijos.
create policy dalbuseed_no_contenedor on public.dalbuseed_ensayos as restrictive for select to authenticated using(not dividido);
create policy dalbuseed_cambios_no_contenedor on public.dalbuseed_cambios as restrictive for select to authenticated using(
 exists(select 1 from public.dalbuseed_ensayos e where e.id=dalbuseed_cambios.ensayo_id and not e.dividido)
);

create function public.dalbuseed_crear_subensayos(p_ensayo uuid)
returns table(id uuid,nombre text,producto text)
language plpgsql security definer set search_path='' as $$
declare v_parent public.dalbuseed_ensayos%rowtype;
begin
 if not public.dalbuseed_es_admin() then raise exception using errcode='42501',message='Solo administradores'; end if;
 select e.* into v_parent from public.dalbuseed_ensayos e where e.id=p_ensayo for update;
 if not found or v_parent.padre_id is not null then raise exception using errcode='22023',message='El ensayo padre no es válido'; end if;
 if not v_parent.dividido then
  if v_parent.estado<>'{}'::jsonb or v_parent.revision<>0 then
   raise exception using errcode='22023',message='Este ensayo contiene un estado previo. No se dividieron ni se movieron sus datos.';
  end if;
  insert into public.dalbuseed_ensayos(nombre,padre_id,producto)
  select left(v_parent.nombre,104)||' · '||t.label,p_ensayo,t.code
  from (values ('thiodicarb','Thiodicarb'),('clothianidin','Clothianidin'),('tiametoxam','Tiametoxam'),('imidacloprid','Imidacloprid')) t(code,label);
  update public.dalbuseed_ensayos e set dividido=true where e.id=p_ensayo;
 end if;
 return query select e.id,e.nombre,e.producto from public.dalbuseed_ensayos e where e.padre_id=p_ensayo order by e.nombre;
end;
$$;

create function public.dalbuseed_guardar_alcance() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.dividido then raise exception using errcode='42501',message='Elegí un subensayo para cargar lecturas'; end if;
 if new.producto is not null and new.estado<>'{}'::jsonb then
  if jsonb_typeof(new.estado->'rows') is distinct from 'object' then raise exception using errcode='22023',message='Estado de subensayo no válido'; end if;
  if exists(select 1 from jsonb_each(new.estado->'rows') r where r.value->>'p' is distinct from new.producto)
  then raise exception using errcode='42501',message='La lectura no corresponde al curasemillas de este subensayo'; end if;
 end if;
 return new;
end;
$$;
create trigger dalbuseed_guardar_alcance
before insert or update of estado on public.dalbuseed_ensayos
for each row execute function public.dalbuseed_guardar_alcance();

create table public.dalbuseed_actividad_log(
 id bigint generated always as identity primary key,
 ensayo_id uuid not null references public.dalbuseed_ensayos(id) on delete cascade,
 actor uuid references auth.users(id) on delete set null,
 evento text not null check(evento in ('guardado','acceso_alta','acceso_cambio','acceso_baja')),
 revision integer,
 fecha timestamptz not null default clock_timestamp()
);
create index dalbuseed_actividad_por_ensayo on public.dalbuseed_actividad_log(ensayo_id,id desc);
alter table public.dalbuseed_actividad_log enable row level security;
revoke all on public.dalbuseed_actividad_log from public,anon,authenticated;
create function public.dalbuseed_registrar_guardado() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.revision is distinct from old.revision then
  insert into public.dalbuseed_actividad_log(ensayo_id,actor,evento,revision) values(new.id,auth.uid(),'guardado',new.revision);
 end if;return null;
end;
$$;
create trigger dalbuseed_registrar_guardado after update of revision on public.dalbuseed_ensayos
for each row execute function public.dalbuseed_registrar_guardado();
create function public.dalbuseed_registrar_membresia() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_id uuid;v_event text;
begin
 if tg_op='DELETE' then v_id:=old.ensayo_id;v_event:='acceso_baja';
 elsif tg_op='INSERT' then v_id:=new.ensayo_id;v_event:='acceso_alta';
 else
  if new is not distinct from old then return null; end if;
  v_id:=new.ensayo_id;v_event:='acceso_cambio';
 end if;
 if exists(select 1 from public.dalbuseed_ensayos where id=v_id) then
  insert into public.dalbuseed_actividad_log(ensayo_id,actor,evento) values(v_id,auth.uid(),v_event);
 end if;return null;
end;
$$;
create trigger dalbuseed_registrar_membresia after insert or update or delete on public.dalbuseed_integrantes
for each row execute function public.dalbuseed_registrar_membresia();
create function public.dalbuseed_actividad(p_ensayo uuid,p_limite integer default 30)
returns table(fecha timestamptz,evento text,actor text,revision integer)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.dalbuseed_es_admin() then raise exception using errcode='42501',message='Solo administradores'; end if;
 return query select l.fecha,l.evento,coalesce(u.email,'Cuenta no disponible')::text,l.revision
 from public.dalbuseed_actividad_log l left join auth.users u on u.id=l.actor
 where l.ensayo_id=p_ensayo order by l.id desc limit greatest(1,least(coalesce(p_limite,30),100));
end;
$$;
revoke all on function public.dalbuseed_guardar_alcance(),public.dalbuseed_registrar_guardado(),public.dalbuseed_registrar_membresia(),public.dalbuseed_crear_subensayos(uuid),public.dalbuseed_actividad(uuid,integer) from public,anon,authenticated;
grant execute on function public.dalbuseed_crear_subensayos(uuid),public.dalbuseed_actividad(uuid,integer) to authenticated;
commit;
