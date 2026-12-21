(() => {
'use strict';
const intro=document.getElementById('esp-intro');
let autorizado=false;
try{autorizado=window.parent!==window&&!!window.parent.dalbuSesionParaModulo?.(window);}catch{}
if(!autorizado||!intro||typeof intro.showModal!=='function'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
try{intro.showModal();}catch{return;}
const stop=()=>{if(intro.open)intro.close();};
const timer=setTimeout(stop,4900);
intro.addEventListener('animationend',event=>{if(event.target===intro&&event.animationName==='esp-intro-fade')stop();});
intro.addEventListener('close',()=>clearTimeout(timer),{once:true});
})();
