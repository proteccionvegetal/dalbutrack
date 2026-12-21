begin;
create table public.dalbuseed_enlaces (
 huella bytea primary key check(octet_length(huella)=32),
 ensayo_id uuid not null references public.dalbuseed_ensayos(id) on delete cascade,
 usuario_id uuid not null references auth.users(id) on delete cascade,
 email_normalizado text not null check(length(email_normalizado) between 1 and 254),
 creado_por uuid references auth.users(id) on delete set null,
 vence timestamptz not null,
 usado timestamptz,
 puede_cargar boolean not null,
 puede_editar boolean not null,
 puede_borrar boolean not null,
 puede_calendario boolean not null
);
create index dalbuseed_enlaces_destino_idx on public.dalbuseed_enlaces(ensayo_id,usuario_id);
alter table public.dalbuseed_enlaces enable row level security;
revoke all on public.dalbuseed_enlaces from public,anon,authenticated;

create function public.dalbuseed_invalidar_enlaces() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op<>'INSERT' then
  delete from public.dalbuseed_enlaces where ensayo_id=old.ensayo_id and usuario_id=old.usuario_id and usado is null;
 end if;
 if tg_op<>'DELETE' then
  delete from public.dalbuseed_enlaces where ensayo_id=new.ensayo_id and usuario_id=new.usuario_id and usado is null;
 end if;
 return null;
end;
$$;
revoke all on function public.dalbuseed_invalidar_enlaces() from public,anon,authenticated;
create trigger dalbuseed_integrantes_invalidar_enlaces
after insert or update or delete on public.dalbuseed_integrantes
for each row execute function public.dalbuseed_invalidar_enlaces();

create function public.dalbuseed_crear_enlace(p_ensayo uuid,p_email text,p_cargar boolean,p_editar boolean,p_borrar boolean,p_calendario boolean)
returns text language plpgsql security definer set search_path='' as $$
declare v_uid uuid; v_email text; v_token text;
begin
 if not public.dalbuseed_es_admin() then raise exception using errcode='42501',message='Solo administradores'; end if;
 if p_email is null or length(btrim(p_email)) not between 1 and 254
  or p_cargar is null or p_editar is null or p_borrar is null or p_calendario is null
 then raise exception using errcode='22023',message='Invitación no válida'; end if;
 perform 1 from public.dalbuseed_ensayos where id=p_ensayo for update;
 if not found then raise exception using errcode='22023',message='Ensayo no encontrado'; end if;
 select id,lower(email) into strict v_uid,v_email from auth.users
 where lower(email)=lower(btrim(p_email)) and email_confirmed_at is not null and not coalesce(is_anonymous,false);
 delete from public.dalbuseed_enlaces where ensayo_id=p_ensayo and usuario_id=v_uid and usado is null;
 v_token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into public.dalbuseed_enlaces values(
 sha256(convert_to(v_token,'UTF8')),p_ensayo,v_uid,v_email,auth.uid(),clock_timestamp()+interval '15 minutes',
 null,p_cargar,p_editar,p_borrar,p_calendario);
 return v_token;
exception when no_data_found or too_many_rows then
 raise exception using errcode='22023',message='La cuenta debe existir y tener correo confirmado';
end;
$$;

create function public.dalbuseed_activar_enlace(p_token text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_trial uuid; v_email text; v_digest bytea; v_link public.dalbuseed_enlaces%rowtype;
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true'
 or p_token is null or char_length(p_token)<>64 or p_token !~ '^[0-9a-f]{64}$'
 then raise exception using errcode='42501',message='Enlace no válido o vencido'; end if;
 select lower(email) into v_email from auth.users
 where id=auth.uid() and email_confirmed_at is not null and not coalesce(is_anonymous,false);
 if v_email is null then raise exception using errcode='42501',message='Enlace no válido o vencido'; end if;
 v_digest:=sha256(convert_to(p_token,'UTF8'));
 select ensayo_id into v_trial from public.dalbuseed_enlaces
 where huella=v_digest and usuario_id=auth.uid() and email_normalizado=v_email and usado is null and vence>clock_timestamp();
 if not found then raise exception using errcode='42501',message='Enlace no válido o vencido'; end if;
 perform 1 from public.dalbuseed_ensayos where id=v_trial for update;
 if not found then raise exception using errcode='42501',message='Enlace no válido o vencido'; end if;
 update public.dalbuseed_enlaces l set usado=clock_timestamp()
 where l.huella=v_digest and l.ensayo_id=v_trial and l.usuario_id=auth.uid()
 and l.email_normalizado=v_email and l.usado is null and l.vence>clock_timestamp()
 and exists(select 1 from public.dalbuseed_admins a where a.usuario_id=l.creado_por)
 returning l.* into v_link;
 if not found then raise exception using errcode='42501',message='Enlace no válido o vencido'; end if;
 insert into public.dalbuseed_integrantes(
 ensayo_id,usuario_id,rol,puede_cargar,puede_editar,puede_borrar,puede_calendario)
 values(v_link.ensayo_id,v_link.usuario_id,
 case when v_link.puede_cargar or v_link.puede_editar or v_link.puede_borrar or v_link.puede_calendario then 'edicion' else 'lectura' end,
 v_link.puede_cargar,v_link.puede_editar,v_link.puede_borrar,v_link.puede_calendario)
 on conflict(ensayo_id,usuario_id) do update set rol=excluded.rol,puede_cargar=excluded.puede_cargar,
 puede_editar=excluded.puede_editar,puede_borrar=excluded.puede_borrar,puede_calendario=excluded.puede_calendario;
 return v_link.ensayo_id;
end;
$$;

revoke all on function public.dalbuseed_crear_enlace(uuid,text,boolean,boolean,boolean,boolean),public.dalbuseed_activar_enlace(text) from public,anon,authenticated;
grant execute on function public.dalbuseed_crear_enlace(uuid,text,boolean,boolean,boolean,boolean),public.dalbuseed_activar_enlace(text) to authenticated;
commit;
