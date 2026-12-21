import {iniciarDirectorio} from './cidex-directorio.mjs?v=consola4';
import {prepararPermisos} from './dalbuseed/admin.mjs?v=sub1';
const $=id=>document.getElementById(id);
let client;
try {client=window.parent!==window?window.parent.dalbuSesionParaModulo?.(window):null;}catch{}
if(!client){$('admin-entrada').textContent='Ingresá a DalbuTrack como administrador para abrir este panel.';}
else{
 $('admin-volver').onclick=e=>{e.preventDefault();window.parent.location.hash='';};
 $('admin-abrir-planilla').onclick=e=>{
  e.preventDefault();const id=$('admin-ensayo').value;if(!id)return;
  try{window.parent.sessionStorage.setItem('dalbuseed-ensayo-elegido-v1',id);}catch{}
  window.parent.location.hash='dalbuseed';
 };
 const {data:esAdmin}=await client.rpc('dalbuseed_es_admin');
 if(esAdmin!==true)$('admin-entrada').textContent='Tu cuenta no tiene permisos de administrador.';
 else{
  const lista=$('admin-ensayo'),control=prepararPermisos(client),boton=$('admin-subdividir'),aviso=$('admin-subensayos-aviso');
  let datos=[],esquema=false,cargando=false;
  async function abrirSeleccion(){
   control.ocultar();
   lista.dispatchEvent(new Event('dal:seleccion-refresco'));
   const item=datos.find(r=>r.id===lista.value);
   boton.hidden=!esquema||!item||!!item.producto;
   if(item){await control.abrir(item.id);directorio.copiarCorreo();}
  }
  async function cargar(preferido){
   let r=await client.from('dalbuseed_ensayos').select('id,nombre,producto').order('nombre');
   esquema=!r.error;
   if(r.error?.code==='42703')r=await client.from('dalbuseed_ensayos').select('id,nombre').order('nombre');
   datos=r.data||[];
   lista.replaceChildren(...datos.map(item=>new Option(item.nombre,item.id)));
   if(preferido&&datos.some(x=>x.id===preferido))lista.value=preferido;
   $('admin-entrada').textContent=r.error||!datos.length?'Todavía no hay ensayos compartidos disponibles.':'Lemar · Administrador';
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
  const directorio=iniciarDirectorio(client,{abrirEnsayo:async id=>{if(!datos.some(x=>x.id===id))return false;lista.value=id;await abrirSeleccion();return lista.value===id;}});
  await cargar();
 }
}
