import {prepararPermisos} from './admin.mjs?v=sub1';
import {conectarEnsayo} from './comun.mjs?v=reconexion1';
let clienteDelPortal;
try{clienteDelPortal=window.parent!==window?window.parent.dalbuSesionParaModulo?.(window):null;}catch{}
const createClient=window.supabase?.createClient;
const config={url:window.DALBUTRACK_CONFIG?.url,key:window.DALBUTRACK_CONFIG?.publishableKey};
if(createClient) iniciarConfiguracion();
function iniciarConfiguracion(){
if(/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(config.url||'') &&
 /^sb_publishable_[A-Za-z0-9_-]+$/.test(config.key||'')) preparar(config);
}

function preparar({url,key}){
 const client=clienteDelPortal;
 if(!client){document.getElementById('tagoseed-estado').textContent='Ingresá desde DalbuTrack para abrir un ensayo real.';return;}
 const $=id=>document.getElementById(id);
 const dialog=$('tagoseed-equipo'), aviso=$('tagoseed-aviso'), lista=$('tagoseed-lista');
 const form=$('tagoseed-login'), launch=$('tagoseed-online');
 let conectado, activo, cuenta, receptor, cambio=false, secuencia=0,admin=false;
 const alternar=$('tagoseed-cambiar');
 const llaveElegida='dalbuseed-ensayo-elegido-v1';
 function leerElegido(){try{let x=window.parent.sessionStorage.getItem(llaveElegida);return /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(x??'')?x:null;}catch{return null;}}
 function borrarElegido(){try{window.parent.sessionStorage.removeItem(llaveElegida);}catch{}}
 let enlacePendiente=location.hash.match(/^#activar:([0-9a-f]{64})$/i)?.[1];
 if(enlacePendiente){history.replaceState(null,'',location.pathname+location.search);launch.textContent='Activar acceso';}
 const permisos=prepararPermisos(client);
 const text=(s)=>{aviso.textContent=s;};
 const estado=(s)=>{$('tagoseed-estado').textContent=s;};
 function failClosed(){
   document.body.dataset.enVivo='no';
   conectado?.cerrar();
   const abierto=!!receptor;
   receptor?.revocar();receptor=null;
   activo=null;cuenta=null;admin=false;permisos.ocultar();if(alternar)alternar.hidden=true;
   if(abierto)return;
   $('tagoseed-modulos').hidden=true;
   lista.replaceChildren();
   form.hidden=false;
   estado('Sesión cerrada');
   if(!dialog.open)dialog.showModal();
 }
 launch.hidden=false;
 launch.onclick=async()=>{
   if(!dialog.open)dialog.showModal();
   if(!activo)await refrescar();
 };
 async function refrescar(){
   const turno=++secuencia;
   const {data:{user}={},error}=await client.auth.getUser();
   if(turno!==secuencia)return;
   form.hidden=!!user&&!error;
   $('tagoseed-salir').hidden=!!clienteDelPortal||!user||!!error;
   lista.replaceChildren();
   if(!user||error){if(clienteDelPortal)form.hidden=true;text(clienteDelPortal?'Volvé a iniciar sesión en DalbuTrack.':'Ingresá con tu cuenta autorizada de Protección Vegetal.');return;}
   cuenta=user.id;
   let mensaje='';
   if(enlacePendiente){
    const {error:err}=await client.rpc('dalbuseed_activar_enlace',{p_token:enlacePendiente});
    if(turno!==secuencia)return;
    if(!err){enlacePendiente=undefined;launch.textContent='Ensayo en vivo';mensaje='Acceso activado. ';}
    else mensaje='No se pudo activar el enlace con esta cuenta. ';
   }
   text('Buscando ensayos disponibles…');
   const {data:esAdmin}=await client.rpc('dalbuseed_es_admin');
   admin=esAdmin===true;
   let {data:miembros,error:sinRol}=await client.from('dalbuseed_integrantes').select('ensayo_id,rol,puede_cargar,puede_editar,puede_borrar,puede_calendario').eq('usuario_id',user.id);
   if(sinRol?.code==='42703')({data:miembros,error:sinRol}=await client.from('dalbuseed_integrantes').select('ensayo_id,rol').eq('usuario_id',user.id));
   const {data,error:sinLista}=await client.from('dalbuseed_ensayos').select('id,nombre,producto').not('producto','is',null).order('nombre');
   if(turno!==secuencia)return;
   if(sinRol||sinLista){text('No se pudo consultar la lista.');return;}
   const preferido=leerElegido();let elegido=null;
   for(const item of data||[]){
     if(!item.producto)continue;
     const integrante=miembros?.find(x=>x.ensayo_id===item.id);
     if(!admin&&!integrante)continue;
     const base=integrante?.rol==='edicion';
     const rol={cargar:admin||(integrante?.puede_cargar??base),editar:admin||(integrante?.puede_editar??base),borrar:admin||!!integrante?.puede_borrar,calendario:admin||(integrante?.puede_calendario??base)};
     const b=document.createElement('button');b.type='button';
     b.textContent=item.nombre+' · '+(admin?'Administrador':Object.values(rol).some(Boolean)?'Equipo':'Solo lectura');
     b.onclick=()=>entrar(item,rol,b);lista.append(b);if(preferido===item.id)elegido={item,rol,b};
   }
   if(preferido)borrarElegido();
   if(elegido){await entrar(elegido.item,elegido.rol,elegido.b);return;}
   if(preferido)mensaje='El ensayo elegido no está disponible para esta cuenta. ';
   text(mensaje+(lista.childElementCount?'Elegí el ensayo compartido.':'Esta cuenta todavía no tiene un ensayo asignado.'));
 }
 async function entrar(item,rol,boton){
   if(cambio||activo)return;
   if(!window.DalbuSeedCaptura?.puedeCambiar()){text('Guardá primero las lecturas locales que tenés abiertas.');return;}
   cambio=true;boton.disabled=true;
   try{
     const adapter=window.DalbuSeedCaptura;
     let snapshot;
     conectado=conectarEnsayo(client,item.id,{
       validar:adapter.validar,onStatus:estado,onDenied:()=>{if(activo){failClosed();location.reload();}},
       onSnapshot:(datos,revision)=>{snapshot={datos,revision};receptor?.actualizar(snapshot);},
     });
     const canal=conectado;
     await canal.iniciar();
     if(conectado!==canal||!cuenta||!snapshot)throw Error();
     receptor=adapter.conectar(snapshot, rol, (...args)=>canal.guardar(...args),item.producto??null);
     document.body.dataset.enVivo='si';
     activo=item.id;launch.textContent='Ensayo conectado';if(alternar)alternar.hidden=false;
     $('tagoseed-modulos').hidden=false; form.hidden=true; lista.replaceChildren();
     text(item.nombre);dialog.close();if(admin)permisos.abrir(item.id);
     document.querySelector('.tabs button[aria-pressed=true]')?.focus({preventScroll:true});
   }catch{await conectado?.cerrar();conectado=null;text('No se pudo conectar al ensayo real.');}
   finally{cambio=false;boton.disabled=false;}
 }
 async function elegirOtro(){
  if(cambio||!activo||!receptor)return;
  if(!window.DalbuSeedCaptura.puedeCambiar()){text('Guardá o descartá las lecturas pendientes antes de cambiar.');return;}
  cambio=true;alternar.disabled=true;document.body.dataset.enVivo='no';
  try{await conectado?.cerrar();conectado=null;receptor.desconectar();receptor=null;activo=null;permisos.ocultar();alternar.hidden=true;launch.textContent='Ensayo en vivo';$('tagoseed-modulos').hidden=true;await refrescar();}
  catch{text('No se pudo cambiar de ensayo.');}
  finally{cambio=false;alternar.disabled=false;}
 }
 if(alternar)alternar.onclick=elegirOtro;
 async function abrirElegido(){
  if($('esp-entry')?.open||$('esp-intro')?.open||cambio||(activo&&!leerElegido()))return;
  if(!dialog.open)dialog.showModal();
  if(activo){if(activo===leerElegido()){borrarElegido();text('Este ensayo ya está abierto.');return;}await elegirOtro();}
  else await refrescar();
 }
 if(clienteDelPortal){
  $('esp-entry')?.addEventListener('close',()=>queueMicrotask(abrirElegido));
  $('esp-intro')?.addEventListener('close',abrirElegido);
  window.parent.addEventListener('hashchange',()=>{if(window.parent.location.hash==='#dalbuseed')void abrirElegido();});
  if(!$('esp-entry')?.open&&!$('esp-intro')?.open)void abrirElegido();
 }
 form.onsubmit=async e=>{
   e.preventDefault();
   if(cambio)return;
   const b=form.querySelector('button[type=submit]');b.disabled=true;
   try{
     const {error}=await client.auth.signInWithPassword({email:form.elements.email.value.trim(),password:form.elements.password.value});
     if(error){text('No se pudo ingresar. Revisá la cuenta y la contraseña.');return;}
     await refrescar();
   }catch{text('No se pudo contactar el servidor.');}
   finally{form.elements.password.value='';b.disabled=false;}
 };
 $('tagoseed-salir').onclick=async()=>{
   if(activo&&!window.DalbuSeedCaptura?.puedeCambiar()){
     text('Guardá o descartá las lecturas pendientes antes de cerrar sesión.');return;
   }
   failClosed();await client.auth.signOut({scope:'local'});location.reload();
 };
 client.auth.onAuthStateChange((event,session)=>{
   if(event==='SIGNED_OUT'||(cuenta&&session?.user?.id!==cuenta))setTimeout(()=>{const abierto=!!activo;failClosed();if(abierto)location.reload();},0);
 });
}
