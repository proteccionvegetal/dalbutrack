import {iniciarDirectorio} from './cidex-directorio.mjs?v=1';
import {prepararPermisos} from './dalbuseed/admin.mjs?v=2';
const $=id=>document.getElementById(id);
let client;
try {client=window.parent!==window?window.parent.dalbuSesionParaModulo?.(window):null;}catch{}
if(!client){$('admin-entrada').textContent='Ingresá a DalbuTrack como administrador para abrir este panel.';}
else{
 $('admin-volver').onclick=e=>{e.preventDefault();window.parent.location.hash='';};
 $('admin-abrir-planilla').onclick=e=>{e.preventDefault();window.parent.location.hash='dalbuseed';};
 const {data:esAdmin}=await client.rpc('dalbuseed_es_admin');
 if(esAdmin!==true)$('admin-entrada').textContent='Tu cuenta no tiene permisos de administrador.';
 else{
  iniciarDirectorio(client);
  const {data,error}=await client.from('dalbuseed_ensayos').select('id,nombre').order('nombre');
  const lista=$('admin-ensayo'),control=prepararPermisos(client);
  if(error||!data?.length)$('admin-entrada').textContent='Todavía no hay ensayos compartidos disponibles.';
  else{
   data.forEach(item=>{const o=document.createElement('option');o.value=item.id;o.textContent=item.nombre;lista.append(o);});
   $('admin-entrada').textContent='Lemar · Administrador';
   $('admin-seleccion').hidden=false;lista.onchange=()=>control.abrir(lista.value);
   await control.abrir(lista.value);
  }
 }
}
