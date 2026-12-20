(() => {
 'use strict';
 const root=document.documentElement, storageKey='dalbutrack-current-theme';
 const preference=matchMedia('(prefers-color-scheme: dark)');
 const saved=()=>{try{return localStorage.getItem(storageKey);}catch{return null;}};
 let choice=saved();
 const apply=()=>{
  const dark=choice==='dark'||(choice!=='light'&&preference.matches);
  root.dataset.dalTheme=dark?'dark':'light';
  for(const button of document.querySelectorAll('[data-dal-theme-toggle]')){
   button.setAttribute('aria-pressed',String(dark));
   const text=button.querySelector('span');if(text)text.textContent=dark?'Modo claro':'Modo oscuro';
   button.title=dark?'Cambiar a modo claro':'Cambiar a modo oscuro';
  }
  dispatchEvent(new Event('dalbu:theme'));
 };
 document.addEventListener('click',e=>{
  if(!(e.target instanceof Element)||!e.target.closest('[data-dal-theme-toggle]'))return;
  choice=root.dataset.dalTheme==='dark'?'light':'dark';
  try{localStorage.setItem(storageKey,choice);}catch{}
  apply();
 });
 addEventListener('storage',e=>{if(e.key===storageKey||e.key===null){choice=saved();apply();}});
 if(preference.addEventListener)preference.addEventListener('change',apply);
 else preference.addListener?.(apply);
 apply();
 if(document.readyState==='loading')addEventListener('DOMContentLoaded',apply,{once:true});
})();
