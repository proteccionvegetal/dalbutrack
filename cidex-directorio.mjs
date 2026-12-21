import {esFoto,reducirFoto} from './foto-perfil.mjs?v=1';
import {prepararPermisosPerfil} from './permisos-perfil.mjs?v=4';
export function iniciarDirectorio(client,{abrirEnsayo}={}){
 const $=id=>document.getElementById(id), raiz=$('admin-workspace');
 const lista=$('cidex-lista'),form=$('cidex-perfil'),aviso=$('cidex-aviso'),fotoView=$('cidex-foto-preview'),fotoFile=$('cidex-foto-file'),busca=$('cidex-buscar');
 const botones=[...raiz.querySelectorAll('[data-vista-ir]')], campo=name=>form.elements.namedItem(name);
 const selectorCuenta=$('admin-cuenta-directorio'), emailEnsayo=$('dalbu-permiso').elements.email;
 let correoElegido=null;
 const permisos=prepararPermisosPerfil(client,{abrirConCorreo:async datos=>{
  if(!seleccionado||!seleccionado.cuenta_confirmada||!seleccionado.correo)return;
  correoElegido=seleccionado.id;navegar('ensayos');
  const ok=await abrirEnsayo?.(datos.ensayo_id);
  if(!ok){$('dalbu-admin-aviso').textContent='No pude abrir ese ensayo. Revisá el selector antes de guardar.';return;}
  if(correoElegido!==seleccionado?.id||raiz.dataset.vista!=='ensayos')return;
  copiarCorreo();
  for(const nombre of ['ver','cargar','editar','borrar','calendario'])$('dalbu-permiso').elements[nombre].checked=!!datos[nombre];
  $('dalbu-admin-aviso').textContent='Revisá el ensayo y la cuenta. No se aplicó ningún permiso todavía.';
 }});
 function copiarCorreo(){
  const p=registros.find(r=>r.id===correoElegido&&r.cuenta_confirmada&&r.correo);
  selectorCuenta.value=p?.id||'';selectorCuenta.dispatchEvent(new Event('dal:seleccion-refresco'));
  if(p)emailEnsayo.value=p.correo;
 }
 function cargarSelectorCuenta(){
  const cuentas=registros.filter(r=>r.cuenta_confirmada&&r.correo);
  selectorCuenta.replaceChildren(new Option('Elegí un perfil con correo confirmado',''),...cuentas.map(r=>new Option(r.nombre+' · '+r.correo,r.id)));
  $('admin-cuenta-label').hidden=!cuentas.length;copiarCorreo();
 }
 selectorCuenta.onchange=()=>{correoElegido=selectorCuenta.value||null;if(!correoElegido)emailEnsayo.value='';copiarCorreo();};
 emailEnsayo.oninput=()=>{if(correoElegido&&emailEnsayo.value!==registros.find(r=>r.id===correoElegido)?.correo){correoElegido=null;selectorCuenta.value='';selectorCuenta.dispatchEvent(new Event('dal:seleccion-refresco'));}};

 const fotos=new Map(),procesandoFotos=new Map();
 function leerFoto(id){
  if(fotos.has(id))return Promise.resolve(fotos.get(id));
  if(procesandoFotos.has(id))return procesandoFotos.get(id);
  const p=client.rpc('dalbu_admin_foto',{p_perfil:id,p_foto:null,p_guardar:false}).then(r=>{
   if(r.error)return null;
   if(!fotos.has(id))fotos.set(id,esFoto(r.data)?r.data:null);
   return fotos.get(id);
  }).catch(()=>null).finally(()=>procesandoFotos.delete(id));
  procesandoFotos.set(id,p);return p;
 }
 let registros=[],pagina=0,seleccionado=null,editando=false,estable=null, staged, preparandoFoto=false, ocupado=false, revision=0;
 const normal=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const inicial=x=>String(x??'').trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toLocaleUpperCase('es')||'+';
 const ficha=()=>({nombre:campo('nombre').value.trim(),usuario:campo('usuario').value.trim(),correo:campo('correo').value.trim()});
 const invitar=$('cidex-invitar'),contenidoInvitacion=$('cidex-invitacion'),urlInvitacion=$('cidex-invitacion-url'),borradorInvitacion=$('cidex-invitacion-borrador');
 let versionInvitacion=0;
 function limpiarInvitacion(){
  versionInvitacion++;contenidoInvitacion.hidden=true;urlInvitacion.value='';
  borradorInvitacion.removeAttribute('href');$('cidex-invitacion-resumen').textContent='';
 }
 function puedeInvitar(){
  return editando&&raiz.dataset.vista!=='permisos'&&raiz.dataset.vista!=='ensayos'&&seleccionado?.id&&
   !seleccionado.cuenta_confirmada&&typeof seleccionado.correo==='string'&&seleccionado.correo.length>0&&
   /^[a-z0-9][a-z0-9._-]{2,39}$/i.test(seleccionado.usuario??'')&&JSON.stringify(ficha())===estable;
 }
 function mostrarInvitacion(){invitar.hidden=!puedeInvitar();}
 invitar.onclick=async()=>{
  if(ocupado||preparandoFoto||!puedeInvitar())return;
  limpiarInvitacion();const sec=versionInvitacion,p=seleccionado;invitar.disabled=true;
  aviso.textContent='Preparando un enlace privado…';
  try{
   const {data,error}=await client.rpc('dalbu_emitir_inscripcion',{p_id:p.id,p_correo:p.correo,p_usuario:p.usuario});
   if(sec!==versionInvitacion||seleccionado?.id!==p.id||!puedeInvitar())return;
   if(error||typeof data!=='string'||!/^[a-f0-9]{64}$/.test(data)){
    aviso.textContent=error?.code==='23505'?'Ya existe una cuenta con ese correo o usuario. No se emitió otro acceso.':
     error?.code==='55000'?'Esperá unos segundos antes de preparar otro enlace.':
     error?.code==='40001'?'La ficha cambió. Volvé a abrir Administración para ver los datos guardados.':'No pude preparar la invitación. Revisá la ficha y volvé a intentar.';
    return;
   }
   const u=new URL('./inscripcion.html',location.href);u.hash='invitacion='+data;
   urlInvitacion.value=u.href;
   const texto='Hola, '+p.nombre+'. Podés activar tu cuenta de DalbuTrack con este enlace privado: '+u.href+
    '\n\nTu usuario es '+p.usuario+'. Elegí tu contraseña. El enlace vence en una hora, se usa una sola vez y no se debe reenviar.';
   borradorInvitacion.href='mailto:'+encodeURIComponent(p.correo)+'?subject='+encodeURIComponent('Invitación a DalbuTrack')+'&body='+encodeURIComponent(texto);
   $('cidex-invitacion-resumen').textContent='Para '+p.correo+' · Vence en una hora · Un solo uso';
   contenidoInvitacion.hidden=false;
   aviso.textContent='Invitación lista. Podés copiarla o abrir el borrador y enviarlo vos. No se mandó ningún correo.';
  }catch{if(sec===versionInvitacion)aviso.textContent='No pude comunicarme con el servicio de invitaciones.';}
  finally{invitar.disabled=false;}
 };
 $('cidex-invitacion-copiar').onclick=async()=>{
  if(contenidoInvitacion.hidden||!urlInvitacion.value)return;
  try{await navigator.clipboard.writeText(urlInvitacion.value);aviso.textContent='Enlace copiado.';}
  catch{urlInvitacion.focus();urlInvitacion.select();aviso.textContent='Copiá el enlace seleccionado.';}
 };
 for(const n of ['nombre','usuario','correo'])campo(n).addEventListener('input',()=>{limpiarInvitacion();mostrarInvitacion();});
 const cambio=()=>editando&&(JSON.stringify(ficha())!==estable||staged!==undefined);
 function limpiarPerfil(){limpiarInvitacion();editando=false;seleccionado=null;estable=null;staged=undefined;revision++;fotoFile.value='';permisos.seleccionar(null);mostrarInvitacion();render();}
 function navegar(v){
  if((v==='ficha'&&!editando)||(v==='permisos'&&!seleccionado))return;
  if(v==='ensayos'||v==='permisos'||v==='equipo')limpiarInvitacion();
  raiz.dataset.vista=v;mostrarInvitacion();
  botones.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.vistaIr===v)));
  $('ensayos-pane').hidden=v!=='ensayos';
  if(v==='ensayos'){if(seleccionado?.cuenta_confirmada&&seleccionado.correo)correoElegido=seleccionado.id;copiarCorreo();}
  $('profile-empty').hidden=editando;
  $('profile-head').hidden=!editando;
  $('profile-overline').textContent=v==='permisos'?'02 / PERMISOS POR ENSAYO':'02 / FICHA DEL INTEGRANTE';
  form.hidden=!editando||v==='permisos';
  $('perm-panel').hidden=v!=='permisos'||!seleccionado;
  if(v==='permisos')permisos.abrir();
 }
 function navEstado(){
  botones.find(b=>b.dataset.vistaIr==='ficha').disabled=!editando;
  botones.find(b=>b.dataset.vistaIr==='permisos').disabled=!seleccionado;
 }
 botones.forEach(b=>b.onclick=()=>navegar(b.dataset.vistaIr));
 $('cidex-ir-permisos').onclick=()=>navegar('permisos');
 function pintarFoto(data){
  const visible=esFoto(data);
  if(visible)fotoView.src=data;else fotoView.removeAttribute('src');
  fotoView.hidden=!visible;
  $('cidex-foto-quitar').hidden=!visible;
 }
 function editar(item){
  if(ocupado||preparandoFoto)return;
  if((cambio()||permisos.pendiente())&&!confirm('Hay cambios sin guardar. ¿Abrir otro perfil sin guardarlos?'))return;
  limpiarInvitacion();const rev=++revision;
  seleccionado=item??null;editando=true;
  for(const n of ['nombre','usuario','correo'])campo(n).value=item?.[n]??'';
  estable=JSON.stringify(ficha());staged=undefined;preparandoFoto=false;fotoFile.value='';
  $('perfil-titulo').textContent=item?.nombre||'Nuevo perfil';
  $('perfil-estado').textContent=item?.cuenta_confirmada?'Cuenta confirmada':item?'Sin acceso asignado':'Borrador';
  $('cidex-inicial').textContent=inicial(item?.nombre);
  $('cidex-foto-nota').textContent='Opcional · Guardá la ficha para confirmar.';
  $('cidex-ir-permisos').hidden=!item;aviso.textContent='';pintarFoto(null);
  permisos.seleccionar(seleccionado);navEstado();render();navegar('ficha');
  if(item)void leerFoto(item.id).then(r=>{if(rev===revision&&staged===undefined)pintarFoto(r);});
 }
 fotoFile.onchange=async()=>{
  const archivo=fotoFile.files?.[0];if(!archivo||!editando||ocupado)return;
  const rev=revision;preparandoFoto=true;$('cidex-guardar').disabled=true;
  try{const foto=await reducirFoto(archivo);if(rev!==revision)return;staged=foto;pintarFoto(staged);aviso.textContent='Foto lista. Tocá Guardar ficha.';}
  catch(e){if(rev===revision)aviso.textContent=e instanceof Error?e.message:'No se pudo abrir la foto.';}
  finally{if(rev===revision){preparandoFoto=false;$('cidex-guardar').disabled=false;fotoFile.value='';}}
 };
 $('cidex-foto-quitar').onclick=()=>{staged=null;pintarFoto(null);aviso.textContent='Guardá la ficha para quitar la foto.';};
 function mostrarFilas(){
  const porPagina=window.innerHeight<450?3:4;
  const texto=normal(busca.value).trim();
  const filtrados=registros.filter(p=>!texto||[p.nombre,p.usuario,p.correo].some(x=>normal(x).includes(texto)));
  const paginas=Math.max(1,Math.ceil(filtrados.length/porPagina));pagina=Math.max(0,Math.min(paginas-1,pagina));
  return {filtrados,paginas,porPagina};
 }
 function render(){
  const {filtrados,paginas,porPagina}=mostrarFilas();
  $('cidex-total').textContent=String(filtrados.length);
  $('cidex-pagina').textContent=(pagina+1)+' / '+paginas;
  $('cidex-anterior').disabled=pagina===0;$('cidex-siguiente').disabled=pagina+1>=paginas;
  lista.replaceChildren(...filtrados.slice(pagina*porPagina,(pagina+1)*porPagina).map(p=>{
   const li=document.createElement('li'),b=document.createElement('button'),av=document.createElement('span'),texto=document.createElement('span'),t=document.createElement('strong'),s=document.createElement('small'),glyph=document.createElement('span');
   b.type='button';b.setAttribute('aria-label','Editar '+p.nombre);b.setAttribute('aria-current',String(p.id===seleccionado?.id));b.onclick=()=>editar(p);
   av.className='avatar';av.textContent=inicial(p.nombre);av.setAttribute('aria-hidden','true');
   void leerFoto(p.id).then(foto=>{if(!av.isConnected||!esFoto(foto))return;const img=document.createElement('img');img.alt='';img.src=foto;av.replaceChildren(img);});
   t.textContent=p.nombre;s.textContent=p.usuario?'@'+p.usuario:p.correo?'Correo cargado':'Sin correo';glyph.textContent='›';glyph.setAttribute('aria-hidden','true');
   texto.append(t,s);b.append(av,texto,glyph);li.append(b);return li;
  }));
  $('cidex-equipo-aviso').textContent=filtrados.length?'':'No hay integrantes que coincidan.';
 }
 busca.oninput=()=>{pagina=0;render();};
 $('cidex-anterior').onclick=()=>{pagina--;render();};$('cidex-siguiente').onclick=()=>{pagina++;render();};
 window.addEventListener('resize',render);
 async function cargar(){
  const {data,error}=await client.rpc('dalbu_cidex_listar_directorio');
  if(error||!Array.isArray(data))throw Error('No se pudo cargar el equipo. Volvé a abrir el panel.');
  registros=data; cargarSelectorCuenta();$('cidex-nuevo').disabled=false;render();
 }
 $('cidex-nuevo').onclick=()=>editar(null);
 form.onsubmit=async e=>{
  e.preventDefault();if(ocupado||preparandoFoto||!editando)return;
  const datos=ficha();if(!datos.nombre){aviso.textContent='Escribí el nombre.';return;}
  if(datos.usuario.toLowerCase()==='lemar'){aviso.textContent='Lemar está reservado para tu cuenta.';return;}
  limpiarInvitacion();ocupado=true;$('cidex-guardar').disabled=true;let persistido=false;
  try{
   const {data,error}=await client.rpc('dalbu_cidex_guardar_perfil',{p_id:seleccionado?.id??null,p_nombre:datos.nombre,p_usuario:datos.usuario,p_correo:datos.correo});
   if(error||!data)throw Error(error?.code==='23505'?'Ese usuario ya figura en el equipo.':'No se pudo guardar el perfil. Revisá los campos.');
   persistido=true;estable=JSON.stringify(datos);
   const anterior=seleccionado;seleccionado={id:data,...datos,cuenta_confirmada:anterior?.correo===datos.correo&&anterior?.cuenta_confirmada===true};
   $('perfil-titulo').textContent=datos.nombre;$('cidex-inicial').textContent=inicial(datos.nombre);$('cidex-ir-permisos').hidden=false;navEstado();
   permisos.seleccionar(seleccionado);
   if(staged!==undefined){
    const f=await client.rpc('dalbu_admin_foto',{p_perfil:data,p_foto:staged,p_guardar:true});
    if(f.error)throw Error('Guardé la ficha, pero no la foto. Volvé a guardar para reintentar.');
    fotos.set(data,esFoto(f.data)?f.data:null);pintarFoto(f.data);staged=undefined;
   }
   try{await cargar();const actual=registros.find(p=>p.id===data);if(actual){seleccionado=actual;permisos.seleccionar(actual);$('perfil-estado').textContent=actual.cuenta_confirmada?'Cuenta confirmada':'Perfil guardado';}}catch{}
   aviso.textContent='Ficha guardada.';
  }catch(e){aviso.textContent=e instanceof Error?e.message:persistido?'La ficha quedó guardada. Revisá la foto.':'No pude conectarme para guardar.';}
  finally{ocupado=false;$('cidex-guardar').disabled=false;mostrarInvitacion();}
 };
 $('cidex-directorio').hidden=false;raiz.hidden=false;
 cargar().catch(e=>{$('cidex-equipo-aviso').textContent=e.message;});
 return {limpiarPerfil,copiarCorreo};
}
