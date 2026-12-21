// Solo el iframe que creó el gestor puede solicitar el cliente de su sesión.
window.abrirEnsayo = function abrirEnsayo(id, programa) {
 const panel = document.querySelector('#programa');
 const aviso = document.querySelector('#conexion');
 const fecha = document.querySelector('#fecha-inicio');
 const autorizar = document.querySelector('#autorizar-fecha');
 const fijar = document.querySelector('#fijar-fecha');
 const fechaActual = document.querySelector('#fecha-actual');
 const bridge = () => {
   try { return parent !== window && parent.dalbuSesionParaModulo?.(window); }
   catch { return null; }
 };
 const client = bridge();
 let user, acceso, inicio, pendiente = false, leyendo = false, version = 0;
 let baseFecha, bloqueado = true, terminado = false;
 const mensaje = text => { aviso.textContent = text; };
 const vigente = () => !terminado && client && client === bridge();
 function bloquear(text) {
   if(terminado)return;
   terminado = true; version++; panel.hidden = true;
   const volver = panel.querySelector('#dalbu-volver-al-panel');
   programa.cerrar?.(); panel.replaceChildren(); mensaje(text);
   if(volver)aviso.prepend(volver);
 }
 if (!client) { bloquear('Entrá desde DalbuTrack con una cuenta autorizada.'); return; }
 const notas=cuadernoEnsayo(id,guardar);
 function controles() {
   const listo = !bloqueado && !pendiente && navigator.onLine;
   autorizar.hidden = !acceso?.admin || inicio?.puede_fijar;
   autorizar.disabled = !listo;
   fecha.hidden = fijar.hidden = !inicio?.puede_fijar;
   fecha.disabled = !listo;
   fijar.disabled = !listo || !fecha.value || fecha.value === inicio?.fecha || baseFecha !== inicio?.revision;
   notas.controls(listo,pendiente);
   programa.controles?.(listo,acceso,inicio,pendiente);
 }
 const sucio = () => !!(pendiente || notas.dirty() || programa.sucio?.() || (inicio?.puede_fijar && fecha.value !== (inicio.fecha || '')));
 window.dalbuRealSinGuardar = sucio;
 function desconectar() {
   if(terminado)return;
   version++; bloqueado = true; controles();
   mensaje(pendiente ? 'Pendiente de confirmación. No reenvíes el cambio.' :
     sucio() ? 'Borrador sin guardar en esta pestaña. Sin conexión.' : 'Sin conexión. Vista sin actualizar.');
 }
 async function rpc(name,args) {
   const {data,error} = await client.rpc(name,args);
   if (error) throw error;
   return data;
 }
 async function consultar() {
   if (!user || !vigente() || leyendo || pendiente || document.hidden) return;
   if (!navigator.onLine) return desconectar();
   leyendo = true;
   const turno = version;
   try {
     const permisos = await rpc('dalbu_real_acceso');
     const rol = permisos?.find(r=>r.ensayo_id === id && r.ver === true);
     if (!vigente() || turno !== version) return;
     if (!rol) return bloquear('Sin permiso para consultar este ensayo.');
     const [fechas,datos,cuaderno] = await Promise.all([rpc('dalbu_real_inicio',{p_ensayo:id}),programa.leer(rpc),rpc("dalbu_real_listar",{p_ensayo:id})]);
     if (!vigente() || turno !== version) return;
     const f = fechas?.[0];
     if (!f || !Number.isInteger(f.revision) || typeof f.puede_fijar !== 'boolean') throw Error();
     if (!inicio || inicio.revision !== f.revision || inicio.puede_fijar !== f.puede_fijar) {
       fecha.value = f.fecha || ''; baseFecha = f.revision;
     }
     fechaActual.textContent = 'Inicio: '+(f.fecha || 'sin fijar')+(f.puede_fijar?' · Autorización para un guardado':'');
     inicio = f; acceso = rol;
     notas.render(cuaderno,rol);
     programa.mostrar(datos,rol,f);
     panel.hidden = false;
     if (bloqueado) mensaje('Conectado · revisión cada 5 s');
     bloqueado = false; controles();
   } catch(e) {
     if (turno !== version || !vigente()) return;
     if (e.code==='AMBIGUA') return bloquear('Hay lecturas ambiguas. Se bloqueó la edición para evitar mezclar registros.');
     if (['42501','PGRST301','PGRST302'].includes(e.code)) return bloquear('Acceso no autorizado.');
     desconectar();
   } finally { leyendo = false; }
 }
 async function guardar(nombre,args,confirmado) {
   if (!vigente() || pendiente || bloqueado || !navigator.onLine) return false;
   version++; pendiente = true; controles(); mensaje('Pendiente de confirmación…');
   let ok=false,estado;
   try {
     const result=await rpc(nombre,args);
     if (!vigente()) return false;
     if (!confirmado(result)) throw Error();
     ok=true; estado='Guardado · confirmado por el servidor';
   } catch(e) {
     estado=['23505','40001'].includes(e.code)?'Conflicto de revisión. Revisá la planilla antes de continuar.':
       e.code==='42501'?'Sin permiso para esta acción.':'Sin confirmación. Revisá la última revisión antes de reintentar.';
   } finally {
     pendiente=false;
     if (vigente()) {
       bloqueado=true; controles(); await consultar();
       if (vigente()) mensaje(estado+(bloqueado?' · Falta actualizar la vista':''));
     }
   }
   return ok;
 }
 fecha.oninput=controles;
 autorizar.onclick=()=>{if(acceso?.admin && !inicio.puede_fijar && confirm('¿Autorizar una sola edición de la fecha?'))
   void guardar('dalbu_real_autorizar_inicio',{p_ensayo:id,p_perfil:null,p_correo_confirmado:null},x=>x===true);};
 fijar.onclick=()=>{if(inicio?.puede_fijar && !fijar.disabled && fecha.reportValidity())
   void guardar('dalbu_real_fijar_inicio',{p_ensayo:id,p_fecha:fecha.value,p_revision:baseFecha},x=>x===true);};
 programa.iniciar?.({usuario:()=>user,client,guardar,consultar,vigente,mensaje,bloquear});
 client.auth.onAuthStateChange((evento,s)=>{if(evento==='SIGNED_OUT'||(user && s?.user?.id!==user))bloquear('Sesión finalizada.');});
 addEventListener('offline',desconectar);
 addEventListener('online',consultar);
 document.addEventListener('visibilitychange',consultar);
 client.auth.getUser().then(({data,error})=>{
   if(error||!data?.user?.id||data.user.is_anonymous||!vigente())return bloquear('Sesión no válida.');
   user=data.user.id;
   void consultar();
   const timer=setInterval(()=>{if(!vigente())clearInterval(timer);else void consultar();},5000);
 }).catch(()=>bloquear('No se pudo comprobar la sesión.'));
};
