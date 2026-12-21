begin;
-- Add only the two live/weak states. Preserve deployed guards, ACLs and rows.
do $dalbuseed_debil$
declare
 v_previo constant text := '(''viva_planta'',''viva_fuera'',''muerta'',''debil'',''viva'',''muerta_planta'')';
 v_nuevo constant text := '(''viva_planta'',''viva_fuera'',''muerta'',''debil'',''viva'',''muerta_planta'',''debil_planta'',''debil_fuera'')';
 v_def text := pg_get_functiondef('public.dalbuseed_guardar(uuid,integer,jsonb)'::regprocedure);
begin
 if strpos(v_def,v_nuevo)>0 then return; end if;
 if (length(v_def)-length(replace(v_def,v_previo,'')))<>length(v_previo)
 then raise exception 'No se reconoció la validación actual de DalbuSeed'; end if;
 execute replace(v_def,v_previo,v_nuevo);
end $dalbuseed_debil$;
commit;
