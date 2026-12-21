-- PROPUESTA PARA REVISIÓN. Usada solo por la base efímera de pruebas.
begin;
create table dalbutrack_private.cidex_claves (
 actor uuid primary key, clave bytea not null
);
create table dalbutrack_private.cidex_envios (
 actor uuid not null, operacion uuid not null, huella bytea not null,
 resultado jsonb not null, primary key(actor,operacion)
);
create table dalbutrack_private.cidex_adjuntos (
 captura uuid not null, revision integer not null, jpeg bytea not null,
 primary key(captura,revision),
 foreign key(captura,revision) references dalbutrack_private.dalbu_cidex_captura_audit(captura_id,revision)
);
alter table dalbutrack_private.cidex_claves enable row level security;
alter table dalbutrack_private.cidex_envios enable row level security;
alter table dalbutrack_private.cidex_adjuntos enable row level security;
revoke all on dalbutrack_private.cidex_claves,dalbutrack_private.cidex_envios,dalbutrack_private.cidex_adjuntos
 from public,anon,authenticated,service_role;

create function public.dalbu_cidex_dispositivo() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=dalbutrack_private.dalbu_real_actor(); k bytea;
begin
 if u is null or not exists(select from public.dalbu_real_acceso() where ensayo_id='7a27b03a-ef3c-4dc9-a55e-fca8693d5541' and ver and (editar or cargar))
 then raise insufficient_privilege; end if;
 insert into dalbutrack_private.cidex_claves values(u,sha256(uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid())))
 on conflict do nothing;
 select clave into k from dalbutrack_private.cidex_claves where actor=u;
 return jsonb_build_object('usuario',u,'clave',encode(k,'base64'));
end $$;

create function public.dalbu_cidex_foto(p_id uuid,p_revision integer) returns text
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.dalbu_real_acceso() where ensayo_id='7a27b03a-ef3c-4dc9-a55e-fca8693d5541' and ver)
 then raise insufficient_privilege; end if;
 if not exists(select from dalbutrack_private.dalbu_cidex_capturas where id=p_id and revision=p_revision and archivado_en is null)
 then raise serialization_failure; end if;
 return (select replace(encode(jpeg,'base64'),chr(10),'') from dalbutrack_private.cidex_adjuntos
         where captura=p_id and revision<=p_revision order by revision desc limit 1);
end $$;

-- Una transacción para lectura, auditoría, adjunto y recibo. La identidad proviene del servidor.
create function public.dalbu_cidex_enviar(p_usuario uuid,p_operacion uuid,p_inicio integer,p_datos jsonb,p_foto text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=dalbutrack_private.dalbu_real_actor(); s constant uuid:='7a27b03a-ef3c-4dc9-a55e-fca8693d5541';
 id_lectura uuid:=(p_datos->>'p_id')::uuid; rev integer; h bytea; previo dalbutrack_private.cidex_envios;
 res jsonb; foto bytea;
begin
 if u is null or u is distinct from p_usuario or p_operacion is null then raise insufficient_privilege; end if;
 select revision into rev from dalbutrack_private.dalbu_real_inicio_estado where ensayo_id=s for share;
 perform 1 from dalbutrack_private.dalbu_real_miembros where ensayo_id=s and usuario_id=u for share;
 if not exists(select from public.dalbu_real_acceso() where ensayo_id=s and ver and case when id_lectura is null then cargar else editar end)
 then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||p_operacion::text,0));
 h:=sha256(convert_to(jsonb_build_array(p_inicio,p_datos,p_foto)::text,'UTF8'));
 select * into previo from dalbutrack_private.cidex_envios where actor=u and operacion=p_operacion;
 if found then
   if previo.huella<>h then raise serialization_failure; end if;
   return previo.resultado;
 end if;
 if p_inicio is distinct from rev or (not exists(select from dalbutrack_private.dalbu_cidex_capturas
   where archivado_en is null and tratamiento=p_datos->>'p_tratamiento' and ensayo_id=s)
   and not exists(select from dalbutrack_private.dalbu_cidex_catalogo
   where nombre=p_datos->>'p_tratamiento'))
 then raise serialization_failure; end if;
 if p_foto is not null then
   if length(p_foto)>327680 then raise invalid_parameter_value; end if;
   foto:=decode(p_foto,'base64');
   if octet_length(foto) not between 12 and 245760 or substr(foto,1,3)<>decode('ffd8ff','hex')
      or substr(foto,octet_length(foto)-1)<>decode('ffd9','hex') then raise invalid_parameter_value; end if;
 end if;
 res:=public.dalbu_cidex_guardar(id_lectura,(p_datos->>'p_revision')::integer,(p_datos->>'p_dia')::integer,
   p_datos->>'p_hora',p_datos->>'p_tratamiento',(p_datos->>'p_maceta')::integer,(p_datos->>'p_vivos')::integer,
   (p_datos->>'p_en_planta')::integer,(p_datos->>'p_muertos')::integer,(p_datos->>'p_no_encontrados')::integer,p_datos->>'p_nota');
 if foto is not null then
   insert into dalbutrack_private.cidex_adjuntos values((res->>'id')::uuid,(res->>'revision')::integer,foto);
 end if;
 insert into dalbutrack_private.cidex_envios values(u,p_operacion,h,res);
 return res;
end $$;
revoke all on function public.dalbu_cidex_dispositivo(),public.dalbu_cidex_foto(uuid,integer),public.dalbu_cidex_enviar(uuid,uuid,integer,jsonb,text)
 from public,anon,authenticated,service_role;
grant execute on function public.dalbu_cidex_dispositivo(),public.dalbu_cidex_foto(uuid,integer),public.dalbu_cidex_enviar(uuid,uuid,integer,jsonb,text)
 to authenticated;
commit;
