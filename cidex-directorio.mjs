import {esFoto,reducirFoto} from './foto-perfil.mjs?v=1';
import {prepararPermisosPerfil} from './permisos-perfil.mjs?v=1';
export function iniciarDirectorio(client){
 const $=id=>document.getElementById(id), raiz=$('admin-workspace');
 const lista=$('cidex-lista'),form=$('cidex-perfil'),aviso=$('cidex-aviso'),fotoView=$('cidex-foto-preview'),fotoFile=$('cidex-foto-file'),busca=$('cidex-buscar');
 const botones=[...raiz.querySelectorAll('[data-vista-ir]')], campo=name=>form.elements.namedItem(name);
 const permisos=prepararPermisosPerfil(client);
 let registros=[],pagina=0,seleccionado=null,editando=false,estable=null, staged, preparandoFoto=false, ocupado=false, revision=0;
 const normal=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const inicial=x=>String(x??'').trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toLocaleUpperCase('es')||'+';
 const ficha=()=>({nombre:campo('nombre').value.trim(),usuario:campo('usuario').value.trim(),correo:campo('correo').value.trim()});
 const cambio=()=>editando&&(JSON.stringify(ficha())!==estable||staged!==undefined);
 function limpiarPerfil(){editando=false;seleccionado=null;estable=null;staged=undefined;revision++;fotoFile.value='';permisos.seleccionar(null);render();}
 function navegar(v){
  if((v==='ficha'&&!editando)||(v==='permisos'&&!seleccionado))return;
  raiz.dataset.vista=v;
  botones.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.vistaIr===v)));
  $('ensayos-pane').hidden=v!=='ensayos';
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
  const rev=++revision;
  seleccionado=item??null;editando=true;
  for(const n of ['nombre','usuario','correo'])campo(n).value=item?.[n]??'';
  estable=JSON.stringify(ficha());staged=undefined;preparandoFoto=false;fotoFile.value='';
  $('perfil-titulo').textContent=item?.nombre||'Nuevo perfil';
  $('perfil-estado').textContent=item?.cuenta_confirmada?'Cuenta confirmada':item?'Sin acceso asignado':'Borrador';
  $('cidex-inicial').textContent=inicial(item?.nombre);
  $('cidex-foto-nota').textContent='Opcional · Guardá la ficha para confirmar.';
  $('cidex-ir-permisos').hidden=!item;aviso.textContent='';pintarFoto(null);
  permisos.seleccionar(seleccionado);navEstado();render();navegar('ficha');
  if(item)client.rpc('dalbu_admin_foto',{p_perfil:item.id,p_foto:null,p_guardar:false}).then(r=>{if(rev===revision&&staged===undefined&&!r.error)pintarFoto(r.data);}).catch(()=>{});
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
  registros=data; $('cidex-nuevo').disabled=false;render();
 }
 $('cidex-nuevo').onclick=()=>editar(null);
 form.onsubmit=async e=>{
  e.preventDefault();if(ocupado||preparandoFoto||!editando)return;
  const datos=ficha();if(!datos.nombre){aviso.textContent='Escribí el nombre.';return;}
  if(datos.usuario.toLowerCase()==='lemar'){aviso.textContent='Lemar está reservado para tu cuenta.';return;}
  ocupado=true;$('cidex-guardar').disabled=true;let persistido=false;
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
    pintarFoto(f.data);staged=undefined;
   }
   try{await cargar();const actual=registros.find(p=>p.id===data);if(actual){seleccionado=actual;permisos.seleccionar(actual);$('perfil-estado').textContent=actual.cuenta_confirmada?'Cuenta confirmada':'Perfil guardado';}}catch{}
   aviso.textContent='Ficha guardada.';
  }catch(e){aviso.textContent=e instanceof Error?e.message:persistido?'La ficha quedó guardada. Revisá la foto.':'No pude conectarme para guardar.';}
  finally{ocupado=false;$('cidex-guardar').disabled=false;}
 };
 $('cidex-directorio').hidden=false;raiz.hidden=false;
 cargar().catch(e=>{$('cidex-equipo-aviso').textContent=e.message;});
 return {limpiarPerfil};
}
