(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const mod=Object.freeze({administracion:{url:'./administrar.html?v=10',name:'Administración'},'gestion-ensayos':{url:'./administrar.html?v=10&pantalla=ensayos',name:'Gestión de ensayos'},dalbuseed:{url:'./dalbuseed/',name:'DalbuSeed'},dalbucidex:{url:'../mambrincidex/simulacion-v2.html?en=dalbutrack',name:'DalbuCidex'},infectivas:{url:'./ensayo-real.html',name:'Dalbubacter'}});
 const frames=new Map(),home=$('hub-home'),section=$('hub-module'),back=$('hub-back'),login=$('hub-login'),logout=$('hub-logout'),form=$('hub-login-form');
 const correo=$('hub-email'),pass=$('hub-password'),remember=$('hub-remember'),submit=$('hub-login-submit'),notice=$('hub-auth-status');
 const remembered='dalbutrack-correo-v1',dispositivo=window.dalbuSesionDispositivo;
 const mantener=$('hub-keep-session');let privado=false,administrador=false,ocupado=false,client,sandboxLink,usuarioActivo=null;
 mantener.checked=false;
 const avisoSalida=e=>{if(privado){e.preventDefault();e.returnValue='';}};
 const admin=$('hub-admin'),gestionAcceso=$('hub-gestion-acceso');
 const adminRoutes=new Set(['administracion','gestion-ensayos']);
 let preseleccionEnsayo=null;
 function mensaje(t){notice.textContent=t;}
 try{const email=localStorage.getItem(remembered);if(email){correo.value=email;remember.checked=true;}}catch{}
 remember.onchange=()=>{if(!remember.checked)try{localStorage.removeItem(remembered);}catch{}};
 function tomarEnlace(){
  const token=location.hash.match(/^#dalbuseed:activar:([0-9a-f]{64})$/i)?.[1];
  if(token){sandboxLink=token;history.replaceState(null,'','#dalbuseed');}
 }
 tomarEnlace();
 function route(){
  const activacion=location.hash.match(/^#dalbuseed:activar:([0-9a-f]{64})$/i)?.[1];
  if(activacion){
   tomarEnlace();
   if(privado)mensaje('Cerrá sesión y volvé a abrir el enlace para activarlo con tu cuenta.');
  }
  if(!privado){gestionAcceso.hidden=true;home.hidden=true;section.hidden=true;back.hidden=true;logout.hidden=true;admin.hidden=true;login.hidden=false;return;}
  const id=location.hash.slice(1),actual=Object.hasOwn(mod,id)&&(!adminRoutes.has(id)||administrador)?mod[id]:null;
  gestionAcceso.hidden=!administrador;
  login.hidden=true;logout.hidden=false;admin.hidden=!administrador||id==='administracion';home.hidden=!!actual;section.hidden=!actual;back.hidden=!actual;
  if(actual&&!frames.has(id)){
   const frame=document.createElement('iframe');frame.title=actual.name;
   frame.src=actual.url;frames.set(id,frame);section.append(frame);
  }
  for(const [k,frame] of frames)frame.hidden=k!==id;
  document.title=actual?actual.name+' · DalbuTrack':'DalbuTrack';
 }
 function cerrar(){
  privado=false;administrador=false;preseleccionEnsayo=null;usuarioActivo=null;window.removeEventListener('beforeunload',avisoSalida);window.dalbuMiPerfil?.borrar();
  for(const f of frames.values())f.remove();frames.clear();
  pass.value='';document.title='DalbuTrack';route();
 }
 Object.defineProperty(window,'dalbuSesionParaModulo',{value:(solicitante)=>
   privado&&(solicitante===frames.get('dalbuseed')?.contentWindow||(administrador&&['administracion','gestion-ensayos'].some(r=>solicitante===frames.get(r)?.contentWindow)))?client:null});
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
  const [a,m]=await Promise.all([client.rpc('dalbuseed_es_admin'),client.from('dalbuseed_integrantes').select('ensayo_id').eq('usuario_id',user.id).limit(1)]);
  if(a.error||m.error)return null;
  return {admin:a.data===true,autoriza:a.data===true||!!m.data?.length};
 }
 async function salirAuth(){
  dispositivo.dejarMemoria();
  try{await client.auth.signOut({scope:'local'});}catch{}
  finally{dispositivo.olvidar();}
 }
 function mostrarSesion(user,admin){
  usuarioActivo=user.id;administrador=admin;privado=true;
  window.addEventListener('beforeunload',avisoSalida);window.dalbuMiPerfil?.conectar(client);mensaje('');
  if(administrador&&!location.hash)history.replaceState(null,'','#administracion');
  route();
 }
 async function restaurar(){
  if(!dispositivo.guardada()||sandboxLink||privado||ocupado)return;
  if(!navigator.onLine){mensaje('Conectate a Internet para comprobar la sesión guardada.');return;}
  ocupado=true;submit.disabled=true;mensaje('Comprobando la sesión guardada…');
  try{
   // Server authority: never use the stored SDK session as proof of identity.
   const {data,error}=await client.auth.getUser(),user=data?.user;
   if(error||!user?.id||user.is_anonymous===true){
    if(error?.name==='AuthRetryableFetchError'){mensaje('No pude comprobar la sesión guardada. Probá recargar cuando tengas conexión.');return;}
    await salirAuth();mensaje('La sesión guardada ya no es válida. Volvé a entrar.');return;
   }
   const roles=await permisosComprobados(user);
   if(!roles){mensaje('No pude verificar los permisos. Probá recargar.');return;}
   if(!roles.autoriza){await salirAuth();mensaje('Esta cuenta todavía no tiene acceso a los ensayos.');return;}
   // Sign-out from another tab, or storage blocked, during either request.
   if(!dispositivo.guardada()||!dispositivo.conservar()){mensaje('Volvé a entrar para confirmar la sesión.');return;}
   mantener.checked=true;mostrarSesion(user,roles.admin);
  }catch{mensaje('No pude comprobar la sesión guardada. Volvé a entrar o probá recargar.');}
  finally{ocupado=false;submit.disabled=false;}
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
   mostrarSesion(user,roles.admin);
  }catch{await salirAuth();mensaje('No se pudo verificar el acceso. Probá de nuevo.');}
  finally{pass.value='';ocupado=false;submit.disabled=false;}
 });
 logout.onclick=async()=>{
  if(!privado||ocupado)return;
  const pendientes=[...frames.values()].some(f=>{try{return f.contentWindow?.DalbuSeedCaptura?.puedeCambiar()===false||f.contentWindow?.dalbuPerfilSinGuardar?.()===true;}catch{return false;}});
  if(!window.confirm(pendientes?'Hay datos sin guardar. ¿Cerrar sesión igual?':'¿Querés cerrar sesión en este dispositivo?'))return;
  ocupado=true;submit.disabled=true;cerrar();mantener.checked=false;
  try{await salirAuth();mensaje('Sesión cerrada.');correo.focus();}
  finally{ocupado=false;submit.disabled=false;}
 };
 admin.onclick=()=>{location.hash='administracion';};
 back.onclick=()=>{
  if(location.hash==='#administracion'&&frames.get('administracion')?.contentWindow?.dalbuPerfilSinGuardar?.()&&!window.confirm('Hay cambios en la ficha o permisos sin guardar. ¿Volver al inicio igual?'))return;
  location.hash='';
 };window.addEventListener('hashchange',route);route();
 const install=$('hub-install'),guide=$('hub-install-help'),app=matchMedia('(display-mode: standalone)');
 let prompt,installed=false;
 const state=()=>{const yes=app.matches||navigator.standalone===true||installed;install.disabled=yes;install.textContent=yes?'Instalada':'Instalar';};
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;});
 window.addEventListener('appinstalled',()=>{prompt=undefined;installed=true;state();if(guide.open)guide.close();});
 app.addEventListener?.('change',state);state();
 install.onclick=async()=>{if(!prompt){guide.showModal();return;}const p=prompt;prompt=undefined;try{await p.prompt();if((await p.userChoice)?.outcome==='accepted'){installed=true;state();}}catch{guide.showModal();}};
 function network(){$('hub-network').textContent=navigator.onLine?'':'Sin conexión. Los ensayos en vivo necesitan Internet.';}
 window.addEventListener('online',network);window.addEventListener('online',()=>void restaurar());window.addEventListener('offline',network);network();
 if(client)void restaurar();
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./dalbutrack-sw.js',{scope:'./'}).catch(()=>{});
})();
