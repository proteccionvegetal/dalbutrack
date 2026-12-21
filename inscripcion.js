(() => {
'use strict';
const $=id=>document.getElementById(id), form=$('activar'), button=form.querySelector('button');
const cfg=window.DALBUTRACK_CONFIG;
const say=s=>{$('estado').textContent=s;};
let codigo=location.hash.match(/^#invitacion=([a-f0-9]{64})$/)?.[1], trabajando=false;
if(location.hash||location.search)history.replaceState(null,'',location.pathname);
if(window.top!==window||!codigo||cfg?.url!=='https://bazvxqrhyerqvpkdsutk.supabase.co'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(cfg?.publishableKey||'')){
 say('No hay un enlace válido. Pedile uno al administrador.');return;
}
say('La invitación personal se usa una sola vez. No la reenvíes.');form.hidden=false;
form.onsubmit=async e=>{
 e.preventDefault();if(!codigo||trabajando||!form.reportValidity())return;
 const password=$('nueva').value;
 if(password!==$('repetir').value){say('Las contraseñas no coinciden.');$('repetir').focus();return;}
 if(new TextEncoder().encode(password).length>72){say('La contraseña supera el máximo permitido.');return;}
 trabajando=true;button.disabled=true;say('Activando la cuenta…');
 try{
  const r=await fetch(cfg.url+'/functions/v1/dalbu-inscripcion',{method:'POST',cache:'no-store',credentials:'omit',
   headers:{'Content-Type':'application/json',apikey:cfg.publishableKey},body:JSON.stringify({codigo,password}),signal:AbortSignal.timeout(20000)});
  const b=await r.json();
  if(!r.ok||b?.ok!==true){
   say(typeof b?.error==='string'?b.error:'No se pudo activar.');
   return;
  }
  codigo=null;form.hidden=true;say('Tu cuenta fue activada. Entrá con '+b.usuario+' y la contraseña que elegiste. El administrador habilita tus ensayos por separado.');
 }catch{say('No pude comprobar la activación. Reintentá con el mismo enlace y contraseña.');}
 finally{form.reset();trabajando=false;button.disabled=false;}
};
window.addEventListener('pagehide',()=>form.reset());
})();
