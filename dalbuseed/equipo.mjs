import {prepararResultadosEventos} from './historico-eventos.mjs?v=4';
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
 const launch=$('tagoseed-online'),productoEntrada=$('seed-producto-entrada'),nuevoPanel=$('seed-entrada-nuevo');
 const total=$('seed-list-count'),ayuda=$('seed-entrada-ayuda');
 const nuevo=$('seed-nuevo-ensayo'),cargar=$('seed-cargar-ensayo');
 let conectado, activo, cuenta, receptor, cambio=false, secuencia=0,admin=false;
 const alternar=$('tagoseed-cambiar'), tituloActual=$('dalbuseed-actual'), informeBoton=$('seed-informe-pdf'), informeEstado=$('seed-informe-estado');
 const borrarInforme=()=>{informeBoton.hidden=true;informeBoton.onclick=null;informeBoton.disabled=false;informeEstado.hidden=true;informeEstado.textContent='';};
 const notaInforme=mensaje=>{informeEstado.textContent=mensaje;informeEstado.hidden=!mensaje;};
 async function prepararInforme(item,canal,verificar){
  let meta;
  try{const {data,error}=await client.rpc('dalbu_seed_informe_leer',{p_repeticion:item.repeticion});if(error||!data)return;meta=data;}catch{return;}
  const hash=meta.sha256,bytes=Number(meta.bytes),path='rep-'+item.repeticion+'/informe-'+hash+'.pdf';
  if(conectado!==canal||activo!=='historico:'+item.repeticion||meta.repeticion!==item.repeticion||!(/^[a-f0-9]{64}$/).test(hash)||meta.archivo!==path||
     !Number.isSafeInteger(bytes)||bytes<1||bytes>20971520||typeof meta.nombre!=='string'||!(/^[^/\\]{1,235}\.pdf$/i).test(meta.nombre))return;
  informeBoton.hidden=false;
  informeBoton.onclick=async()=>{
   if(informeBoton.disabled||conectado!==canal)return;
   informeBoton.disabled=true;notaInforme('Preparando informe PDF…');
   try{
    if(!await verificar()||conectado!==canal)return;
    const {data,error}=await client.storage.from('dalbuseed-informes-historicos').download(path);
    if(error||(!data||typeof data.arrayBuffer!=='function')||data.size!==bytes)throw Error('El archivo no está disponible o no coincide con el informe registrado.');
    const contenido=await data.arrayBuffer();
    if(new TextDecoder().decode(contenido.slice(0,5))!=='%PDF-')throw Error('El archivo no es un PDF válido.');
    const actual=[...new Uint8Array(await crypto.subtle.digest('SHA-256',contenido))].map(v=>v.toString(16).padStart(2,'0')).join('');
    if(actual!==hash)throw Error('No coincide la integridad del informe. No se descargó.');
    if(!await verificar()||conectado!==canal)return;
    const uri=URL.createObjectURL(data),a=document.createElement('a');a.href=uri;a.download=meta.nombre;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(uri),30000);notaInforme('Informe descargado.');
   }catch(e){if(conectado===canal)notaInforme(e?.message||'No se pudo descargar el informe.');}
   finally{if(conectado===canal)informeBoton.disabled=false;}
  };
 }
 const llaveElegida='dalbuseed-ensayo-elegido-v1';
 function leerElegido(){try{let x=window.parent.sessionStorage.getItem(llaveElegida);return /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(x??'')?x:null;}catch{return null;}}
 function borrarElegido(){try{window.parent.sessionStorage.removeItem(llaveElegida);}catch{}}
 let enlacePendiente=location.hash.match(/^#activar:([0-9a-f]{64})$/i)?.[1];
 if(enlacePendiente){history.replaceState(null,'',location.pathname+location.search);launch.textContent='Activar acceso';}
 const permisos=prepararPermisos(client);
 const text=(s)=>{aviso.textContent=s;};
 const estado=(s)=>{$('tagoseed-estado').textContent=s;};
 const visorEventos=prepararResultadosEventos(client,{puedeAbrir:()=>admin&&!!cuenta&&!cambio&&window.DalbuSeedCaptura?.puedeCambiar()===true,estado:text});
 Object.defineProperty(window,'DalbuSeedResultadosActivo',{value:()=>visorEventos.activo()});
 function failClosed(){
   visorEventos.cerrar();
   borrarInforme();++secuencia;
   document.body.dataset.enVivo='no';tituloActual.hidden=true;launch.hidden=false;
   conectado?.cerrar();
   const abierto=!!receptor;
   receptor?.revocar();receptor=null;
   activo=null;cuenta=null;admin=false;tituloActual.textContent='';nuevoPanel.hidden=true;permisos.ocultar();if(alternar)alternar.hidden=true;
   if(abierto)return;
   $('tagoseed-modulos').hidden=true;
   lista.replaceChildren();total.textContent='';
   estado('Sesión cerrada');
   if(!dialog.open)dialog.showModal();
 }
 launch.hidden=false;
 launch.onclick=async()=>{
   if(!dialog.open)dialog.showModal();
   await refrescar();
 };
 async function refrescar(){
   const turno=++secuencia;
   const {data:{user}={},error}=await client.auth.getUser();
   if(turno!==secuencia)return;
   lista.replaceChildren();total.textContent='';
   if(!user||error){text('Volvé a iniciar sesión en DalbuTrack.');return;}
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
   if(turno!==secuencia)return;
   admin=esAdmin===true;
   nuevoPanel.hidden=!admin;actualizarAcciones();
   let {data:miembros,error:sinRol}=await client.from('dalbuseed_integrantes').select('ensayo_id,rol,puede_cargar,puede_editar,puede_borrar,puede_calendario').eq('usuario_id',user.id);
   if(sinRol?.code==='42703')({data:miembros,error:sinRol}=await client.from('dalbuseed_integrantes').select('ensayo_id,rol').eq('usuario_id',user.id));
   let {data,error:sinLista}=await client.from('dalbuseed_ensayos').select('id,nombre,producto').not('producto','is',null).order('nombre');
   if(turno!==secuencia)return;
   if(sinRol||sinLista){if(!admin){text('No se pudo consultar la lista.');return;}data=[];miembros=[];mensaje+='No se pudieron consultar ensayos en vivo. ';}
   const resultadoPreferido=admin?(window.parent.dalbuTomarResultadosSeed?.(window)??null):null;
   const oteroPreferido=admin&&window.parent.dalbuTomarHistoricoSeed?.(window)===true;
   const preferido=resultadoPreferido===null&&!oteroPreferido?leerElegido():null;let elegido=null;
   const preferidoProducto=(data||[]).find(x=>x.id===preferido)?.producto;
   if(resultadoPreferido!==null||oteroPreferido||preferidoProducto){productoEntrada.value=resultadoPreferido!==null?resultadoPreferido:oteroPreferido?'thiodicarb':preferidoProducto;productoEntrada.dispatchEvent(new Event("input",{bubbles:true}));actualizarAcciones();}
   for(const item of data||[]){
     if(!item.producto||productoEntrada.value&&item.producto!==productoEntrada.value)continue;
     const integrante=miembros?.find(x=>x.ensayo_id===item.id);
     if(!admin&&!integrante)continue;
     const base=integrante?.rol==='edicion';
     const rol={cargar:admin||(integrante?.puede_cargar??base),editar:admin||(integrante?.puede_editar??base),borrar:admin||!!integrante?.puede_borrar,calendario:admin||(integrante?.puede_calendario??base)};
     const b=document.createElement('button');b.type='button';
     b.className='seed-trial-card';
     const name=document.createElement('span'),badge=document.createElement('span'),arrow=document.createElement('span');
     name.className='seed-trial-name';name.textContent=item.nombre;
     badge.className='seed-trial-role';badge.textContent=admin?'Administrador':Object.values(rol).some(Boolean)?'Equipo':'Solo lectura';
     arrow.className='seed-trial-arrow';arrow.textContent='›';arrow.setAttribute('aria-hidden','true');
     if(activo===item.id){badge.textContent+=' · Actual';b.disabled=true;}
     else b.onclick=()=>entrar(item,rol,b);
     b.append(name,badge,arrow);
     lista.append(b);if(preferido===item.id&&!b.disabled)elegido={item,rol,b};
   }
   if(admin&&(!productoEntrada.value||productoEntrada.value==='thiodicarb')){
    const {data:historial,error:historialError}=await client.rpc('dalbu_seed_historico_listar');
    if(turno!==secuencia)return;
    if(!historialError&&Array.isArray(historial))for(const item of historial){
     if(!Number.isSafeInteger(item.repeticion)||item.repeticion<1||typeof item.nombre!=='string'||item.cantidad!==4320)continue;
     const id='historico:'+item.repeticion,b=document.createElement('button');b.type='button';b.className='seed-trial-card';
     const name=document.createElement('span'),badge=document.createElement('span'),arrow=document.createElement('span');
     name.className='seed-trial-name';name.textContent=item.nombre;badge.className='seed-trial-role';badge.textContent='Histórico · Solo lectura';arrow.className='seed-trial-arrow';arrow.textContent='›';arrow.setAttribute('aria-hidden','true');
     if(activo===id){badge.textContent+=' · Actual';b.disabled=true;}else b.onclick=()=>entrarHistorico(item,b);
     b.dataset.historico=String(item.repeticion);b.append(name,badge,arrow);lista.prepend(b);
    }
   }
   let tarjetas=[];
   if(admin){
    try{tarjetas=await visorEventos.listar(productoEntrada.value);}
    catch{mensaje+='No se pudieron consultar resultados históricos. Volvé a intentar. ';}
    if(turno!==secuencia)return;
    lista.prepend(...tarjetas);
   }
   total.textContent=lista.childElementCount+' '+(lista.childElementCount===1?'ensayo':'ensayos');
   if(preferido)borrarElegido();
   if(resultadoPreferido!==null&&tarjetas.length===1){tarjetas[0].click();return;}
   if(oteroPreferido){
    const b=lista.querySelector('[data-historico]');
    if(b&&!b.disabled){b.click();return;}
   }
   if(elegido){await entrar(elegido.item,elegido.rol,elegido.b);return;}
   if(preferido)mensaje='El ensayo elegido no está disponible para esta cuenta. ';
   text(mensaje+(lista.childElementCount?'Elegí un ensayo guardado.':admin?'No hay ensayos guardados de este curasemillas.':'Esta cuenta no tiene un ensayo asignado para la selección.'));
 }
 async function cerrarAnterior(){
   borrarInforme();if(!activo)return;
   const anterior=conectado;conectado=null;
   document.body.dataset.enVivo='no';tituloActual.hidden=true;tituloActual.textContent='';alternar.hidden=true;launch.hidden=false;
   receptor?.desconectar();receptor=null;activo=null;permisos.ocultar();
   $('tagoseed-modulos').hidden=true;launch.textContent='Ensayo en vivo';
   await anterior?.cerrar();
 }
 async function entrarHistorico(item,boton){
  const id='historico:'+item.repeticion;
  if(!admin||!cuenta||cambio||activo===id)return;
  if(!window.DalbuSeedCaptura?.puedeCambiar()){text('Guardá primero las lecturas locales que tenés abiertas.');return;}
  const dueño=cuenta,turno=++secuencia;cambio=true;boton.disabled=true;document.body.dataset.seedHistoricoPendiente='si';
  let timer,closed=false,checking=null;
  const cerrar=()=>{closed=true;clearInterval(timer);window.removeEventListener('online',verificar);document.removeEventListener('visibilitychange',visible);};
  const denegar=()=>{cerrar();if(conectado===canal){failClosed();location.reload();}};
  async function verificar(){
   if(closed||cuenta!==dueño||conectado!==canal)return false;
   if(checking)return checking;
   checking=(async()=>{try{
    const {data:list,error}=await client.rpc('dalbu_seed_historico_listar');
    if(closed||conectado!==canal)return false;
    if(error||!Array.isArray(list)||!list.some(x=>x.repeticion===item.repeticion)){denegar();return false;}
    return true;
   }catch{denegar();return false;}finally{checking=null;}})();
   return checking;
  }
  const visible=()=>{if(!document.hidden)void verificar();},canal={cerrar};
  try{
   await cerrarAnterior();if(cuenta!==dueño||turno!==secuencia)return;
   conectado=canal;
   const {data:raw,error}=await client.rpc('dalbu_seed_historico_leer',{p_repeticion:item.repeticion});
   if(error||!raw||raw.nombre!==item.nombre||!cuenta||cuenta!==dueño||conectado!==canal||turno!==secuencia)throw Error();
   receptor=window.DalbuSeedCaptura.conectarHistorico(raw,item.repeticion,verificar);
   document.body.dataset.enVivo='si';activo=id;launch.hidden=true;alternar.hidden=false;tituloActual.textContent=item.nombre;tituloActual.hidden=false;estado('Histórico · Solo lectura');
   $('tagoseed-modulos').hidden=true;permisos.ocultar();lista.replaceChildren();total.textContent='';dialog.close();text('');
   timer=setInterval(verificar,15000);window.addEventListener('online',verificar);document.addEventListener('visibilitychange',visible);void prepararInforme(item,canal,verificar);
   document.querySelector('.tabs button[aria-pressed=true]')?.focus({preventScroll:true});
  }catch{cerrar();if(conectado===canal)conectado=null;text('No se pudo consultar el registro histórico con esta cuenta.');}
  finally{delete document.body.dataset.seedHistoricoPendiente;cambio=false;boton.disabled=false;}
 }
 async function entrar(item,rol,boton){
   if(cambio||activo===item.id)return;
   if(!window.DalbuSeedCaptura?.puedeCambiar()){text('Guardá primero las lecturas locales que tenés abiertas.');return;}
   cambio=true;boton.disabled=true;
   try{
     const adapter=window.DalbuSeedCaptura;
     await cerrarAnterior();if(!cuenta)return;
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
     activo=item.id;launch.hidden=true;alternar.hidden=false;
     tituloActual.textContent=item.nombre;tituloActual.hidden=false;
     $('tagoseed-modulos').hidden=false;lista.replaceChildren();total.textContent='';
     text(item.nombre);dialog.close();if(admin)permisos.abrir(item.id);
     document.querySelector('.tabs button[aria-pressed=true]')?.focus({preventScroll:true});
   }catch{await conectado?.cerrar();conectado=null;text('No se pudo conectar al ensayo real.');}
   finally{cambio=false;boton.disabled=false;}
 }
 function actualizarAcciones(){nuevo.disabled=cargar.disabled=!admin||!productoEntrada.value||cambio;ayuda.hidden=!!productoEntrada.value;}
 productoEntrada.onchange=()=>{actualizarAcciones();if(dialog.open)void refrescar();};
 function abrirNuevo(importar){
   if(!admin||!productoEntrada.value||cambio||!cuenta)return;
   if(!window.DalbuSeedCaptura?.puedeCambiar()){text('Guardá primero las lecturas locales que tenés abiertas.');return;}
   const propietario=cuenta;
   DalbuEnsayoInicio.abrir({producto:productoEntrada.value,importar,async crear(nombre,producto,estadoInicial){
    if(!admin||cuenta!==propietario||!window.DalbuSeedCaptura?.puedeCambiar())throw Error('La sesión o los permisos cambiaron. Volvé a ingresar.');
    const {data:id,error}=await client.rpc('dalbuseed_nuevo_ensayo',{p_nombre:nombre,p_producto:producto,p_estado:estadoInicial});
    if(error){if(error.code==='23505')throw Error('Ya existe una repetición con ese nombre y curasemillas. Abrila desde la lista.');
      if(error.code==='42501')throw Error('No tenés permiso de administrador.');
      if(error.code==='PGRST202'||error.code==='42883')throw Error('La creación todavía no está habilitada en la base.');
      throw Error('No se confirmó la creación. Revisá la lista antes de volver a intentar.');
    }
    if(!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id??''))throw Error('No se confirmó el identificador. Revisá la lista.');
    try{window.parent.sessionStorage.setItem(llaveElegida,id);}catch{}
    productoEntrada.value=producto;
    await refrescar();
   },alCerrar:()=>actualizarAcciones()});
 }
 nuevo.onclick=()=>abrirNuevo(false);cargar.onclick=()=>abrirNuevo(true);
 alternar.onclick=launch.onclick;
 async function abrirElegido(){
  if($('esp-intro')?.open||cambio||(activo&&!leerElegido()))return;
  if(!dialog.open)dialog.showModal();
  await refrescar();
 }
 if(clienteDelPortal){
  $('esp-intro')?.addEventListener('close',abrirElegido);
  window.parent.addEventListener('hashchange',()=>{if(window.parent.location.hash==='#dalbuseed')void abrirElegido();});
  if(!$('esp-intro')?.open)void abrirElegido();
 }
 client.auth.onAuthStateChange((event,session)=>{
   if(event==='SIGNED_OUT'||(cuenta&&session?.user?.id!==cuenta))setTimeout(()=>{const abierto=!!activo;failClosed();if(abierto)location.reload();},0);
 });
}
