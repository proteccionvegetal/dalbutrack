begin;
create table dalbutrack_private.cidex_fotos(
 perfil_id uuid primary key references dalbutrack_private.cidex_directorio(id),
 foto text check (foto ~ '^data:image/(jpeg|png|webp);base64,[a-zA-Z0-9+/]+={0,2}$' and octet_length(foto)<=150000)
);
alter table dalbutrack_private.cidex_fotos enable row level security;
revoke all on dalbutrack_private.cidex_fotos from public,anon,authenticated;
create function public.dalbu_admin_foto(p_perfil uuid,p_foto text,p_guardar boolean)
returns text language plpgsql security definer set search_path='' as $$
declare v_foto text;
begin
 if public.dalbuseed_es_admin() is distinct from true or not exists(select 1 from auth.users u where u.id=auth.uid() and (u.banned_until is null or u.banned_until<=now())) then raise exception using errcode='42501',message='Solo administradores';end if;
 if p_guardar is true then
  insert into dalbutrack_private.cidex_fotos(perfil_id,foto) values(p_perfil,p_foto)
  on conflict(perfil_id) do update set foto=excluded.foto;
 end if;
 select foto into v_foto from dalbutrack_private.cidex_fotos where perfil_id=p_perfil;
 return v_foto;
end $$;
revoke all on function public.dalbu_admin_foto(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.dalbu_admin_foto(uuid,text,boolean) to authenticated;
commit;
