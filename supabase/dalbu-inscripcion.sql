-- Additive. It neither enables public self-registration nor assigns trial permissions.
begin;
create table dalbutrack_private.cidex_inscripciones(
 perfil_id uuid primary key references dalbutrack_private.cidex_directorio(id),
 codigo_hash bytea not null unique check(octet_length(codigo_hash)=32),
 creado_por uuid not null references auth.users(id) on delete cascade,
 correo text not null,
 usuario text not null,
 emitido timestamptz not null default now(),
 vence timestamptz not null,
 consumido timestamptz,
 intento uuid,
 ocupado_hasta timestamptz
);
alter table dalbutrack_private.cidex_inscripciones enable row level security;
revoke all on dalbutrack_private.cidex_inscripciones from public,anon,authenticated,service_role;
-- The verified mapping and private photo table are provided by the earlier migrations.

create function public.dalbu_emitir_inscripcion(p_id uuid,p_correo text,p_usuario text)
returns text language plpgsql security definer set search_path='' as $$
declare perfil dalbutrack_private.cidex_directorio%rowtype; codigo text; prev dalbutrack_private.cidex_inscripciones%rowtype;
begin
 if public.dalbuseed_es_admin() is distinct from true or not exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())) then raise exception using errcode='42501',message='Solo administradores'; end if;
 select * into perfil from dalbutrack_private.cidex_directorio where id=p_id for update;
 if not found or perfil.correo is null or perfil.usuario is null or length(perfil.usuario)<3 then
  raise exception using errcode='22023',message='Completá usuario y correo.';
 end if;
 if perfil.correo is distinct from lower(btrim(p_correo)) or perfil.usuario is distinct from lower(btrim(p_usuario)) then
  raise exception using errcode='40001',message='La ficha cambió. Volvé a abrirla antes de preparar la invitación.';
 end if;
 if exists(select 1 from dalbutrack_private.perfil_cuenta_verificada c where c.perfil_id=p_id)
  or exists(select 1 from auth.users u where lower(u.email)=perfil.correo)
  or exists(select 1 from dalbutrack_private.dalbu_login_aliases a where lower(a.username)=perfil.usuario) then
  raise exception using errcode='23505',message='Ya existe una cuenta con estos datos.';
 end if;
 select * into prev from dalbutrack_private.cidex_inscripciones where perfil_id=p_id for update;
 if found and (prev.ocupado_hasta>now() or prev.emitido>now()-interval '10 seconds') then
  raise exception using errcode='55000',message='Esperá antes de emitir otro enlace.';
 end if;
 codigo:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into dalbutrack_private.cidex_inscripciones(perfil_id,codigo_hash,creado_por,correo,usuario,vence)
  values(p_id,sha256(convert_to(codigo,'UTF8')),auth.uid(),perfil.correo,perfil.usuario,now()+interval '1 hour')
 on conflict(perfil_id) do update set codigo_hash=excluded.codigo_hash,creado_por=excluded.creado_por,correo=excluded.correo,usuario=excluded.usuario,
 emitido=now(),vence=excluded.vence,consumido=null,intento=null,ocupado_hasta=null;
 return codigo;
end $$;

create function public.dalbu_reclamar_inscripcion(p_codigo text)
returns table(perfil_id uuid,intento uuid,correo text,usuario text)
language plpgsql security definer set search_path='' as $$
begin
 if p_codigo is null or p_codigo !~ '^[0-9a-f]{64}$' then return; end if;
 return query
 update dalbutrack_private.cidex_inscripciones i
 set intento=gen_random_uuid(),ocupado_hasta=now()+interval '90 seconds'
 from dalbutrack_private.cidex_directorio p
 where i.codigo_hash=sha256(convert_to(p_codigo,'UTF8')) and i.consumido is null and i.vence>now()
 and (i.ocupado_hasta is null or i.ocupado_hasta<=now())
 and p.id=i.perfil_id and p.correo=i.correo and p.usuario=i.usuario
 and exists (select 1 from public.dalbuseed_admins a join auth.users u on u.id=a.usuario_id where u.id=i.creado_por and (u.banned_until is null or u.banned_until<=now()))
 returning i.perfil_id,i.intento,i.correo,i.usuario;
end $$;

create function public.dalbu_liberar_inscripcion(p_perfil uuid,p_intento uuid)
returns void language sql security definer set search_path='' as $$
 update dalbutrack_private.cidex_inscripciones
 set intento=null,ocupado_hasta=null
 where perfil_id=p_perfil and intento=p_intento and consumido is null;
$$;

create function public.dalbu_finalizar_inscripcion(p_perfil uuid,p_intento uuid,p_uid uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare r dalbutrack_private.cidex_inscripciones%rowtype; perfil dalbutrack_private.cidex_directorio%rowtype;
begin
 -- Acquire locks in the same order as issuance.
 select * into perfil from dalbutrack_private.cidex_directorio where id=p_perfil for update;
 select * into r from dalbutrack_private.cidex_inscripciones where perfil_id=p_perfil and intento=p_intento and consumido is null for update;
 if not found or r.ocupado_hasta<=now() or r.correo is distinct from perfil.correo or r.usuario is distinct from perfil.usuario then return false; end if;
 if not exists(select 1 from public.dalbuseed_admins a join auth.users u on u.id=a.usuario_id where u.id=r.creado_por and (u.banned_until is null or u.banned_until<=now())) then return false;end if;
 -- Lock the precise Auth account while checking its verified address and trusted creation tag.
 perform 1 from auth.users u where u.id=p_uid and lower(btrim(u.email))=r.correo
  and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
  and (u.banned_until is null or u.banned_until<=now())
  and u.raw_app_meta_data->>'dalbu_enrollment'=p_perfil::text for share;
 if not found or exists(select 1 from public.dalbuseed_admins a where a.usuario_id=p_uid) then return false;end if;
 -- No upsert: never replace an existing profile/account binding. Draft permissions
 -- are deliberately untouched; Lemar must explicitly apply them per trial.
 insert into dalbutrack_private.perfil_cuenta_verificada(perfil_id,usuario_id) values(p_perfil,p_uid);
 insert into dalbutrack_private.dalbu_login_aliases(user_id,username) values(p_uid,r.usuario);
 update dalbutrack_private.cidex_inscripciones set consumido=now(),ocupado_hasta=null,intento=null where perfil_id=p_perfil;
 return true;
end $$;

-- Directory data is authoritative; editing contact/alias revokes an unused link.
-- Account email changes require a separate verified process (no silent Auth swap).
create function dalbutrack_private.cidex_resguardar_contacto()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_uid uuid;
begin
 if new.correo is not distinct from old.correo and new.usuario is not distinct from old.usuario then return new; end if;
 select v.usuario_id into v_uid from dalbutrack_private.perfil_cuenta_verificada v
 where v.perfil_id=old.id and exists(select 1 from dalbutrack_private.cidex_inscripciones i where i.perfil_id=old.id and i.consumido is not null);
 if v_uid is not null then
  if new.correo is distinct from old.correo then
   raise exception using errcode='22023',message='El correo activo requiere un cambio verificado.';
  end if;
  if new.usuario is null or length(new.usuario)<3 then raise exception using errcode='22023',message='Falta un usuario válido.';end if;
  update dalbutrack_private.dalbu_login_aliases set username=new.usuario where user_id=v_uid;
  if not found then raise exception using errcode='P0002',message='No se encontró el usuario vinculado.';end if;
 end if;
 if exists(select 1 from dalbutrack_private.cidex_inscripciones where perfil_id=old.id and consumido is null and ocupado_hasta>now()) then
  raise exception using errcode='55000',message='El perfil se está activando.';
 end if;
 delete from dalbutrack_private.cidex_inscripciones where perfil_id=old.id and consumido is null;
 return new;
end $$;
create trigger cidex_resguardar_contacto before update on dalbutrack_private.cidex_directorio
 for each row execute function dalbutrack_private.cidex_resguardar_contacto();
revoke all on function dalbutrack_private.cidex_resguardar_contacto() from public,anon,authenticated,service_role;

create function public.dalbu_mi_perfil()
returns table(nombre text,usuario text,correo text,foto text)
language sql stable security definer set search_path='' as $$
 select p.nombre,p.usuario,p.correo,f.foto from dalbutrack_private.perfil_cuenta_verificada c
 join dalbutrack_private.cidex_directorio p on p.id=c.perfil_id
 join auth.users u on u.id=c.usuario_id
 left join dalbutrack_private.cidex_fotos f on f.perfil_id=p.id
 where c.usuario_id=auth.uid() and lower(btrim(u.email))=lower(btrim(p.correo))
 and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now());
$$;
create function public.dalbu_guardar_mi_foto(p_foto text)
returns void language plpgsql security definer set search_path='' as $$
declare v_perfil uuid;
begin
 select c.perfil_id into v_perfil from dalbutrack_private.perfil_cuenta_verificada c
 join dalbutrack_private.cidex_directorio p on p.id=c.perfil_id
 join auth.users u on u.id=c.usuario_id where c.usuario_id=auth.uid() and lower(btrim(u.email))=lower(btrim(p.correo))
 and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
 for share of c,p,u;
 if not found then raise exception using errcode='42501',message='No tenés un perfil activo.';end if;
 insert into dalbutrack_private.cidex_fotos(perfil_id,foto) values(v_perfil,p_foto)
 on conflict(perfil_id) do update set foto=excluded.foto;
end $$;
revoke all on function public.dalbu_emitir_inscripcion(uuid,text,text),public.dalbu_reclamar_inscripcion(text),
public.dalbu_liberar_inscripcion(uuid,uuid),public.dalbu_finalizar_inscripcion(uuid,uuid,uuid),
public.dalbu_mi_perfil(),public.dalbu_guardar_mi_foto(text) from public,anon,authenticated,service_role;
grant execute on function public.dalbu_emitir_inscripcion(uuid,text,text),public.dalbu_mi_perfil(),public.dalbu_guardar_mi_foto(text) to authenticated;
grant execute on function public.dalbu_reclamar_inscripcion(text),public.dalbu_liberar_inscripcion(uuid,uuid),public.dalbu_finalizar_inscripcion(uuid,uuid,uuid) to service_role;
commit;
