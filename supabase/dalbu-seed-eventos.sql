-- Registro de resultados históricos derivados. No almacena lecturas ni datos de ensayo reales.
-- Independiente de dalbu_seed_historico (Otero).
begin;
create or replace function dalbutrack_private.seed_eventos_validos(p jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare g jsonb; k text; vistos text[]:='{}'; etapas text[]:=array['VE','V1','V2','V3'];
begin
 if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p)<>180 then return false; end if;
 for g in select value from jsonb_array_elements(p) loop
  if jsonb_typeof(g) is distinct from 'object' or not(g ?& array['estadio','grupo','id','hora','evento']) or (select count(*) from jsonb_object_keys(g))<>5
 or not coalesce(g->>'estadio'=any(etapas),false) or not coalesce(g->>'grupo' in ('testigo','baja','alta'),false)
 or jsonb_typeof(g->'id') is distinct from 'number' or not (g->>'id' ~ '^([1-9]|1[0-5])$')
 or jsonb_typeof(g->'hora') is distinct from 'number' or (g->>'hora')::numeric<0 or (g->>'hora')::numeric>168
 or jsonb_typeof(g->'evento') is distinct from 'number' or not (g->>'evento' in ('0','1'))
 or ((g->>'evento')='0' and (g->>'hora')::numeric<>168) then return false; end if;
 k:=(g->>'estadio')||'/'||(g->>'grupo')||'/'||(g->>'id'); if k=any(vistos) then return false; end if; vistos:=array_append(vistos,k);
 end loop;
 return true;
exception when others then return false;
end;$$;
create or replace function dalbutrack_private.seed_matrices_eventos_validas(p jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare m jsonb; rr jsonb; v jsonb; k text; vistos text[]:='{}'; n int; h numeric; previo numeric; fila int;
begin
 if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p)<>12 then return false;end if;
 for m in select value from jsonb_array_elements(p) loop
 if not(m ?& array['estadio','grupo','fuente','sha256','hoja','fila_cabecera','col_primera','fecha_literal','n_total','n_analizado','rondas'])
 or not coalesce(m->>'estadio' in ('VE','V1','V2','V3'),false) or not coalesce(m->>'grupo' in ('testigo','baja','alta'),false)
 or not coalesce(m->>'sha256' ~ '^[a-f0-9]{64}$',false) or jsonb_typeof(m->'n_total') is distinct from 'number'
 or jsonb_typeof(m->'n_analizado') is distinct from 'number' or (m->>'n_analizado')::int<>15
 or jsonb_typeof(m->'rondas') is distinct from 'array' or jsonb_array_length(m->'rondas') not between 2 and 100 then return false; end if;
 n:=(m->>'n_total')::int; if n<15 or n>100 then return false;end if;
 k:=(m->>'estadio')||'/'||(m->>'grupo');if k=any(vistos) then return false;end if;vistos:=array_append(vistos,k);
 previo:=-1;fila:=(m->>'fila_cabecera')::int;
 for rr in select value from jsonb_array_elements(m->'rondas') loop
 if not(rr ?& array['fila','hora','rotulo','valores']) or jsonb_typeof(rr->'hora') is distinct from 'number'
 or jsonb_typeof(rr->'rotulo') is distinct from 'string' or jsonb_typeof(rr->'fila') is distinct from 'number'
 or jsonb_typeof(rr->'valores') is distinct from 'array' or jsonb_array_length(rr->'valores')<>n then return false;end if;
 h:=(rr->>'hora')::numeric;fila:=fila+1;
 if (rr->>'fila')::int<>fila or h<0 or h<=previo or h>168 then return false;end if;previo:=h;
 for v in select value from jsonb_array_elements(rr->'valores') loop
 if v not in ('null'::jsonb,'0'::jsonb,'1'::jsonb) then return false;end if;
 end loop;
 end loop;
 if previo<>168 then return false;end if;
 end loop;return true;
exception when others then return false;
end;$$;
create table if not exists dalbutrack_private.dalbu_seed_resultados_eventos(
 clave text primary key check(clave ~ '^[a-z0-9-]{1,100}$'),
 producto text not null check(producto in ('clothianidin','thiodicarb','tiametoxam','imidacloprid')),
 nombre text not null check(length(nombre) between 1 and 300),
 titulo text not null check(length(titulo) between 1 and 500),
 fuente text not null check(length(fuente) between 1 and 500),
 sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
 alcance text not null check(length(alcance) between 1 and 4000),
 eventos jsonb not null check(dalbutrack_private.seed_eventos_validos(eventos)),
 matrices jsonb not null check(dalbutrack_private.seed_matrices_eventos_validas(matrices))
);
alter table dalbutrack_private.dalbu_seed_resultados_eventos enable row level security;
revoke all on table dalbutrack_private.dalbu_seed_resultados_eventos from public,anon,authenticated,service_role;
revoke all on function dalbutrack_private.seed_matrices_eventos_validas(jsonb),dalbutrack_private.seed_eventos_validos(jsonb) from public,anon,authenticated,service_role;
create or replace function dalbutrack_private.seed_eventos_inmutables() returns trigger language plpgsql set search_path='' as $$begin raise exception using errcode='42501',message='Registro histórico inmutable';end;$$;
drop trigger if exists seed_eventos_inmutables on dalbutrack_private.dalbu_seed_resultados_eventos;
create trigger seed_eventos_inmutables before update or delete on dalbutrack_private.dalbu_seed_resultados_eventos for each row execute function dalbutrack_private.seed_eventos_inmutables();
revoke all on function dalbutrack_private.seed_eventos_inmutables() from public,anon,authenticated,service_role;
create or replace function public.dalbu_seed_eventos_listar()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if dalbutrack_private.dalbu_real_actor() is null or public.dalbuseed_es_admin() is distinct from true then raise exception using errcode='42501',message='Solo administradores activos';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('clave',r.clave,'producto',r.producto,'nombre',r.nombre,'cantidad',jsonb_array_length(r.eventos)) order by r.nombre) from dalbutrack_private.dalbu_seed_resultados_eventos r),'[]'::jsonb);
end;$$;
create or replace function public.dalbu_seed_eventos_leer(p_clave text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if dalbutrack_private.dalbu_real_actor() is null or public.dalbuseed_es_admin() is distinct from true then raise exception using errcode='42501',message='Solo administradores activos';end if;
 return (select to_jsonb(r) from dalbutrack_private.dalbu_seed_resultados_eventos r where r.clave=p_clave);
end;$$;
revoke all on function public.dalbu_seed_eventos_listar(),public.dalbu_seed_eventos_leer(text) from public,anon,authenticated,service_role;
grant execute on function public.dalbu_seed_eventos_listar(),public.dalbu_seed_eventos_leer(text) to authenticated;
commit;
