begin;
-- Rename only the visible labels; the scope, existing data and access are unchanged.
do $rename$
declare
 v_id constant uuid := '7a27b03a-ef3c-4dc9-a55e-fca8693d5541';
begin
 update dalbutrack_private.permiso_catalogo_pausado set nombre='DalbuCidex'
  where id=v_id and nombre in ('DalbuCidex','DalbuCidex · Repetición 2');
 if not found then raise exception 'Catálogo de DalbuCidex no reconocido'; end if;

 update dalbutrack_private.dalbu_real_revistas set nombre='DalbuCidex'
  where ensayo_id=v_id and nombre in ('DalbuCidex','DalbuCidex · Repetición 2');
 if not found then raise exception 'Registro de DalbuCidex no reconocido'; end if;
end $rename$;
commit;
