-- Archivo privado de repeticiones de la tesis Mambrin. Solo el esquema,
-- el nuevo permiso y las RPC de lectura se publican: NO contiene datos.
begin;

-- El permiso es independiente del ensayo original de DalbuCidex.
-- Los administradores activos lo ven por el mecanismo habitual.
-- No se crean membresías para ninguna otra cuenta.
insert into dalbutrack_private.permiso_catalogo_pausado(id,nombre)
values ('d3fbf7b4-53ea-42dc-a917-01de8fdd235e','DalbuCidex · Tesis Mambrin');
insert into dalbutrack_private.dalbu_real_revistas(ensayo_id,nombre)
values ('d3fbf7b4-53ea-42dc-a917-01de8fdd235e','DalbuCidex · Tesis Mambrin');
insert into dalbutrack_private.dalbu_real_inicio_estado(ensayo_id,fecha,revision)
values ('d3fbf7b4-53ea-42dc-a917-01de8fdd235e',null,0);

-- Se valida la estructura, sin cambiar las observaciones históricas.
-- Una corrección confirmada se conserva por separado como denominador
-- analítico explícito, acompañado del motivo; jamás modifica el dato bruto.
create function dalbutrack_private.dalbu_mambrin_payload_valido(p_registros jsonb)
returns boolean
language plpgsql immutable set search_path='' as $$
declare
 r jsonb;
 k text;
 n numeric;
 v_unicas integer;
begin
 if p_registros is null or jsonb_typeof(p_registros)<>'array' then return false; end if;
 if jsonb_array_length(p_registros)<>320 then return false; end if;
 for r in select value from jsonb_array_elements(p_registros) loop
  if jsonb_typeof(r)<>'object' then return false; end if;
  if not (r ?& array['tratamiento_id','tratamiento','unidad','tiempo_min','tiempo',
    'vivos','muertos','total_archivo','control_pct_archivo','fila_origen','reloj_archivo','alerta',
    'total_analitico','motivo_ajuste'])
    or (select count(*) from jsonb_object_keys(r))<>14
  then return false; end if;

  foreach k in array array['tratamiento_id','unidad','tiempo_min','vivos','muertos','total_archivo','fila_origen'] loop
   if jsonb_typeof(r->k)<>'number' then return false; end if;
   n:=(r->>k)::numeric;
   if trunc(n)<>n or n<0 or n>1000000 then return false; end if;
  end loop;
  if (r->>'tratamiento_id')::numeric not between 1 and 8
    or (r->>'unidad')::numeric not between 1 and 5
    or (r->>'tiempo_min')::numeric not in (30,60,120,180,1440,2880,4320,10080)
    or (r->>'fila_origen')::numeric<1
  then return false; end if;
  if jsonb_typeof(r->'control_pct_archivo')<>'number'
    or (r->>'control_pct_archivo')::numeric not between 0 and 100
  then return false; end if;
  foreach k in array array['tratamiento','tiempo'] loop
   if jsonb_typeof(r->k)<>'string' or char_length(btrim(r->>k)) not between 1 and 160
     or (r->>k) ~ '[[:cntrl:]]' then return false; end if;
  end loop;
  foreach k in array array['reloj_archivo','alerta','motivo_ajuste'] loop
   if jsonb_typeof(r->k) not in ('string','null')
     or (jsonb_typeof(r->k)='string' and
       (char_length(btrim(r->>k)) not between 1 and 400 or (r->>k) ~ '[[:cntrl:]]'))
   then return false; end if;
  end loop;

  -- Si hay una corrección confirmada, el total analítico es un entero
  -- positivo e igual al conteo vivo + muerto; su motivo es obligatorio.
  -- En caso contrario ambos metadatos deben ser nulos.
  if jsonb_typeof(r->'total_analitico')='null' then
   if jsonb_typeof(r->'motivo_ajuste')<>'null' then return false; end if;
  elsif jsonb_typeof(r->'total_analitico')='number' then
   n:=(r->>'total_analitico')::numeric;
   if n<=0 or n>2000000 or trunc(n)<>n
      or n<>(r->>'vivos')::numeric+(r->>'muertos')::numeric
      or jsonb_typeof(r->'motivo_ajuste')<>'string'
   then return false; end if;
  else return false;
  end if;
 end loop;

 -- 320 combinaciones únicas de 8 tratamientos × 5 unidades × 8 tiempos.
 select count(*) into v_unicas from (
  select distinct (x->>'tratamiento_id')::integer,
   (x->>'unidad')::integer,(x->>'tiempo_min')::integer
  from jsonb_array_elements(p_registros) as x
 ) combinaciones;
 if v_unicas<>320 then return false; end if;
 if (select count(distinct (x->>'fila_origen')::integer)
     from jsonb_array_elements(p_registros) as x)<>40 then return false; end if;
 -- Todas las lecturas de la unidad proceden de una misma fila; todas
 -- las unidades de un tratamiento comparten literalmente la etiqueta.
 if exists (
  select 1 from jsonb_array_elements(p_registros) as x
  group by (x->>'tratamiento_id')::integer,(x->>'unidad')::integer
  having count(distinct (x->>'fila_origen')::integer)<>1
 ) or exists (
  select 1 from jsonb_array_elements(p_registros) as x
  group by (x->>'tratamiento_id')::integer
  having count(distinct x->>'tratamiento')<>1
 ) or exists (
  select 1 from jsonb_array_elements(p_registros) as x
  group by (x->>'tiempo_min')::integer
  having count(distinct x->>'tiempo')<>1
 ) then return false; end if;
 return true;
end $$;

create table dalbutrack_private.dalbu_mambrin_repeticiones (
 repeticion integer primary key check (repeticion>0),
 nombre text not null check (char_length(btrim(nombre)) between 1 and 160
   and nombre !~ '[[:cntrl:]]'),
 fuente text not null check (char_length(btrim(fuente)) between 1 and 240
   and fuente !~ '[[:cntrl:]]'),
 sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
 registros jsonb not null check (dalbutrack_private.dalbu_mambrin_payload_valido(registros)),
 creado_en timestamptz not null default clock_timestamp()
);
alter table dalbutrack_private.dalbu_mambrin_repeticiones enable row level security;
revoke all on dalbutrack_private.dalbu_mambrin_repeticiones from public,anon,authenticated,service_role;

-- No se puede editar ni borrar por las RPC ni por acceso directo.
create function dalbutrack_private.dalbu_mambrin_inmutable()
returns trigger language plpgsql set search_path='' as $$
begin
 raise exception using errcode='55000',message='Las repeticiones originales son inmutables';
end $$;
create trigger dalbu_mambrin_inmutable_filas before update or delete
 on dalbutrack_private.dalbu_mambrin_repeticiones
 for each row execute function dalbutrack_private.dalbu_mambrin_inmutable();
create trigger dalbu_mambrin_inmutable_tabla before truncate
 on dalbutrack_private.dalbu_mambrin_repeticiones
 for each statement execute function dalbutrack_private.dalbu_mambrin_inmutable();

-- Carga por el propietario de la base, desde un SQL PRIVADO y transaccional.
-- No es una RPC pública. Reintentar la misma carga es seguro; una diferencia
-- de origen, hash, nombre o cualquier valor de lectura falla sin sobrescribir.
create function dalbutrack_private.dalbu_mambrin_importar(
 p_repeticion integer,p_nombre text,p_fuente text,p_sha256 text,p_registros jsonb)
returns boolean language plpgsql set search_path='' as $$
begin
 if p_repeticion is null or p_repeticion<=0 or not dalbutrack_private.dalbu_mambrin_payload_valido(p_registros)
 then raise exception using errcode='22023',message='Estructura inválida de la repetición'; end if;
 insert into dalbutrack_private.dalbu_mambrin_repeticiones(repeticion,nombre,fuente,sha256,registros)
 values (p_repeticion,p_nombre,p_fuente,p_sha256,p_registros)
 on conflict(repeticion) do nothing;
 if found then return true; end if;
 if not exists(select 1 from dalbutrack_private.dalbu_mambrin_repeticiones r
  where r.repeticion=p_repeticion and r.nombre=p_nombre and r.fuente=p_fuente
    and r.sha256=p_sha256 and r.registros=p_registros)
 then raise exception using errcode='23505',message='La repetición ya existe con un origen o contenido distinto'; end if;
 return false;
end $$;

create function dalbutrack_private.dalbu_mambrin_comprobar_acceso()
returns void language plpgsql stable set search_path='' as $$
begin
 if dalbutrack_private.dalbu_real_actor() is null
   or not exists(select 1 from public.dalbu_real_acceso() a
     where a.ensayo_id='d3fbf7b4-53ea-42dc-a917-01de8fdd235e'::uuid and a.ver)
 then raise exception using errcode='42501',message='Sin acceso a la tesis'; end if;
end $$;

create function public.dalbu_mambrin_listar()
returns table(repeticion integer,nombre text,fuente text,sha256 text,cantidad integer)
language plpgsql stable security definer set search_path='' as $$
begin
 perform dalbutrack_private.dalbu_mambrin_comprobar_acceso();
 return query select r.repeticion,r.nombre,r.fuente,r.sha256,jsonb_array_length(r.registros)
 from dalbutrack_private.dalbu_mambrin_repeticiones r order by r.repeticion;
end $$;

create function public.dalbu_mambrin_leer(p_repeticion integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_resultado jsonb;
begin
 perform dalbutrack_private.dalbu_mambrin_comprobar_acceso();
 select jsonb_build_object('repeticion',r.repeticion,'nombre',r.nombre,
   'fuente',r.fuente,'sha256',r.sha256,'registros',r.registros)
 into v_resultado from dalbutrack_private.dalbu_mambrin_repeticiones r
 where r.repeticion=p_repeticion;
 return v_resultado;
end $$;

-- Privilegios explícitos: incluso service_role no recibe permisos de tabla
-- ni ejecución de las funciones privadas. Solo las dos RPC de consulta son
-- accesibles desde el cliente autenticado; ambas comprueban el nuevo permiso.
revoke all on function dalbutrack_private.dalbu_mambrin_payload_valido(jsonb),
 dalbutrack_private.dalbu_mambrin_inmutable(),
 dalbutrack_private.dalbu_mambrin_importar(integer,text,text,text,jsonb),
 dalbutrack_private.dalbu_mambrin_comprobar_acceso(),
 public.dalbu_mambrin_listar(),public.dalbu_mambrin_leer(integer)
 from public,anon,authenticated,service_role;
grant execute on function public.dalbu_mambrin_listar(),public.dalbu_mambrin_leer(integer)
 to authenticated;
commit;
