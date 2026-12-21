const claves=['ver','cargar','editar','borrar','calendario'];
export function prepararPermisosPerfil(client){
 const $=id=>document.getElementById(id), select=$('perm-ensayo'), field=$('perm-opciones'), info=$('perm-aviso'), guardar=$('perm-guardar'), aplicar=$('perm-aplicar'), modal=$('perm-confirmar');
 const controles=[...field.querySelectorAll('input')];let perfil=null,base=[],modificados=new Map(),seq=0,ocupado=false,cargado=false,aplicarClave=null;
 const seleccionado=()=>base.find(r=>r.ensayo_id===select.value);
 const pending=id=>modificados.has(id);
 function texto(msg){info.textContent=msg;}
 function pintar(){
  const row=seleccionado(), vals=row&&(modificados.get(row.ensayo_id)||row);
  for(const input of controles){input.checked=!!vals?.[input.name];input.disabled=!row||ocupado||(input.name!=='ver'&&!vals.ver);}
  field.disabled=!row||ocupado;select.disabled=!base.length||ocupado;guardar.disabled=!modificados.size||ocupado;
  aplicar.hidden=!row?.vinculado||!perfil?.correo||!row.guardado||row.aplicado||pending(row?.ensayo_id);
  aplicar.disabled=ocupado;
  $('perm-etiqueta').textContent=!row?'Sin ensayos disponibles.':row.aplicado&&!pending(row.ensayo_id)?'Estos permisos ya están aplicados.':row.vinculado?'Cuenta vinculada. Guardá los cambios y aplicalos a ese ensayo.':'Guardalo como borrador. No da acceso hasta vincular la cuenta.';
 }
 async function abrir(){
  if(!perfil||ocupado||cargado)return;
  const turno=seq;
  texto('Cargando permisos…');
  try{
   const r=await client.rpc('dalbu_perfil_permisos',{p_perfil:perfil.id});
   if(turno!==seq)return;
   if(r.error||!Array.isArray(r.data)){texto('No se pudieron cargar los permisos. Volvé a entrar a la ficha.');return;}
   cargado=true;base=r.data;
   select.replaceChildren(...base.map(v=>new Option(v.nombre,v.ensayo_id)));
   texto('');pintar();
  }catch{if(turno===seq)texto('No se pudo conectar con los permisos.');}
 }
 select.onchange=()=>{texto('');pintar();};
 for(const control of controles)control.onchange=()=>{
  const row=seleccionado();if(!row||ocupado)return;
  const v={ensayo_id:row.ensayo_id};
  controles.forEach(i=>v[i.name]=i.checked);
  if(!v.ver)for(const k of claves.slice(1))v[k]=false;
  if(row.guardado&&claves.every(k=>row[k]===v[k]))modificados.delete(row.ensayo_id);else modificados.set(row.ensayo_id,v);
  texto('Cambios sin guardar.');pintar();
 };
 guardar.onclick=async()=>{
  if(ocupado||!perfil||!modificados.size)return;
  const turno=seq, id=select.value;ocupado=true;pintar();
  try{
   const r=await client.rpc('dalbu_guardar_perfil_permisos',{p_perfil:perfil.id,p_permisos:[...modificados.values()]});
   if(turno!==seq)return;
   if(r.error){texto('No se guardaron los permisos. Revisá el ensayo.');return;}
   const cambios=modificados;modificados=new Map();
   base=base.map(v=>cambios.has(v.ensayo_id)?{...v,...cambios.get(v.ensayo_id),guardado:true,aplicado:false}:v);
   texto('Permisos guardados. No se concedió acceso.');
   select.value=id;
  }catch{if(turno===seq)texto('No se pudo guardar. Probá de nuevo.');}
  finally{if(turno===seq){ocupado=false;pintar();}}
 };
 aplicar.onclick=()=>{
  const row=seleccionado();if(ocupado||aplicar.hidden||!row||!perfil?.correo)return;
  aplicarClave={perfil:perfil.id,ensayo:row.ensayo_id,correo:perfil.correo,seq};
  $('perm-confirmar-texto').textContent='Aplicar los permisos guardados para '+perfil.correo+' en '+row.nombre+'. No modifica otros ensayos.';
  modal.showModal();
 };
 modal.onclose=async()=>{
  const a=aplicarClave;aplicarClave=null;
  if(modal.returnValue!=='apply'||!a||a.seq!==seq||ocupado)return;
  ocupado=true;pintar();
  try{
   const r=await client.rpc('dalbu_aplicar_perfil_permiso',{p_perfil:a.perfil,p_ensayo:a.ensayo,p_correo_confirmado:a.correo});
   if(a.seq!==seq)return;
   if(r.error){texto('No se aplicó el permiso. Verificá que la cuenta siga vinculada y activa.');return;}
   base=base.map(x=>x.ensayo_id===a.ensayo?{...x,aplicado:true}:x);texto('Permisos aplicados a ese ensayo.');
  }catch{if(a.seq===seq)texto('No se pudo confirmar el acceso. Volvé a revisar el ensayo.');}
  finally{if(a.seq===seq){ocupado=false;pintar();}}
 };
 function seleccionar(p){
  if(perfil&&p&&perfil.id===p.id&&perfil.correo===p.correo){perfil=p;return;}
  perfil=p;seq++;base=[];modificados=new Map();select.replaceChildren();ocupado=false;cargado=false;texto('');pintar();
 }
 return {abrir,seleccionar,pendiente:()=>modificados.size>0};
}
