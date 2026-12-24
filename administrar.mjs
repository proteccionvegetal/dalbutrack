import {iniciarDirectorio} from './cidex-directorio.mjs?v=lote1';
import {prepararPermisos} from './dalbuseed/admin.mjs?v=sub1';
const $=id=>document.getElementById(id), gestion=new URLSearchParams(location.search).get('pantalla')==='ensayos';
let client;try{client=window.parent!==window?window.parent.dalbuSesionParaModulo?.(window):null;}catch{}
const volver=()=>{window.parent.location.hash='';};
async function iniciar(){
 if(!client){$('admin-entrada').textContent='Ingresá a DalbuTrack como administrador para abrir este panel.';return;}
 const {data:esAdmin}=await client.rpc('dalbuseed_es_admin');
 if(esAdmin!==true){$('admin-entrada').textContent='Tu cuenta no tiene permisos de administrador.';return;}
 $('admin-entrada').textContent='DalbuTrack · Administrador';
 if(!gestion){
  const directorio=iniciarDirectorio(client,{abrirEnsayo:datos=>window.parent.dalbuAbrirGestionEnsayos?.(window,datos)});
  Object.defineProperty(window,'dalbuPerfilSinGuardar',{value:()=>directorio.pendiente()});
  $('admin-volver').onclick=e=>{e.preventDefault();if(!directorio.pendiente()||confirm('Hay cambios sin guardar. ¿Volver al inicio igual?'))volver();};
  return;
 }
 document.title='Gestión de ensayos · DalbuTrack';
 $('consola-titulo').textContent='Gestión de ensayos';
 $('admin-perfiles-tabs').hidden=true;
 $('admin-workspace').hidden=false;$('admin-workspace').dataset.vista='ensayos';$('admin-workspace').classList.add('solo-ensayos');$('ensayos-pane').hidden=false;
 $('admin-volver').onclick=e=>{e.preventDefault();volver();};
 const lista=$('admin-ensayo'),control=prepararPermisos(client),boton=$('admin-subdividir'),aviso=$('admin-subensayos-aviso'),cuenta=$('admin-cuenta-directorio'),form=$('dalbu-permiso');
 const propuesta=window.parent.dalbuTomarGestionEnsayo?.(window);
 let datos=[],cuentas=[],esquema=false,cargando=false,seleccion=0;
 $('admin-abrir-planilla').onclick=e=>{
  e.preventDefault();const id=lista.value;if(!id)return;
  try{window.parent.sessionStorage.setItem('dalbuseed-ensayo-elegido-v1',id);}catch{}
  window.parent.location.hash='dalbuseed';
 };
 function elegirCorreo(p){
  cuenta.value=p?.id||'';cuenta.dispatchEvent(new Event('dal:seleccion-refresco'));form.elements.email.value=p?.correo||'';
 }
 cuenta.onchange=()=>elegirCorreo(cuentas.find(p=>p.id===cuenta.value));
 form.elements.email.addEventListener('input',()=>{
  if(cuentas.find(p=>p.id===cuenta.value)?.correo!==form.elements.email.value){cuenta.value='';cuenta.dispatchEvent(new Event('dal:seleccion-refresco'));}
 });
 async function abrirSeleccion(){
  const actual=++seleccion, elegido=cuentas.find(x=>x.id===cuenta.value);
  control.ocultar();lista.dispatchEvent(new Event('dal:seleccion-refresco'));
  const item=datos.find(r=>r.id===lista.value);
  boton.hidden=!esquema||!item||!!item.producto;
  if(item){await control.abrir(item.id);if(actual===seleccion&&elegido)elegirCorreo(elegido);}
 }
 async function cargar(preferido){
  let r=await client.from('dalbuseed_ensayos').select('id,nombre,producto').order('nombre');
  esquema=!r.error;
  if(r.error?.code==='42703')r=await client.from('dalbuseed_ensayos').select('id,nombre').order('nombre');
  datos=(r.data||[]).filter(item=>!!item.producto);
  lista.replaceChildren(...datos.map(item=>new Option(item.nombre,item.id)));
  if(preferido&&datos.some(x=>x.id===preferido))lista.value=preferido;
  $('admin-entrada').textContent=r.error||!datos.length?'Todavía no hay ensayos compartidos disponibles.':'DalbuTrack · Administrador';
  $('admin-seleccion').hidden=!!r.error||!datos.length;
  await abrirSeleccion();
 }
 lista.onchange=()=>{aviso.textContent='';void abrirSeleccion();};
 boton.onclick=async()=>{
  const seleccionado=datos.find(x=>x.id===lista.value);
  if(cargando||!esquema||!seleccionado||seleccionado.producto)return;
  if(!confirm('¿Crear cuatro subensayos separados para este ensayo vacío? El acceso y calendario de cada uno serán independientes. No se trasladan lecturas ni permisos.'))return;
  cargando=true;boton.disabled=true;lista.disabled=true;
  try{
   const {data,error}=await client.rpc('dalbuseed_crear_subensayos',{p_ensayo:seleccionado.id});
   if(error||!Array.isArray(data)||data.length!==4){aviso.textContent='No se creó ningún subensayo. Un ensayo con datos previos no se puede dividir desde acá.';return;}
   await cargar(data[0].id);aviso.textContent='Se crearon cuatro subensayos sin trasladar permisos ni lecturas.';
  }catch{aviso.textContent='No se pudo confirmar la creación. Revisá la lista antes de volver a intentar.';}
  finally{lista.disabled=false;boton.disabled=false;cargando=false;}
 };
 const buscarCuentas=client.rpc('dalbu_cidex_listar_directorio').then(r=>{
  cuentas=(r.error?[]:r.data||[]).filter(x=>x.cuenta_confirmada&&x.correo);
  cuenta.replaceChildren(new Option('Elegí una cuenta confirmada',''),...cuentas.map(p=>new Option(p.nombre+' · '+p.correo,p.id)));
  $('admin-cuenta-label').hidden=!cuentas.length;
 }).catch(()=>{});
 await Promise.all([cargar(propuesta?.ensayo_id),buscarCuentas]);
 if(propuesta){
  const p=cuentas.find(x=>x.id===propuesta.perfil_id&&x.correo===propuesta.correo);
  if(p&&lista.value===propuesta.ensayo_id){
   elegirCorreo(p);
   for(const k of ['ver','cargar','editar','borrar','calendario'])form.elements[k].checked=!!propuesta.permisos?.[k];
   $('dalbu-admin-aviso').textContent='Revisá el ensayo y la cuenta. No se aplicó ningún permiso todavía.';
  }else aviso.textContent='No se reutilizó el correo porque cambió la cuenta o el ensayo no está disponible.';
 }
}
iniciar().catch(()=>{$('admin-entrada').textContent='No se pudo abrir Administración. Volvé a entrar para reintentar.';});
