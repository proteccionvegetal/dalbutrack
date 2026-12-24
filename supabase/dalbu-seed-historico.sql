-- Registro histórico independiente. No contiene observaciones ni metadatos de un ensayo real.
begin;
create or replace function dalbutrack_private.dalbu_seed_historico_valido(p jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare g jsonb;r jsonb; k text; s text; vistos text[]:='{}'; n int; fases text[]:=array['VE','V1','V2','V3'];
begin
 if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p)<>12 then return false; end if;
 for g in select value from jsonb_array_elements(p) loop
  if jsonb_typeof(g) is distinct from 'object' or not(g ?& array['estadio','tratamiento_id','tratamiento','hoja','fila_cabecera','col_primera','fecha_cabecera','fecha_matriz','hora_inicio','rondas']) then return false; end if;
  if (select count(*) from jsonb_object_keys(g))<>10 or jsonb_typeof(g->'tratamiento_id') is distinct from 'number' or jsonb_typeof(g->'fila_cabecera') is distinct from 'number' or jsonb_typeof(g->'col_primera') is distinct from 'number' or jsonb_typeof(g->'tratamiento') is distinct from 'string' or jsonb_typeof(g->'hoja') is distinct from 'string' or not coalesce(g->>'estadio'=any(fases),false) or not coalesce(g->>'tratamiento_id' in ('1','2','3'),false)
   or jsonb_typeof(g->'rondas') is distinct from 'array' or jsonb_array_length(g->'rondas')<>24 then return false;end if;
  k:=(g->>'estadio')||'/'||(g->>'tratamiento_id'); if k=any(vistos) then return false;end if; vistos:=array_append(vistos,k);
  if coalesce(g->>'tratamiento','')='' or coalesce(g->>'hoja','')='' or (g->>'fila_cabecera')::int<1 or (g->>'col_primera')::int<1 then return false;end if;
  foreach s in array array['fecha_cabecera','fecha_matriz','hora_inicio'] loop
    if jsonb_typeof(g->s) not in ('string','null') then return false;end if;
  end loop;
  n:=0;
  for r in select value from jsonb_array_elements(g->'rondas') loop
    n:=n+1;
    if jsonb_typeof(r) is distinct from 'array' or jsonb_array_length(r)<>7 then return false;end if;
    if jsonb_typeof(r->0) is distinct from 'number' or jsonb_typeof(r->6) is distinct from 'string' or (r->>0)::int is distinct from (g->>'fila_cabecera')::int+n
      or jsonb_typeof(r->1) not in ('string','null') or jsonb_typeof(r->2) not in ('string','null')
      or jsonb_typeof(r->3) not in ('string','null') or jsonb_typeof(r->4) not in ('string','null')
      or jsonb_typeof(r->5) not in ('string','null') or not coalesce((r->>6) ~ '^[01]{15}$',false) then return false;end if;
  end loop;
 end loop;
 return true;
exception when others then return false;
end; $$;
create table if not exists dalbutrack_private.dalbu_seed_historico(
 repeticion integer primary key check(repeticion>0), nombre text not null check(length(nombre) between 1 and 300),
 titulo text not null check(length(titulo) between 1 and 500), fuente text not null check(length(fuente) between 1 and 500),
 sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
 matrices jsonb not null check(dalbutrack_private.dalbu_seed_historico_valido(matrices))
);
alter table dalbutrack_private.dalbu_seed_historico enable row level security;
revoke all on table dalbutrack_private.dalbu_seed_historico from public,anon,authenticated,service_role;
revoke all on function dalbutrack_private.dalbu_seed_historico_valido(jsonb) from public,anon,authenticated,service_role;
create or replace function dalbutrack_private.dalbu_seed_historico_inmutable() returns trigger language plpgsql set search_path='' as $$begin raise exception using errcode='42501',message='Registro histórico inmutable';end;$$;
drop trigger if exists historico_inmutable on dalbutrack_private.dalbu_seed_historico;
create trigger historico_inmutable before update or delete on dalbutrack_private.dalbu_seed_historico for each row execute function dalbutrack_private.dalbu_seed_historico_inmutable();
revoke all on function dalbutrack_private.dalbu_seed_historico_inmutable() from public,anon,authenticated,service_role;
create or replace function public.dalbu_seed_historico_listar() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if dalbutrack_private.dalbu_real_actor() is null or public.dalbuseed_es_admin() is distinct from true then raise exception using errcode='42501',message='Solo administradores activos';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('repeticion',h.repeticion,'nombre',h.nombre,'cantidad',4320) order by h.repeticion) from dalbutrack_private.dalbu_seed_historico h),'[]'::jsonb);
end;$$;
create or replace function public.dalbu_seed_historico_leer(p_repeticion integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if dalbutrack_private.dalbu_real_actor() is null or public.dalbuseed_es_admin() is distinct from true then raise exception using errcode='42501',message='Solo administradores activos';end if;
 return (select to_jsonb(h) from dalbutrack_private.dalbu_seed_historico h where h.repeticion=p_repeticion);
end;$$;
revoke all on function public.dalbu_seed_historico_listar(),public.dalbu_seed_historico_leer(integer) from public,anon,authenticated,service_role;
grant execute on function public.dalbu_seed_historico_listar(),public.dalbu_seed_historico_leer(integer) to authenticated;
commit;
