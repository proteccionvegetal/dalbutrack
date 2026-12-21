const claves=['ver','cargar','editar','borrar','calendario'];
export function prepararPermisosPerfil(client,{abrirConCorreo}={}){
 const $=id=>document.getElementById(id), select=$('perm-ensayo'), field=$('perm-opciones'), info=$('perm-aviso'), guardar=$('perm-guardar'), aplicar=$('perm-aplicar'), usarCorreo=$('perm-usar-correo'), modal=$('perm-confirmar');
 const controles=[...field.querySelectorAll('input')],autorizarInicio=$('perm-autorizar-inicio');
 let perfil=null,base=[],modificados=new Map(),seq=0,ocupado=false,cargado=false,aplicarClave=null;
 const seleccionados=()=>{const ids=new Set([...select.selectedOptions].map(o=>o.value));return base.filter(r=>ids.has(r.ensayo_id));};
 const seleccionado=()=>{const r=seleccionados();return r.length===1?r[0]:null;};
 const grupo=()=>{const r=seleccionados();return r.length>1?r:null;};
 const valores=row=>modificados.get(row.ensayo_id)||row;
 const pending=id=>modificados.has(id);
 function loteCurasemillas(rows){
  if(!rows?.length||rows.some(r=>!r.producto||r.pausado))return null;
  const cuenta=!!perfil?.correo&&(perfil.cuenta_confirmada||rows.every(r=>r.vinculado));
  const elegibles=rows.filter(r=>r.guardado&&!r.aplicado);
  return {cuenta,elegibles,pendientes:rows.some(r=>pending(r.ensayo_id)),vincular:!rows.every(r=>r.vinculado)};
 }
 const texto=msg=>{info.textContent=msg;};
 function recrearOpciones(){
  const opciones=[];
  const seeds=base.filter(r=>!!r.producto&&!r.pausado),porPadre=new Map();
  for(const r of seeds){
   const i=r.nombre.lastIndexOf(' · '),padre=i>0?r.nombre.slice(0,i):'DalbuSeed';
   if(!porPadre.has(padre))porPadre.set(padre,[]);porPadre.get(padre).push(r);
  }
  function seccion(titulo,rows,todos){
   if(!rows.length)return;
   const g=document.createElement('optgroup');g.label=titulo;
   if(todos&&rows.length>1)g.dataset.lote=porPadre.size>1?'Todos los curasemillas de '+titulo:'Todos los curasemillas';
   g.append(...rows.map(r=>{const o=new Option(r.nombre,r.ensayo_id);if(/^prueba\b/i.test(r.nombre))o.dataset.noGlobal='true';return o;}));
   opciones.push(g);
  }
  for(const [padre,rows] of porPadre)seccion(padre,rows,true);
  seccion('Otros ensayos disponibles',base.filter(r=>!r.pausado&&!r.producto),false);
  seccion('En pausa · solo borrador',base.filter(r=>r.pausado),false);
  select.replaceChildren(...opciones);
  const primero=select.options[0];if(primero)primero.selected=true;
 }
 function pintar(){
  const row=seleccionado(), rows=grupo(), vals=row&&valores(row);
  for(const input of controles){
   if(rows?.length){const estados=rows.map(r=>!!valores(r)[input.name]);input.checked=estados.every(Boolean);input.indeterminate=!input.checked&&estados.some(Boolean);input.removeAttribute('role');}
   else{input.checked=!!vals?.[input.name];input.indeterminate=false;input.setAttribute('role','switch');}
   input.disabled=ocupado||(!rows&&(!row||(input.name!=='ver'&&!vals.ver)))||
    (input.name==='calendario'&&(rows||[row]).every(r=>r&&!r.producto)&&!vals?.calendario&&!(rows||[]).some(r=>valores(r).calendario));
  }
  field.disabled=(!row&&!rows)||ocupado;select.disabled=!base.length||ocupado;guardar.disabled=!modificados.size||ocupado;
  const lote=loteCurasemillas(rows);
  aplicar.hidden=!lote&&(!!row?.pausado||!row?.vinculado||!perfil?.correo||!row.guardado||row.aplicado||pending(row?.ensayo_id));
  aplicar.disabled=ocupado||!!lote&&(!lote.cuenta||!lote.elegibles.length||lote.pendientes);
  aplicar.textContent=lote?'Aplicar a cuenta ('+lote.elegibles.length+')':'Aplicar a cuenta';
  $('perm-inicio').hidden=!row||!!row.producto||row.pausado||!row.vinculado||!row.ver||!row.aplicado||pending(row.ensayo_id);
  autorizarInicio.disabled=ocupado;
  usarCorreo.hidden=!row||!row.producto||row.pausado||row.vinculado||!perfil?.cuenta_confirmada||!perfil?.correo;
  usarCorreo.disabled=ocupado||!abrirConCorreo;
  $('perm-etiqueta').textContent=lote?(!lote.cuenta?'El correo de esta ficha tiene que corresponder a una cuenta confirmada.':lote.pendientes?'Guardá los cambios antes de aplicar el acceso.':lote.elegibles.length?'Podés aplicar '+lote.elegibles.length+' curasemillas guardados de una sola vez.':rows.every(r=>r.aplicado)?'Los permisos de esta selección ya están aplicados.':'Marcá y guardá los permisos antes de aplicarlos.'):rows?('Cambios para '+rows.length+' ensayos seleccionados.'+(rows.some(r=>r.pausado)?' Los pausados quedan en borrador.':'')):!row?(base.length?'Elegí uno o varios ensayos.':'Sin ensayos disponibles.'):row.pausado?'Ensayo en pausa. Solo se guarda el borrador.':row.aplicado&&!pending(row.ensayo_id)?'Estos permisos ya están aplicados.':row.vinculado?'Cuenta vinculada. Guardá y aplicá los cambios.':perfil?.cuenta_confirmada?(row.producto?'Borrador. Usá el correo guardado para aplicar en Ensayos.':'La cuenta debe estar vinculada al perfil antes de aplicar acceso.'):'Borrador: no habilita acceso.';
 }
 async function abrir(){
  if(!perfil||ocupado||cargado)return;
  const turno=seq;
  texto('Cargando permisos…');
  try{
   const [a,b]=await Promise.all([client.rpc('dalbu_perfil_permisos',{p_perfil:perfil.id}),client.rpc('dalbu_perfil_permisos_pausados',{p_perfil:perfil.id})]);
   if(turno!==seq)return;
   if(a.error||!Array.isArray(a.data)||b.error||!Array.isArray(b.data)){texto('No se pudieron cargar todos los ensayos. Volvé a entrar a la ficha.');return;}
   cargado=true;base=[...a.data.filter(item=>!!item.producto),...b.data];recrearOpciones();texto('');pintar();
  }catch{if(turno===seq)texto('No se pudo conectar con los permisos.');}
 }
 select.onchange=()=>{texto('');pintar();};
 for(const control of controles)control.onchange=()=>{
  const row=seleccionado(), rows=grupo()||(row?[row]:[]);
  if(!rows.length||ocupado)return;
  for(const r of rows){
   const v={ensayo_id:r.ensayo_id},antes=valores(r);
   for(const k of claves)v[k]=!!antes[k];
   if(!(control.name==='calendario'&&!r.producto&&control.checked))v[control.name]=control.checked;
   if(control.name!=='ver'&&control.checked)v.ver=true;
   if(!v.ver)for(const k of claves.slice(1))v[k]=false;
   if(r.guardado&&claves.every(k=>r[k]===v[k]))modificados.delete(r.ensayo_id);else modificados.set(r.ensayo_id,v);
  }
  texto('Cambios sin guardar.');pintar();
 };
 guardar.onclick=async()=>{
  if(ocupado||!perfil||!modificados.size)return;
  const turno=seq;ocupado=true;pintar();
  try{
   const r=await client.rpc('dalbu_guardar_perfil_permisos_combinados',{p_perfil:perfil.id,p_permisos:[...modificados.values()]});
   if(turno!==seq)return;
   if(r.error){texto('No se guardaron los permisos. Revisá el ensayo.');return;}
   const cambios=modificados;modificados=new Map();
   for(const v of base){if(cambios.has(v.ensayo_id))Object.assign(v,cambios.get(v.ensayo_id),{guardado:true,aplicado:false});}
   texto('Permisos guardados. No se concedió acceso.');
  }catch{if(turno===seq)texto('No se pudo guardar. Probá de nuevo.');}
  finally{if(turno===seq){ocupado=false;pintar();}}
 };
 usarCorreo.onclick=()=>{
  const row=seleccionado();if(usarCorreo.hidden||!row||ocupado)return;
  const v=valores(row);void abrirConCorreo({ensayo_id:row.ensayo_id,...Object.fromEntries(claves.map(k=>[k,!!v[k]]))});
 };
 aplicar.onclick=()=>{
  const row=seleccionado(), lote=loteCurasemillas(grupo());
  if(ocupado||aplicar.hidden||aplicar.disabled||!perfil?.correo)return;
  if(lote){
   aplicarClave={perfil:perfil.id,ensayos:lote.elegibles.map(x=>x.ensayo_id),correo:perfil.correo,vincular:lote.vincular,seq};
   $('perm-confirmar-titulo').textContent=lote.vincular?'Vincular cuenta y aplicar acceso':'Aplicar acceso en varios ensayos';
   $('perm-confirmar-accion').textContent=lote.vincular?'Vincular y aplicar':'Aplicar permisos';
   $('perm-confirmar-texto').textContent=(lote.vincular?'Vincular el perfil a la cuenta confirmada '+perfil.correo+' y aplicar':'Aplicar a '+perfil.correo)+' los permisos guardados en '+lote.elegibles.length+' curasemillas. No cambia otros ensayos.';
   modal.showModal();return;
  }
  if(!row)return;
  aplicarClave={perfil:perfil.id,ensayo:row.ensayo_id,correo:perfil.correo,seq,real:!row.producto,inicio:false};
  $('perm-confirmar-titulo').textContent='Aplicar acceso';$('perm-confirmar-accion').textContent='Aplicar permisos';
  $('perm-confirmar-texto').textContent='Aplicar los permisos guardados para '+perfil.correo+' en '+row.nombre+'. No modifica otros ensayos.';
  modal.showModal();
 };
 autorizarInicio.onclick=()=>{
  const row=seleccionado();if(ocupado||$('perm-inicio').hidden||!row||!perfil?.correo)return;
  aplicarClave={perfil:perfil.id,ensayo:row.ensayo_id,correo:perfil.correo,seq,real:true,inicio:true};
  $('perm-confirmar-titulo').textContent='Autorizar fecha de inicio';
  $('perm-confirmar-accion').textContent='Autorizar una vez';
  $('perm-confirmar-texto').textContent='Autorizar a '+perfil.correo+' a fijar o cambiar una sola vez la fecha de inicio de '+row.nombre+'. Después tendrá que pedirte otro permiso.';
  modal.showModal();
 };
 modal.onclose=async()=>{
  const a=aplicarClave;aplicarClave=null;
  if(modal.returnValue!=='apply'||!a||a.seq!==seq||ocupado)return;
  ocupado=true;pintar();
  try{
   if(a.ensayos){
    const r=await client.rpc('dalbu_aplicar_curasemillas_lote',{p_perfil:a.perfil,p_ensayos:a.ensayos,p_correo_confirmado:a.correo,p_vincular:a.vincular});
    if(a.seq!==seq)return;
    if(r.error||r.data!==a.ensayos.length){texto('No se aplicó ningún permiso. Revisá el correo y que los curasemillas sigan activos.');return;}
    for(const r of base){r.vinculado=true;if(a.ensayos.includes(r.ensayo_id))r.aplicado=true;}
    texto('Permisos aplicados en '+a.ensayos.length+' curasemillas.');return;
   }
   const r=await client.rpc(a.inicio?'dalbu_real_autorizar_inicio':a.real?'dalbu_real_aplicar_permiso':'dalbu_aplicar_perfil_permiso',{p_perfil:a.perfil,p_ensayo:a.ensayo,p_correo_confirmado:a.correo});
   if(a.seq!==seq)return;
   if(a.inicio){
    if(r.error||r.data!==true){texto(r.error?.code==='23505'?'Esta cuenta ya tiene un permiso sin usar para la fecha de inicio.':'No se pudo autorizar la fecha. Revisá que la cuenta siga vinculada y con acceso.');return;}
    texto('Permiso de fecha autorizado para un solo uso.');return;
   }
   if(r.error){texto(a.real&&r.error.code==='22023'?'No se aplicó el permiso. Desactivá Calendario para este registro y volvé a guardar.':'No se aplicó el permiso. Verificá que la cuenta siga vinculada y activa.');return;}
   const row=base.find(x=>x.ensayo_id===a.ensayo);if(row)row.aplicado=true;texto('Permisos aplicados a ese ensayo.');
  }catch{if(a.seq===seq)texto('No se pudo confirmar el acceso. Volvé a revisar el ensayo.');}
  finally{if(a.seq===seq){ocupado=false;pintar();}}
 };
 function seleccionar(p){
  if(perfil&&p&&perfil.id===p.id&&perfil.correo===p.correo){perfil=p;pintar();return;}
  perfil=p;seq++;base=[];modificados=new Map();select.replaceChildren();ocupado=false;cargado=false;texto('');pintar();
 }
 return {abrir,seleccionar,pendiente:()=>modificados.size>0};
}
