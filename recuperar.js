(() => {
'use strict';
const redirectTo='https://proteccionvegetal.github.io/dalbutrack/recuperar.html';
const $=id=>document.getElementById(id);
const request=$('solicitar'), change=$('cambiar'), msg=$('estado');
const say=text=>{msg.textContent=text;};
const unavailable='La recuperación no está disponible en este navegador por ahora.';
const generic='Si hay una cuenta registrada con ese correo, te llegará un enlace. Revisá también el correo no deseado.';
request.addEventListener('submit', event=>event.preventDefault());
change.addEventListener('submit', event=>event.preventDefault());
const strip=()=>{if(location.search||location.hash) history.replaceState(null,'',location.pathname);};
const h=()=>new URLSearchParams(location.hash.slice(1));
const recovery=h().get('type')==='recovery'&&h().has('access_token')&&h().has('refresh_token');
const incoming=Boolean(location.search||location.hash);
if(!recovery) strip();
if(window.top!==window){strip();say(unavailable);return;}
const cfg=window.DALBUTRACK_CONFIG, create=window.supabase?.createClient;
if(!create||cfg?.url!=='https://bazvxqrhyerqvpkdsutk.supabase.co'||typeof cfg.publishableKey!=='string'){strip();say(unavailable);return;}
let client;
try {
 client=create(cfg.url,cfg.publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:recovery,flowType:'implicit',storageKey:'dalbutrack-recovery-memory-v1'}});
} catch {strip();say(unavailable);return;}
let canChange=false,finished=false,working=false;
const requestMode=text=>{if(canChange||finished)return;change.hidden=true;request.hidden=false;say(text);};
if(!recovery) requestMode(incoming?'No pudimos abrir el enlace. Solicitá uno nuevo.':'Ingresá el correo de la cuenta para solicitar un enlace.');
let subscription;
try{
 const sub=client.auth.onAuthStateChange((event, session)=>{
  if(event==='PASSWORD_RECOVERY'&&session?.user?.id&&recovery&&!finished){
   strip();canChange=true;request.hidden=true;change.hidden=false;say('Elegí una contraseña nueva para tu cuenta.');
  }
  if(event==='SIGNED_OUT'&&canChange&&!finished){
   canChange=false;change.reset();requestMode('La sesión de recuperación terminó. Solicitá un nuevo enlace.');
  }
 });
 subscription=sub.data?.subscription;
 if(recovery){
  Promise.resolve(client.auth.getSession()).then(result=>{
   strip();
   if(result?.error||!result?.data?.session)requestMode('El enlace venció o ya no es válido. Solicitá uno nuevo.');
   else setTimeout(()=>{if(!canChange)requestMode('No pudimos abrir el enlace de recuperación. Solicitá uno nuevo.');},0);
  }).catch(()=>{strip();requestMode('El enlace venció o ya no es válido. Solicitá uno nuevo.');});
 }
}catch{strip();say(unavailable);return;}
request.addEventListener('submit',async()=>{
 if(working||request.hidden||canChange||finished)return;
 const input=$('correo'),button=request.querySelector('button'),email=input.value.trim();
 if(!email||!request.reportValidity())return;
 working=true;button.disabled=true;say('Procesando la solicitud…');
 try{await client.auth.resetPasswordForEmail(email,{redirectTo});}catch{}
 finally{request.reset();say(generic);button.disabled=false;working=false;}
});
change.addEventListener('submit',async()=>{
 if(working||change.hidden||!canChange||finished)return;
 const a=$('nueva'),b=$('repetir'),button=change.querySelector('button');
 if(!change.reportValidity()||a.value.length<12)return;
 if(a.value!==b.value){say('Las dos contraseñas no coinciden.');b.focus();return;}
 if(new TextEncoder().encode(a.value).length>72){say('La contraseña supera el máximo permitido. Probá con menos caracteres.');return;}
 working=true;button.disabled=true;say('Guardando la nueva contraseña…');
 try{
  const {error}=await client.auth.updateUser({password:a.value});
  if(error){say('No se pudo guardar. Probá una contraseña diferente o solicitá otro enlace.');return;}
  finished=true;canChange=false;change.hidden=true;say('Contraseña actualizada. Volvé a DalbuTrack e iniciá sesión con la nueva.');
  try{await client.auth.signOut({scope:'local'});}catch{}
  subscription?.unsubscribe();
 }catch{say('No se pudo guardar. Probá de nuevo o solicitá otro enlace.');}
 finally{change.reset();button.disabled=false;working=false;}
});
window.addEventListener('pagehide',()=>{change.reset();request.reset();});
})();
