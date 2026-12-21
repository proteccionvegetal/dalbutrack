(() => {
'use strict';
const entry=document.getElementById('esp-entry');
const intro=document.getElementById('esp-intro');
const button=document.getElementById('esp-enter');
if(!entry||!button||typeof entry.showModal!=='function')return;

const focusApp=()=>document.querySelector('.tabs button[aria-pressed="true"]')?.focus({preventScroll:true});
function startIntro(){
 if(!intro||typeof intro.showModal!=='function'||matchMedia('(prefers-reduced-motion: reduce)').matches){focusApp();return;}
 try{intro.showModal();}catch{focusApp();return;}
 window.EspomeroFeedback?.intro();
 const stop=()=>{if(intro.open)intro.close();};
 const timer=setTimeout(stop,4900);
 intro.addEventListener('animationend',event=>{if(event.target===intro&&event.animationName==='esp-intro-fade')stop();});
 intro.addEventListener('close',()=>{clearTimeout(timer);window.EspomeroFeedback?.stopIntro();focusApp();},{once:true});
}
function fullscreenNotice(){
 const status=document.getElementById('esp-fullscreen-status');
 if(status)status.textContent='Tu navegador no activó pantalla completa. Podés usar el botón de arriba.';
}
entry.addEventListener('cancel',event=>event.preventDefault());
button.addEventListener('click',()=>{
 if(!entry.open)return;
 // Request it within the original tap, not after the animation or a promise.
 const root=document.documentElement;
 if(window.parent===window&&!document.fullscreenElement){
  try{
   const request=root.requestFullscreen||root.webkitRequestFullscreen;
   if(request)Promise.resolve(request.call(root)).catch(fullscreenNotice);
   else fullscreenNotice();
  }catch{fullscreenNotice();}
 }
 entry.close();
 startIntro();
});
try{entry.showModal();}catch{return;}
})();
