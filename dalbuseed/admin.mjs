export const habilitados = ['ver','cargar','editar','borrar','calendario'];
export function prepararPermisos(client, doc=document){
 const $=id=>doc.getElementById(id);
 const panel=$('dalbu-admin'), form=$('dalbu-permiso'), aviso=$('dalbu-admin-aviso'), list=$('dalbu-integrantes');
 if(!panel||!form)return {abrir:()=>{},ocultar:()=>{}};
 let ensayo=null, sec=0, actividadSec=0;
 const detalles=$('dalbu-actividad'), actividad=$('dalbu-actividad-lista'), actualizar=$('dalbu-actividad-actualizar');
 async function refrescarActividad(){
  if(!actividad||!ensayo)return;
  const ticket=++actividadSec,id=ensayo;
  const {data,error}=await client.rpc('dalbuseed_actividad',{p_ensayo:id,p_limite:30});
  if(ticket!==actividadSec||id!==ensayo)return;
  actividad.replaceChildren();
  const etiquetas={guardado:'Guardó lecturas o calendario',acceso_alta:'Agregó un integrante',acceso_cambio:'Cambió permisos',acceso_baja:'Quitó un acceso'};
  for(const row of error?[]:data||[]){
   const li=doc.createElement('li');li.textContent=new Date(row.fecha).toLocaleString('es-AR')+' · '+(etiquetas[row.evento]||'Actividad')+' · '+row.actor;actividad.append(li);
  }
  if(!actividad.childElementCount){const li=doc.createElement('li');li.textContent=error?'Actividad no disponible.':'Todavía no hay actividad registrada.';actividad.append(li);}
 }
 if(actualizar)actualizar.onclick=()=>void refrescarActividad();
 if(detalles)detalles.ontoggle=()=>{if(detalles.open)void refrescarActividad();};
 const botonEnlace=$('dalbu-generar-enlace'), campoEnlace=$('dalbu-enlace-activacion');
 const alta=$('dalbu-generar-alta');
 alta?.addEventListener('click',async()=>{
  const id=ensayo, e=form.elements.email, u=form.elements.usuario;
  if(!id||!e.value.trim()||!e.reportValidity()||!u.value.trim()||!u.reportValidity()||!form.elements.ver.checked){texto('Ingresá un correo y un nombre de usuario válidos.');return;}
  const args={p_ensayo:id,p_usuario:u.value.trim(),p_email:e.value.trim()};
  for(const p of habilitados.slice(1))args['p_'+p]=form.elements[p].checked;
  alta.disabled=true;campoEnlace.hidden=true;campoEnlace.value='';
  try{
   const {data,error}=await client.rpc('dalbuseed_crear_alta',args);
   if(error||typeof data!=='string'||!/^[0-9a-f]{64}$/.test(data))throw error||Error();
   if(ensayo!==id)return;
   const link=new URL('./inscribir.html',location.href);link.hash='alta='+data;
   campoEnlace.value=link.href;campoEnlace.hidden=false;campoEnlace.select();
   texto('Copiá este enlace y mandáselo a esa persona. Solo ese correo puede terminar el alta.');
  }catch{if(ensayo===id)texto('No se pudo preparar el alta. Probá otro usuario o verificá que el correo no tenga ya una cuenta.');}
  finally{alta.disabled=false;}
 });
 botonEnlace.onclick=async()=>{
  const id=ensayo,email=form.elements.email.value.trim();
  if(!id||!email||!form.elements.email.reportValidity()||!form.elements.ver.checked){texto('Ingresá un correo válido y elegí al menos Ver.');return;}
  const args={p_ensayo:id,p_email:email};
  for(const p of habilitados.slice(1))args['p_'+p]=form.elements[p].checked;
  botonEnlace.disabled=true;campoEnlace.hidden=true;campoEnlace.value='';
  try{
   const {data,error}=await client.rpc('dalbuseed_crear_enlace',args);
   if(error||typeof data!=='string'||!/^[0-9a-f]{64}$/i.test(data))throw error||Error();
   if(ensayo!==id)return;
   const enlace=new URL(location.pathname.endsWith('/administrar.html')?'./':'../',location.href);enlace.hash='dalbuseed:activar:'+data;
   campoEnlace.value=enlace.href;campoEnlace.hidden=false;campoEnlace.select();
   texto('Copiá este enlace. Caduca en 15 minutos y se usa una sola vez.');
  }catch{texto('No se pudo crear el enlace. El correo debe tener una cuenta confirmada.');}
  finally{botonEnlace.disabled=false;}
 };
 const texto=v=>{aviso.textContent=v;};
 function editar(row){
  form.elements.email.value=row?.email||'';
  for(const p of habilitados)form.elements[p].checked=p==='ver'||!!row?.['puede_'+p];
  form.elements.email.focus();
 }
 async function refrescar(){
  const ticket=++sec, id=ensayo;
  list.replaceChildren();
  if(!id)return;
  texto('Consultando permisos…');
  try{
   const {data,error}=await client.rpc('dalbuseed_admin_integrantes',{p_ensayo:id});
   if(ticket!==sec||id!==ensayo)return;
   if(error)throw error;
   for(const row of data||[]){
    const b=doc.createElement('button');b.type='button';b.textContent=row.email+' · '+habilitados.filter(p=>p==='ver'||row['puede_'+p]).join(', ');b.onclick=()=>editar(row);list.append(b);
   }
   texto(list.childElementCount?'Tocá un integrante para cambiar sus permisos.':'Todavía no agregaste integrantes.');
  }catch{if(ticket===sec)texto('No se pudo consultar el equipo.');}
 }
 form.onsubmit=async e=>{
  e.preventDefault();
  const id=ensayo;if(!id)return;
  const b=form.querySelector('[type="submit"]');if(b.disabled)return;
  const input=form.elements.email.value.trim();
  const ver=form.elements.ver.checked;
  if(!ver&&!window.confirm('¿Quitar el acceso de esta persona al ensayo?'))return;
  const args={p_ensayo:id,p_email:input,p_ver:ver};
  for(const p of habilitados.slice(1))args['p_'+p]=ver&&form.elements[p].checked;
  b.disabled=true;
  try{
   const {error}=await client.rpc('dalbuseed_admin_permiso',args);
   if(error)throw error;
   if(ensayo!==id)return;
   await refrescar();texto(ver?'Permisos guardados.':'Acceso quitado.');
  }catch{if(ensayo===id)texto('No pude guardar. El correo debe tener una cuenta confirmada y vos necesitás ser administrador.');}
  finally{b.disabled=false;}
 };
 return {async abrir(id){ensayo=id;++actividadSec;actividad?.replaceChildren();panel.hidden=false;form.reset();await refrescar();if(detalles?.open)await refrescarActividad();},
 ocultar(){ensayo=null;++sec;++actividadSec;actividad?.replaceChildren();panel.hidden=true;list.replaceChildren();form.reset();campoEnlace.value='';campoEnlace.hidden=true;texto('');}};
}
