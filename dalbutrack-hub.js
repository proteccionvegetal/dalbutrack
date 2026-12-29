(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const mod=Object.freeze({administracion:{url:'./administrar.html?v=18',name:'Administración'},'gestion-ensayos':{url:'./administrar.html?v=18&pantalla=ensayos',name:'Gestión de ensayos'},dalbuseed:{url:'./dalbuseed/?v=eventos3',name:'DalbuSeed'},dalbucidex:{url:'./cidex/index.html?v=survival1',name:'DalbuCidex'},'dalbucidex-mambrin':{url:'./cidex/mambrin.html?v=survival1',name:'MambrinCidex · Tesis'},infectivas:{url:'./croquis-3d.html?v=orbita1',name:'Dalbubacter'}});
 const frames=new Map(),home=$('hub-home'),section=$('hub-module'),back=$('hub-back'),login=$('hub-login'),logout=$('hub-logout'),form=$('hub-login-form');
 const correo=$('hub-email'),pass=$('hub-password'),remember=$('hub-remember'),submit=$('hub-login-submit'),notice=$('hub-auth-status');
 const remembered='dalbutrack-correo-v1',dispositivo=window.dalbuSesionDispositivo;
 const cargando=$('hub-verificando');let verificando=false;
 const mantener=$('hub-keep-session');let privado=false,administrador=false,ocupado=false,client,sandboxLink,usuarioActivo=null;
 mantener.checked=false;
 const avisoSalida=e=>{if(privado){e.preventDefault();e.returnValue='';}};
 const admin=$('hub-admin'),gestionAcceso=$('hub-gestion-acceso');
 const cabecera=$('hub-trial-header'),volverEnsayo=$('hub-trial-back'),mast=document.querySelector('.mast');
 const ensayos=new Set(['dalbuseed','dalbucidex','dalbucidex-mambrin','infectivas']);
 const ensayoIdReal=Object.freeze({dalbucidex:'7a27b03a-ef3c-4dc9-a55e-fca8693d5541','dalbucidex-mambrin':'d3fbf7b4-53ea-42dc-a917-01de8fdd235e',infectivas:'37a34d12-fb56-437d-a3d8-ff394791bd0f'});
 const cardCidex=home.querySelector('.module.cidex');
 const puedeLegado=()=>habilitadosReales.has(ensayoIdReal.dalbucidex);
 const puedeTesis=()=>habilitadosReales.has(ensayoIdReal['dalbucidex-mambrin']);
 let habilitadosReales=new Set();
 const movil=matchMedia('(hover: none) and (pointer: coarse)');
 // Algunos Android instalados anuncian un viewport de escritorio (p. ej.
 // 1050 × 2240). Dar a los módulos el ancho lógico de un teléfono hace
 // funcionar sus breakpoints originales sin tocar datos ni controles.
 const tactil=matchMedia('(any-pointer: coarse)');
 function normalizarMarcoMovil(){
  const w=window.innerWidth,h=window.innerHeight;
  const lado=Math.min(w,h),alto=Math.max(w,h);
  const pantallaCorta=Math.min(screen.width,screen.height);
  const pantallaLarga=Math.max(screen.width,screen.height);
  const telefono=(navigator.userAgentData?.mobile===true||/Android|iPhone|iPod/i.test(navigator.userAgent)||
    ((tactil.matches||navigator.maxTouchPoints>0)&&pantallaCorta>0&&pantallaLarga/pantallaCorta>=1.65));
  const vertical=h>=w*4/3;
  const horizontal=w>h&&telefono&&alto/lado>=1.65;
  const ampliar=lado>650&&(vertical||horizontal);
  if(!ampliar){
   section.removeAttribute('data-marco-movil');
   section.style.removeProperty('--marco-escala');
   section.style.removeProperty('--marco-ancho');
   section.style.removeProperty('--marco-alto');
   return;
  }
  const escala=lado/(horizontal?400:390);
  section.dataset.marcoMovil='si';
  section.style.setProperty('--marco-escala',String(escala));
  section.style.setProperty('--marco-ancho',String(100/escala)+'%');
  section.style.setProperty('--marco-alto',String(100/escala)+'%');
 }
 normalizarMarcoMovil();
 window.addEventListener('resize',normalizarMarcoMovil);
 window.addEventListener('orientationchange',normalizarMarcoMovil);

 function pantallaCompletaMovil(){
  if(!movil.matches||document.fullscreenElement||navigator.standalone===true||matchMedia('(display-mode: fullscreen)').matches)return;
  if(document.fullscreenEnabled)void document.documentElement.requestFullscreen().catch(()=>{});
 }
 // Fullscreen in a browser tab can only be requested during a user's gesture.
 home.addEventListener('click',e=>{if(e.target.closest('.module'))pantallaCompletaMovil();},{capture:true});

 let ensayoActivo=null;
 const zonas=new Map([
  ['./dalbuseed/', ['.brand-row','']],
  ['./dalbuseed/index.html', ['.brand-row','']],
  ['./ensayo-real.html', ['.ensayo-encabezado','']],
  ['./croquis-3d.html', ['.top-inner','.top-inner .brand,.top-tools a.back']],
  ['./cidex/index.html', ['header .wrap','']]
 ].map(([url,selectores])=>[new URL(url,location.href).pathname,selectores]));
 const confirmar=$('hub-exit-trial'),notaSalida=$('hub-exit-note');
 let destinoSalida='',controlSalida=null;
 function solicitarVolver(hash='',control=volverEnsayo){
  if(!ensayoActivo||confirmar.open)return;
  let pendiente=false;
  try{pendiente=frames.get(ensayoActivo)?.contentWindow?.DalbuSeedCaptura?.puedeCambiar()===false||frames.get(ensayoActivo)?.contentWindow?.dalbuRealSinGuardar?.()===true;}catch{}
  destinoSalida=hash;controlSalida=control;confirmar.returnValue='';
  notaSalida.textContent=pendiente?'Hay cambios sin guardar en este ensayo.':'Vas a volver a Inicio de DalbuTrack.';
  confirmar.showModal();
 }
 confirmar.onclose=()=>{
  const control=controlSalida;controlSalida=null;
  if(!ensayoActivo||!privado)return;
  if(confirmar.returnValue!=='salir'){control?.focus({preventScroll:true});return;}
  if(document.fullscreenElement&&document.fullscreenElement!==document.documentElement)void document.exitFullscreen().catch(()=>{});
  const origen=ensayoActivo;ensayoActivo=null;
  // No conservar una tesis real y sus cálculos en un iframe oculto.
  if(origen==='dalbucidex-mambrin'||origen==='dalbuseed'&&(frames.get(origen)?.contentWindow?.DalbuSeedCaptura?.esHistorico?.()||frames.get(origen)?.contentWindow?.DalbuSeedResultadosActivo?.())){limpiarVolver.get(origen)?.();limpiarVolver.delete(origen);frames.get(origen)?.remove();frames.delete(origen);}
  if(location.hash!==destinoSalida)location.hash=destinoSalida;
  route();
  if(!home.hidden)(home.querySelector('a[href="#'+origen+'"]')||(origen==='dalbucidex-mambrin'?cardCidex:null))?.focus({preventScroll:true});
 };
 volverEnsayo.onclick=()=>solicitarVolver();
 function montarVolver(id,frame){
  const colocado=ok=>{frame.dataset.volverLocal=ok?'si':'no';if(ensayoActivo===id)cabecera.hidden=ok;};
  function insertar(doc){
   if(!doc||doc.location?.origin!==location.origin)return false;
   const zona=zonas.get(doc.location.pathname);
   if(!zona)return false;
   const lugar=doc.querySelector(zona[0]);
   if(!lugar)return false;
   if(doc.getElementById('dalbu-volver-al-panel'))return true;
   const b=doc.createElement('button');
   b.id='dalbu-volver-al-panel';b.type='button';b.textContent='← Volver';b.setAttribute('aria-label','Volver a Inicio');
   b.style.cssText='display:inline-flex;align-items:center;justify-content:center;min-height:44px;flex:0 0 auto;margin-inline-end:.55rem;padding:.38rem .64rem;border:1px solid currentColor;border-radius:.6rem;background:transparent;color:inherit;font:700 .84rem/1.15 system-ui;cursor:pointer;white-space:nowrap';
   b.onclick=()=>{if(ensayoActivo===id)solicitarVolver('',b);};
   lugar.prepend(b);
   if(zona[1])doc.querySelectorAll(zona[1]).forEach(x=>{x.hidden=true;x.style.setProperty('display','none','important');});
   return true;
  }
  function preparar(){
   try{colocado(insertar(frame.contentDocument));}catch{colocado(false);}
  }
  frame.addEventListener('load',preparar);
  return ()=>frame.removeEventListener('load',preparar);
 }
 const limpiarVolver=new Map();
 const adminRoutes=new Set(['administracion','gestion-ensayos']);
 let preseleccionEnsayo=null,preferirHistoricoSeed=false,preferirResultadosSeed=null;
 const hashResultados=hash=>/^#dalbuseed-resultados(?::(thiodicarb|clothianidin|tiametoxam|imidacloprid))?$/.exec(hash);
 function mensaje(t){notice.textContent=t;}
 try{const email=localStorage.getItem(remembered);if(email){correo.value=email;remember.checked=true;}}catch{}
 remember.onchange=()=>{if(!remember.checked)try{localStorage.removeItem(remembered);}catch{}};
 function tomarEnlace(){
  const token=location.hash.match(/^#dalbuseed:activar:([0-9a-f]{64})$/i)?.[1];
  if(token){sandboxLink=token;history.replaceState(null,'','#dalbuseed');}
 }
 tomarEnlace();
 function route(){
  if(ensayoActivo&&location.hash!=='#'+ensayoActivo){
   const destino=location.hash;
   history.replaceState(history.state,'','#'+ensayoActivo);
   if(destino===''||destino==='#dalbuseed-historico'||hashResultados(destino)||ensayos.has(destino.slice(1))||adminRoutes.has(destino.slice(1)))solicitarVolver(destino);
   else solicitarVolver();
   return;
  }
  const activacion=location.hash.match(/^#dalbuseed:activar:([0-9a-f]{64})$/i)?.[1];
  if(activacion){
   tomarEnlace();
   if(privado)mensaje('Cerrá sesión y volvé a abrir el enlace para activarlo con tu cuenta.');
  }
  if(!privado){mast.hidden=false;cabecera.hidden=true;gestionAcceso.hidden=true;home.hidden=true;section.hidden=true;back.hidden=true;logout.hidden=true;admin.hidden=true;login.hidden=verificando;cargando.hidden=!verificando;return;}
  cargando.hidden=true;
  let id=location.hash.slice(1);
  if(id==='dalbuseed-historico'&&administrador){preferirHistoricoSeed=true;id='dalbuseed';history.replaceState(history.state,'','#dalbuseed');}
  const resultados=hashResultados(location.hash);
  if(resultados&&administrador){
   preferirResultadosSeed=resultados[1]||'';id='dalbuseed';history.replaceState(history.state,'','#dalbuseed');
   const anterior=frames.get(id);
   if(anterior){
    let puede=false;try{puede=anterior.contentWindow?.DalbuSeedCaptura?.puedeCambiar?.()===true;}catch{}
    if(puede){limpiarVolver.get(id)?.();limpiarVolver.delete(id);anterior.remove();frames.delete(id);}
    else preferirResultadosSeed=null;
   }
  }
  // Un integrante con acceso exclusivo a la tesis sigue entrando por DalbuCidex.
  if(id==='dalbucidex'&&!puedeLegado()&&puedeTesis()){id='dalbucidex-mambrin';history.replaceState(history.state,'','#'+id);}
  const exigeReal=Object.hasOwn(ensayoIdReal,id);
  const autorizado=!exigeReal||habilitadosReales.has(ensayoIdReal[id]);
  const actual=Object.hasOwn(mod,id)&&autorizado&&(!adminRoutes.has(id)||administrador)?mod[id]:null;
  $('hub-acceso-real').textContent=(exigeReal&&!autorizado||(id==='dalbuseed-historico'||!!resultados)&&!administrador)?'Tu cuenta no tiene acceso a este ensayo. Pedile al administrador que revise tus permisos.':'';
  cardCidex.hidden=!puedeLegado()&&!puedeTesis();
  cardCidex.href=puedeLegado()?'#dalbucidex':'#dalbucidex-mambrin';
  for(const [ruta,llave] of Object.entries(ensayoIdReal)){
   if(ruta==='dalbucidex'||ruta==='dalbucidex-mambrin')continue;
   const a=home.querySelector('a[href="#'+ruta+'"]');if(a)a.hidden=!habilitadosReales.has(llave);
  }
  ensayoActivo=actual&&ensayos.has(id)?id:null;
  mast.hidden=!!ensayoActivo;
  cabecera.hidden=!ensayoActivo;
  gestionAcceso.hidden=!administrador;
  login.hidden=true;logout.hidden=false;admin.hidden=!administrador||id==='administracion';home.hidden=!!actual;section.hidden=!actual;back.hidden=!actual;
  if(actual&&!frames.has(id)){
   const frame=document.createElement('iframe');frame.title=actual.name;
   if(ensayoActivo){
    if(movil.matches)frame.setAttribute('allow',"fullscreen 'none'");
    limpiarVolver.set(id,montarVolver(id,frame));
   }
   frame.src=actual.url;frames.set(id,frame);section.append(frame);
  }
  for(const [k,frame] of frames)frame.hidden=k!==id;
  if(ensayoActivo)cabecera.hidden=frames.get(id)?.dataset.volverLocal==='si';
  document.title=actual?actual.name+' · DalbuTrack':'DalbuTrack';
 }
 function cerrar(){
  privado=false;administrador=false;preseleccionEnsayo=null;preferirHistoricoSeed=false;preferirResultadosSeed=null;usuarioActivo=null;habilitadosReales.clear();window.removeEventListener('beforeunload',avisoSalida);window.dalbuMiPerfil?.borrar();
  ensayoActivo=null;if(confirmar.open)confirmar.close();for(const limpiar of limpiarVolver.values())limpiar();limpiarVolver.clear();
  for(const f of frames.values())f.remove();frames.clear();
  pass.value='';document.title='DalbuTrack';route();
 }
 Object.defineProperty(window,'dalbuSesionParaModulo',{value:(solicitante)=>
   privado&&(solicitante===frames.get('dalbuseed')?.contentWindow||
    Object.entries(ensayoIdReal).some(([ruta,id])=>habilitadosReales.has(id)&&(ruta!=='dalbucidex-mambrin'||ensayoActivo===ruta)&&solicitante===frames.get(ruta)?.contentWindow)||
    (administrador&&['administracion','gestion-ensayos'].some(r=>solicitante===frames.get(r)?.contentWindow)))?client:null});
 Object.defineProperty(window,'dalbuTomarHistoricoSeed',{value:w=>{
  if(!privado||!administrador||ensayoActivo!=='dalbuseed'||w!==frames.get('dalbuseed')?.contentWindow)return false;
  const x=preferirHistoricoSeed;preferirHistoricoSeed=false;return x;
 }});
 Object.defineProperty(window,'dalbuTomarResultadosSeed',{value:w=>{
  if(!privado||!administrador||ensayoActivo!=='dalbuseed'||w!==frames.get('dalbuseed')?.contentWindow)return null;
  const p=preferirResultadosSeed;preferirResultadosSeed=null;return p;
 }});
 Object.defineProperty(window,'dalbuPuedeAbrirTesis',{value:solicitante=>
   privado&&ensayoActivo==='dalbucidex'&&solicitante===frames.get('dalbucidex')?.contentWindow&&puedeTesis()});
 Object.defineProperty(window,'dalbuCambiarCidexTesis',{value:(solicitante,irTesis)=>{
  if(!privado)return false;
  if(irTesis===true&&window.dalbuPuedeAbrirTesis(solicitante)){location.hash='dalbucidex-mambrin';return true;}
  if(irTesis===false&&ensayoActivo==='dalbucidex-mambrin'&&solicitante===frames.get('dalbucidex-mambrin')?.contentWindow){
   location.hash=puedeLegado()?'dalbucidex':'';
   return true;
  }
  return false;
 }});
 const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
 Object.defineProperty(window,'dalbuAbrirGestionEnsayos',{value:(solicitante,datos)=>{
  if(!privado||!administrador||solicitante!==frames.get('administracion')?.contentWindow||
   !uuid(datos?.perfil_id)||!uuid(datos.ensayo_id)||typeof datos.correo!=='string'||datos.correo.length>254||!datos.correo.includes('@'))return false;
  preseleccionEnsayo={perfil_id:datos.perfil_id,ensayo_id:datos.ensayo_id,correo:datos.correo,
   permisos:Object.fromEntries(['ver','cargar','editar','borrar','calendario'].map(k=>[k,datos[k]===true])),vence:Date.now()+45000};
  frames.get('gestion-ensayos')?.remove();frames.delete('gestion-ensayos');
  location.hash='gestion-ensayos';return true;
 }});
 Object.defineProperty(window,'dalbuTomarGestionEnsayo',{value:solicitante=>{
  if(!privado||!administrador||solicitante!==frames.get('gestion-ensayos')?.contentWindow)return null;
  const listo=preseleccionEnsayo;preseleccionEnsayo=null;return listo?.vence>Date.now()?listo:null;
 }});
 const config=window.DALBUTRACK_CONFIG;
 async function permisosComprobados(user){
  const [a,m,n]=await Promise.all([client.rpc('dalbuseed_es_admin'),client.from('dalbuseed_integrantes').select('ensayo_id').eq('usuario_id',user.id).limit(1),client.rpc('dalbu_real_acceso')]);
  if(a.error||m.error)return null;
  const ids=Object.values(ensayoIdReal);
  const reales=new Set((!n.error&&Array.isArray(n.data)?n.data:[]).filter(x=>x?.ver===true&&ids.includes(x.ensayo_id)).map(x=>x.ensayo_id));
  return {admin:a.data===true,autoriza:a.data===true||!!m.data?.length||reales.size>0,reales};
 }
 async function salirAuth(){
  dispositivo.dejarMemoria();
  try{await client.auth.signOut({scope:'local'});}catch{}
  finally{dispositivo.olvidar();}
 }
 function mostrarSesion(user,{admin,reales}){
  usuarioActivo=user.id;administrador=admin;habilitadosReales=reales;privado=true;
  window.addEventListener('beforeunload',avisoSalida);window.dalbuMiPerfil?.conectar(client);mensaje('');
  if(administrador&&!location.hash)history.replaceState(null,'','#administracion');
  route();
 }
 async function restaurar(){
  if(!dispositivo.guardada()||sandboxLink||privado||ocupado)return;
  if(!navigator.onLine){mensaje('Conectate a Internet para comprobar la sesión guardada.');return;}
  ocupado=true;verificando=true;submit.disabled=true;route();
  let reloj;
  const limite=new Promise((_,reject)=>{reloj=setTimeout(()=>reject(Error('Tiempo de espera')),12000);});
  try{
   // Server authority: never use the stored SDK session as proof of identity.
   const {data,error}=await Promise.race([client.auth.getUser(),limite]),user=data?.user;
   if(error||!user?.id||user.is_anonymous===true){
    if(error?.name==='AuthRetryableFetchError'){mensaje('No pude comprobar la sesión guardada. Probá recargar cuando tengas conexión.');return;}
    await salirAuth();mensaje('La sesión guardada ya no es válida. Volvé a entrar.');return;
   }
   const roles=await Promise.race([permisosComprobados(user),limite]);
   if(!roles){mensaje('No pude verificar los permisos. Probá recargar.');return;}
   if(!roles.autoriza){await salirAuth();mensaje('Esta cuenta todavía no tiene acceso a los ensayos.');return;}
   // Sign-out from another tab, or storage blocked, during either request.
   if(!dispositivo.guardada()||!dispositivo.conservar()){mensaje('Volvé a entrar para confirmar la sesión.');return;}
   mantener.checked=true;mostrarSesion(user,roles);
  }catch{mensaje('No pude comprobar la sesión guardada. Volvé a entrar o probá recargar.');}
  finally{clearTimeout(reloj);verificando=false;ocupado=false;submit.disabled=false;route();}
 }
 try{
  if(config?.url!=='https://bazvxqrhyerqvpkdsutk.supabase.co'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(config?.publishableKey||'')||!dispositivo)throw Error();
  client=window.supabase.createClient(config.url,config.publishableKey,{auth:{persistSession:true,storage:dispositivo.storage,autoRefreshToken:true,detectSessionInUrl:false,storageKey:dispositivo.clave}});
  client.auth.onAuthStateChange((event,session)=>{
   if(privado&&(event==='SIGNED_OUT'||(event!=='INITIAL_SESSION'&&session?.user?.id!==usuarioActivo))){
    dispositivo.olvidar();mantener.checked=false;cerrar();mensaje('La sesión terminó. Volvé a entrar.');
   }
  });
  if(!dispositivo.disponible){mantener.disabled=true;$('hub-keep-hint').textContent='Este navegador no permite guardar la sesión del dispositivo.';}
  submit.disabled=false;
 }catch{mensaje('El ingreso no está disponible por ahora.');}
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!client||ocupado||privado)return;
  if(!navigator.onLine){mensaje('Necesitás conexión para iniciar sesión.');return;}
  pantallaCompletaMovil();
  ocupado=true;submit.disabled=true;mensaje('Verificando el acceso…');
  const mail=correo.value.trim(),conservar=mantener.checked;
  try{
   if(dispositivo.guardada())await salirAuth();
   let data,error;
   if(mail.includes('@'))({data,error}=await client.auth.signInWithPassword({email:mail,password:pass.value}));
   else if(/^[a-z0-9][a-z0-9_.-]{2,39}$/i.test(mail)){
    const result=await fetch(config.url+'/functions/v1/dalbu-login',{
      method:'POST',headers:{'Content-Type':'application/json',apikey:config.publishableKey,Authorization:'Bearer '+config.publishableKey},
      body:JSON.stringify({username:mail.toLowerCase(),password:pass.value}),credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(16000)
    });
    const alias=result.ok?await result.json():null;
    if(typeof alias?.access_token!=='string'||typeof alias?.refresh_token!=='string')error=true;
    else ({data,error}=await client.auth.setSession({access_token:alias.access_token,refresh_token:alias.refresh_token}));
   }else error=true;
   pass.value='';
   const user=data?.user;
   if(error||!user?.id||user.is_anonymous===true){await salirAuth();mensaje('No pude iniciar sesión. Revisá el usuario o correo y la contraseña.');return;}
   if(sandboxLink){
    const {error:err}=await client.rpc('dalbuseed_activar_enlace',{p_token:sandboxLink});
    if(err){await salirAuth();mensaje('No pude activar el enlace con esa cuenta. Revisá el correo o pedí otro enlace.');return;}
    sandboxLink=null;
   }
   const roles=await permisosComprobados(user);
   if(!roles?.autoriza){
    await salirAuth();mensaje(roles?'Esta cuenta todavía no tiene acceso a los ensayos.':'No se pudo verificar el acceso. Probá de nuevo.');return;
   }
   try{if(remember.checked)localStorage.setItem(remembered,mail);else localStorage.removeItem(remembered);}catch{}
   if(conservar&&!dispositivo.conservar())mantener.checked=false;
   mostrarSesion(user,roles);
  }catch{await salirAuth();mensaje('No se pudo verificar el acceso. Probá de nuevo.');}
  finally{pass.value='';ocupado=false;submit.disabled=false;}
 });
 logout.onclick=async()=>{
  if(!privado||ocupado)return;
  const pendientes=[...frames.values()].some(f=>{try{return f.contentWindow?.DalbuSeedCaptura?.puedeCambiar()===false||f.contentWindow?.dalbuPerfilSinGuardar?.()===true||f.contentWindow?.dalbuRealSinGuardar?.()===true;}catch{return false;}});
  if(!window.confirm(pendientes?'Hay datos sin guardar. ¿Cerrar sesión igual?':'¿Querés cerrar sesión en este dispositivo?'))return;
  ocupado=true;submit.disabled=true;cerrar();mantener.checked=false;
  try{await salirAuth();mensaje('Sesión cerrada.');correo.focus();}
  finally{ocupado=false;submit.disabled=false;}
 };
 admin.onclick=()=>{location.hash='administracion';};
 back.onclick=()=>{
  if(location.hash==='#administracion'&&frames.get('administracion')?.contentWindow?.dalbuPerfilSinGuardar?.()&&!window.confirm('Hay cambios en la ficha o permisos sin guardar. ¿Volver al inicio igual?'))return;
  location.hash='';
 };window.addEventListener('hashchange',route);
 verificando=Boolean(client&&dispositivo.guardada()&&!sandboxLink&&navigator.onLine);route();
 const install=$('hub-install'),guide=$('hub-install-help'),app=matchMedia('(display-mode: standalone), (display-mode: fullscreen)');
 let prompt,installed=false;
 const state=()=>{const yes=(app.matches&&!document.fullscreenElement)||navigator.standalone===true||installed;install.disabled=yes;install.textContent=yes?'Instalada':'Instalar';};
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;});
 window.addEventListener('appinstalled',()=>{prompt=undefined;installed=true;state();if(guide.open)guide.close();});
 app.addEventListener?.('change',state);document.addEventListener('fullscreenchange',state);state();
 install.onclick=async()=>{if(!prompt){guide.showModal();return;}const p=prompt;prompt=undefined;try{await p.prompt();if((await p.userChoice)?.outcome==='accepted'){installed=true;state();}}catch{guide.showModal();}};
 function network(){$('hub-network').textContent=navigator.onLine?'':'Sin conexión. Los ensayos en vivo necesitan Internet.';}
 window.addEventListener('online',network);window.addEventListener('online',()=>void restaurar());window.addEventListener('offline',network);network();
 if(client)void restaurar();
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./dalbutrack-sw.js',{scope:'./'}).catch(()=>{});
})();
