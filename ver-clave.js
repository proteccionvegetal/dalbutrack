(() => {
 'use strict';
 const actualizar=(button,visible)=>{
  button.setAttribute('aria-pressed',String(visible));
  button.title=visible?'Ocultar contraseña':'Mostrar contraseña';
 };
 for(const b of document.querySelectorAll('[data-ver-clave]')){
  const input=document.getElementById(b.getAttribute('aria-controls'));
  if(!input||input.type!=='password')continue;
  const ocultar=()=>{input.type='password';actualizar(b,false);};
  b.addEventListener('click',()=>{
   const visible=input.type==='password';
   input.type=visible?'text':'password';
   actualizar(b,visible);
  });
  input.form?.addEventListener('submit',ocultar);
  input.form?.addEventListener('reset',ocultar);
  window.addEventListener('pagehide',ocultar);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)ocultar();});
 }
})();
