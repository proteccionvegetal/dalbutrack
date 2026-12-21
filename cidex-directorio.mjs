export function iniciarDirectorio(client){
 const $=id=>document.getElementById(id);
 const lista=$('cidex-lista'),form=$('cidex-perfil'),aviso=$('cidex-aviso');
 const campo=name=>form.elements.namedItem(name);
 let seleccionado=null, listaCargada=false, ocupado=false;
 function editar(item){
  if(ocupado||!listaCargada)return;
  seleccionado=item?.id??null;
  campo('nombre').value=item?.nombre??'';
  campo('usuario').value=item?.usuario??'';
  campo('correo').value=item?.correo??'';
  $('cidex-form-titulo').textContent=item?'Editar perfil':'Nuevo perfil';
  form.hidden=false; campo('nombre').focus();
 }
 async function cargar(){
  const {data,error}=await client.rpc('dalbu_cidex_listar_directorio');
  if(error||!Array.isArray(data)){aviso.textContent='No se pudo cargar el equipo. Recargá DalbuTrack para reintentar.';return false;}
  listaCargada=true;
  lista.replaceChildren(...data.map(p=>{
   const fila=document.createElement('li'),titulo=document.createElement('strong'),detalle=document.createElement('small'),btn=document.createElement('button');
   titulo.textContent=p.nombre;
   detalle.textContent=[p.usuario,p.correo,p.cuenta_confirmada?'Cuenta confirmada':p.correo?'Sin cuenta confirmada':'Sin correo'].filter(Boolean).join(' · ');
   btn.type='button';btn.textContent='Editar';btn.setAttribute('aria-label','Editar '+p.nombre);
   btn.onclick=()=>editar(p);fila.append(titulo,detalle,btn);return fila;
  }));
  $('cidex-nuevo').disabled=false;
  return true;
 }
 $('cidex-nuevo').onclick=()=>editar(null);
 $('cidex-cancelar').onclick=()=>{if(!ocupado){form.hidden=true;form.reset();aviso.textContent='';}};
 form.onsubmit=async e=>{
  e.preventDefault();if(ocupado||!listaCargada)return;
  const nombre=campo('nombre').value.trim(), usuario=campo('usuario').value.trim();
  if(!nombre){aviso.textContent='Escribí un nombre.';return;}
  if(usuario.toLowerCase()==='lemar'){aviso.textContent='Lemar está reservado para tu cuenta de administrador.';return;}
  ocupado=true;$('cidex-guardar').disabled=true;
  try{
   const {error}=await client.rpc('dalbu_cidex_guardar_perfil',{p_id:seleccionado,p_nombre:nombre,p_usuario:usuario,p_correo:campo('correo').value.trim()});
   if(error){aviso.textContent=error.code==='23505'?'Ese nombre de usuario ya está usado en el padrón.':'No se pudo guardar el perfil. Revisá los campos.';return;}
   form.reset();form.hidden=true;
   if(await cargar())aviso.textContent='Perfil guardado. No se otorgó acceso ni se envió correo.';
  }catch{aviso.textContent='No se pudo conectar. Volvé a abrir el panel para confirmar el estado.';}
  finally{ocupado=false;$('cidex-guardar').disabled=false;}
 };
 $('cidex-directorio').hidden=false;
 cargar().catch(()=>{aviso.textContent='No se pudo conectar con el directorio.';});
}
