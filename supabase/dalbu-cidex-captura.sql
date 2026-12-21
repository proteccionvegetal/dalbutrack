begin;

create table dalbutrack_private.dalbu_cidex_capturas (
 id uuid primary key default gen_random_uuid(),
 ensayo_id uuid not null default '7a27b03a-ef3c-4dc9-a55e-fca8693d5541'
  references dalbutrack_private.dalbu_real_revistas(ensayo_id) on delete restrict
  check(ensayo_id='7a27b03a-ef3c-4dc9-a55e-fca8693d5541'::uuid),
 dia integer not null check(dia between 1 and 3660),
 hora text not null check(hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
 tratamiento text not null check(char_length(tratamiento) between 1 and 120
  and tratamiento=btrim(tratamiento) and tratamiento !~ '[[:cntrl:]]'),
 maceta integer not null check(maceta between 1 and 10000),
 vivos integer not null check(vivos between 0 and 5),
 en_planta integer not null check(en_planta between 0 and vivos),
 muertos integer not null check(muertos between 0 and 5),
 no_encontrados integer not null check(no_encontrados between 0 and 1),
 nota text not null default '' check(char_length(nota)<=2000),
 registrado_en timestamptz not null default clock_timestamp(),
 actualizado_en timestamptz not null default clock_timestamp(),
 usuario_creador uuid references auth.users(id) on delete set null,
 revision integer not null default 1 check(revision>0),
 archivado_en timestamptz,
 check(vivos+muertos+no_encontrados=5)
);
create unique index dalbu_cidex_una_lectura_activa
 on dalbutrack_private.dalbu_cidex_capturas(dia,hora,lower(tratamiento),maceta) where archivado_en is null;
create index dalbu_cidex_orden_activo on dalbutrack_private.dalbu_cidex_capturas(dia desc,hora desc,tratamiento,maceta,id)
 where archivado_en is null;
create table dalbutrack_private.dalbu_cidex_captura_audit (
 captura_id uuid not null references dalbutrack_private.dalbu_cidex_capturas(id) on delete restrict,
 revision integer not null check(revision>0),
 actor uuid references auth.users(id) on delete set null,
 accion text not null check(accion in ('cargar','editar','archivar')),
 ocurrido_en timestamptz not null default clock_timestamp(),
 primary key(captura_id,revision)
);
alter table dalbutrack_private.dalbu_cidex_capturas enable row level security;
alter table dalbutrack_private.dalbu_cidex_captura_audit enable row level security;
revoke all on dalbutrack_private.dalbu_cidex_capturas,dalbutrack_private.dalbu_cidex_captura_audit
 from public,anon,authenticated,service_role;

create function public.dalbu_cidex_lecturas()
returns table(id uuid,dia integer,hora text,tratamiento text,maceta integer,vivos integer,en_planta integer,
 muertos integer,no_encontrados integer,nota text,registrado_en timestamptz,revision integer)
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.dalbu_real_acceso() a
  where a.ensayo_id='7a27b03a-ef3c-4dc9-a55e-fca8693d5541'::uuid and a.ver)
 then raise exception using errcode='42501',message='Sin acceso a DalbuCidex'; end if;
 return query select c.id,c.dia,c.hora,c.tratamiento,c.maceta,c.vivos,c.en_planta,c.muertos,
  c.no_encontrados,c.nota,c.registrado_en,c.revision
 from dalbutrack_private.dalbu_cidex_capturas c where c.archivado_en is null
 order by c.dia desc,c.hora desc,c.tratamiento,c.maceta,c.id limit 1000;
end $$;

create function public.dalbu_cidex_guardar(p_id uuid,p_revision integer,p_dia integer,p_hora text,p_tratamiento text,
 p_maceta integer,p_vivos integer,p_en_planta integer,p_muertos integer,p_no_encontrados integer,p_nota text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_scope constant uuid:='7a27b03a-ef3c-4dc9-a55e-fca8693d5541';
 v_actor uuid:=dalbutrack_private.dalbu_real_actor();v_id uuid;v_rev integer;v_inicio date;
 v_trat text:=btrim(p_tratamiento);v_nota text:=btrim(coalesce(p_nota,''));
begin
 if v_actor is null then raise exception using errcode='42501',message='Sin acceso a DalbuCidex'; end if;
 -- Keep the same lock order as the start-date RPC: state, then member.
 select e.fecha into v_inicio from dalbutrack_private.dalbu_real_inicio_estado e where e.ensayo_id=v_scope for share;
 perform 1 from dalbutrack_private.dalbu_real_miembros m
  where m.ensayo_id=v_scope and m.usuario_id=v_actor for share;
 if not exists(select 1 from public.dalbu_real_acceso() a where a.ensayo_id=v_scope
  and case when p_id is null then a.cargar else a.editar end)
 then raise exception using errcode='42501',message='Sin permiso para guardar esta lectura'; end if;
 if v_inicio is null
 then raise exception using errcode='22023',message='Falta una fecha de inicio confirmada'; end if;
 if coalesce(p_dia,0) not between 1 and 3660 or coalesce(p_hora,'') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  or coalesce(char_length(v_trat),0) not between 1 and 120 or v_trat ~ '[[:cntrl:]]'
  or coalesce(p_maceta,0) not between 1 and 10000
  or coalesce(p_vivos,-1) not between 0 and 5 or coalesce(p_en_planta,-1) not between 0 and p_vivos
  or coalesce(p_muertos,-1) not between 0 and 5 or coalesce(p_no_encontrados,-1) not between 0 and 1
  or p_vivos+p_muertos+p_no_encontrados<>5 or char_length(coalesce(p_nota,''))>2000
  or (p_id is null and coalesce(p_revision,0)<>0) or (p_id is not null and coalesce(p_revision,0)<1)
 then raise exception using errcode='22023',message='Datos de lectura no válidos'; end if;
 if p_id is null then
  begin
   insert into dalbutrack_private.dalbu_cidex_capturas(dia,hora,tratamiento,maceta,vivos,en_planta,muertos,
    no_encontrados,nota,usuario_creador)
   values(p_dia,p_hora,v_trat,p_maceta,p_vivos,p_en_planta,p_muertos,p_no_encontrados,v_nota,v_actor)
   returning id,revision into v_id,v_rev;
  exception when unique_violation then
   raise exception using errcode='23505',message='Ya existe una lectura activa para esa ronda, tratamiento y maceta';
  end;
 else
  begin
   update dalbutrack_private.dalbu_cidex_capturas c
   set dia=p_dia,hora=p_hora,tratamiento=v_trat,maceta=p_maceta,vivos=p_vivos,en_planta=p_en_planta,
    muertos=p_muertos,no_encontrados=p_no_encontrados,nota=v_nota,actualizado_en=clock_timestamp(),revision=c.revision+1
   where c.id=p_id and c.ensayo_id=v_scope and c.revision=p_revision and c.archivado_en is null
   returning c.id,c.revision into v_id,v_rev;
   if not found then raise exception using errcode='40001',message='La lectura cambió o ya no está disponible'; end if;
  exception when unique_violation then
   raise exception using errcode='23505',message='Ya existe una lectura activa para esa ronda, tratamiento y maceta';
  end;
 end if;
 insert into dalbutrack_private.dalbu_cidex_captura_audit(captura_id,revision,actor,accion)
 values(v_id,v_rev,v_actor,case when p_id is null then 'cargar' else 'editar' end);
 return jsonb_build_object('id',v_id,'revision',v_rev);
end $$;

create function public.dalbu_cidex_archivar(p_id uuid,p_revision integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_scope constant uuid:='7a27b03a-ef3c-4dc9-a55e-fca8693d5541';
 v_actor uuid:=dalbutrack_private.dalbu_real_actor();v_rev integer;
begin
 if v_actor is null then raise exception using errcode='42501',message='Sin acceso a DalbuCidex'; end if;
 perform 1 from dalbutrack_private.dalbu_real_miembros m
  where m.ensayo_id=v_scope and m.usuario_id=v_actor for share;
 if not exists(select 1 from public.dalbu_real_acceso() a where a.ensayo_id=v_scope and a.borrar)
 then raise exception using errcode='42501',message='Sin permiso para archivar esta lectura'; end if;
 if p_id is null or coalesce(p_revision,0)<1 then
  raise exception using errcode='22023',message='Datos de lectura no válidos';
 end if;
 update dalbutrack_private.dalbu_cidex_capturas c
 set archivado_en=clock_timestamp(),actualizado_en=clock_timestamp(),revision=c.revision+1
 where c.id=p_id and c.ensayo_id=v_scope and c.revision=p_revision and c.archivado_en is null
 returning c.revision into v_rev;
 if not found then raise exception using errcode='40001',message='La lectura cambió o ya no está disponible'; end if;
 insert into dalbutrack_private.dalbu_cidex_captura_audit(captura_id,revision,actor,accion)
 values(p_id,v_rev,v_actor,'archivar');
 return true;
end $$;

revoke all on function public.dalbu_cidex_lecturas(),
 public.dalbu_cidex_guardar(uuid,integer,integer,text,text,integer,integer,integer,integer,integer,text),
 public.dalbu_cidex_archivar(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.dalbu_cidex_lecturas(),
 public.dalbu_cidex_guardar(uuid,integer,integer,text,text,integer,integer,integer,integer,integer,text),
 public.dalbu_cidex_archivar(uuid,integer) to authenticated;
commit;
