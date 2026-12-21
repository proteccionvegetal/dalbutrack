import {esFoto,reducirFoto} from './foto-perfil.mjs?v=1';
export function iniciarDirectorio(client){
 const $=id=>document.getElementById(id);
 const lista=$('cidex-lista'),form=$('cidex-perfil'),aviso=$('cidex-aviso');
 const file=$('cidex-foto-file'),fotoPreview=$('cidex-foto-preview');
 const campo=name=>form.elements.namedItem(name);
 let seleccionado=null, listaCargada=false, ocupado=false, version=0;
 const pintarFoto=foto=>{if(esFoto(foto)){fotoPreview.src=foto;fotoPreview.hidden=false;}else{fotoPreview.removeAttribute('src');fotoPreview.hidden=true;}};
 function editar(item){
  if(ocupado||!listaCargada)return;
  const seq=++version;
  seleccionado=item?.id??null;
  campo('nombre').value=item?.nombre??'';
  campo('usuario').value=item?.usuario??'';
  campo('correo').value=item?.correo??'';
  $('cidex-form-titulo').textContent=item?'Editar perfil':'Nuevo perfil';
  $('cidex-foto').hidden=!seleccionado;file.value='';pintarFoto(null);
  form.hidden=false; campo('nombre').focus();
  if(seleccionado)client.rpc('dalbu_admin_foto',{p_perfil:seleccionado,p_foto:null,p_guardar:false})
   .then(r=>{if(version===seq&&!r.error)pintarFoto(r.data);}).catch(()=>{});
 }
 async function cambiarFoto(quitar){
  if(ocupado||!seleccionado||(!quitar&&!file.files?.[0]))return;
  ocupado=true;version++;const btn=$('cidex-foto-guardar');btn.disabled=true;
  try{
   const foto=quitar?null:await reducirFoto(file.files[0]);
   const r=await client.rpc('dalbu_admin_foto',{p_perfil:seleccionado,p_foto:foto,p_guardar:true});
   if(r.error)throw Error('No se pudo guardar la foto.');
   pintarFoto(r.data);file.value='';aviso.textContent=quitar?'Foto quitada.':'Foto guardada.';
  }catch(e){aviso.textContent=e instanceof Error?e.message:'No se pudo actualizar la foto.';}
  finally{ocupado=false;btn.disabled=false;}
 }
 $('cidex-foto-guardar').onclick=()=>cambiarFoto(false);
 $('cidex-foto-quitar').onclick=()=>cambiarFoto(true);
 async function cargar(){
  const {data,error}=await client.rpc('dalbu_cidex_listar_directorio');
  if(error||!Array.isArray(data)){aviso.textContent='No se pudo cargar el equipo. Recargá DalbuTrack para reintentar.';return false;}
  listaCargada=true;
  lista.replaceChildren(...data.map(p=>{
   const fila=document.createElement('li'),titulo=document.createElement('strong'),detalle=document.createElement('small'),btn=document.createElement('button');
   titulo.textContent=p.nombre;
   detalle.textContent=[p.usuario,p.correo,p.cuenta_confirmada?'Cuenta activa':p.correo?'Sin cuenta confirmada':'Sin correo'].filter(Boolean).join(' · ');
   btn.type='button';btn.textContent='Editar';btn.setAttribute('aria-label','Editar '+p.nombre);
   btn.onclick=()=>editar(p);fila.append(titulo,detalle,btn);
   return fila;
  }));
  $('cidex-nuevo').disabled=false;
  return true;
 }
 $('cidex-nuevo').onclick=()=>editar(null);
 $('cidex-cancelar').onclick=()=>{if(!ocupado){version++;form.hidden=true;form.reset();aviso.textContent='';}};
 form.onsubmit=async e=>{
  e.preventDefault();if(ocupado||!listaCargada)return;
  const nombre=campo('nombre').value.trim(), usuario=campo('usuario').value.trim();
  if(!nombre){aviso.textContent='Escribí un nombre.';return;}
  if(usuario.toLowerCase()==='lemar'){aviso.textContent='Lemar está reservado para tu cuenta de administrador.';return;}
  ocupado=true;$('cidex-guardar').disabled=true;
  try{
   const {data,error}=await client.rpc('dalbu_cidex_guardar_perfil',{p_id:seleccionado,p_nombre:nombre,p_usuario:usuario,p_correo:campo('correo').value.trim()});
   if(error){aviso.textContent=error.code==='23505'?'Ese nombre de usuario ya está usado.':'No se pudo guardar el perfil. Revisá los campos.';return;}
   version++;form.reset();form.hidden=true;
   if(await cargar())aviso.textContent='Perfil guardado. No se otorgó acceso ni se envió correo.';
  }catch{aviso.textContent='No se pudo conectar. Volvé a abrir el panel para confirmar el estado.';}
  finally{ocupado=false;$('cidex-guardar').disabled=false;}
 };
 $('cidex-directorio').hidden=false;
 cargar().catch(()=>{aviso.textContent='No se pudo conectar con el directorio.';});
}
