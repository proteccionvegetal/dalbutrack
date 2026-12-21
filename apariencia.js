(() => {
 'use strict';
 const key='dalbutrack-apariencia-v1';
 const choices=new Set(['verde','azul','violeta','cobre']);
 const modes=new Set(['oscuro','claro']);
 const styles=new URL('./apariencia.css?v=2',document.currentScript.src).href;
 const color=document.getElementById('dal-apariencia-color'), modo=document.getElementById('dal-apariencia-modo');
 const list=document.getElementById('hub-module');
 const panel=document.getElementById('dal-apariencia'); const open=document.getElementById('dal-apariencia-abrir');
 if(!color||!modo||!list||!panel||!open)return;
 const read=()=>{
  try{const stored=JSON.parse(localStorage.getItem(key));return {
   color:choices.has(stored?.color)?stored.color:'verde',
   modo:modes.has(stored?.modo)?stored.modo:'oscuro'
  };}catch{return {color:'verde',modo:'oscuro'};}
 };
 let preference=read();
 const rootPrefix=new URL('./',location.href).pathname;
 const projectPrefix=rootPrefix.replace(/dalbutrack\/$/,'');
 const allowedPath=path=>path===rootPrefix+'administrar.html'?'admin':
   path===rootPrefix+'dalbuseed/'||path===rootPrefix+'dalbuseed/index.html'?'seed':
   path===rootPrefix+'ensayo-real.html'?'field':path===rootPrefix+'croquis-3d.html'?'map':
   path===projectPrefix+'mambrincidex/simulacion-v2.html'?'cidex':
   path===projectPrefix+'mambrincidex/app-simulador.html'?'cidex-sim':null;
 const apply=(doc,zone)=>{
  if(!doc?.documentElement)return;
  const root=doc.documentElement;
  root.dataset.dalLook=zone;root.dataset.dalTone=preference.modo;root.dataset.dalColor=preference.color;
 };
 const cidexDocs=new WeakSet();
 const sync=(frame)=>{
  try{
   const doc=frame.contentDocument;if(!doc?.head)return;
   const zone=allowedPath(new URL(doc.URL).pathname);if(!zone||new URL(doc.URL).origin!==location.origin)return;
   if(!doc.getElementById('dal-apariencia-estilos')){
    const link=doc.createElement('link');
    link.id='dal-apariencia-estilos';link.rel='stylesheet';link.href=styles;doc.head.append(link);
   }
   apply(doc,zone);
   if(zone==='cidex'){
    if(!cidexDocs.has(doc)){
     cidexDocs.add(doc);
     new MutationObserver(()=>scanIn(doc.body)).observe(doc.body,{childList:true});
    }
    scanIn(doc.body);
   }
  }catch{/* The hub does not require access to unrelated frames. */}
 };
 const watched=new WeakSet();
 const scanIn=node=>{
  for(const frame of node.querySelectorAll('iframe')){
   if(!watched.has(frame)){watched.add(frame);frame.addEventListener('load',()=>sync(frame));}
   sync(frame);
  }
 };
 const scan=()=>scanIn(list);
 const chips=panel.querySelector('#dal-apariencia-opciones'),nativos=panel.querySelector('.dal-apariencia-nativa');
 if(chips&&nativos){
  chips.hidden=false;nativos.hidden=true;
  for(const boton of chips.querySelectorAll('button')){
   boton.onclick=()=>{
    const c=boton.dataset.colorElegir, m=boton.dataset.modoElegir;
    if(choices.has(c)){color.value=c;color.dispatchEvent(new Event('change',{bubbles:true}));}
    else if(modes.has(m)){modo.value=m;modo.dispatchEvent(new Event('change',{bubbles:true}));}
   };
  }
 }
 const paint=()=>{
  color.value=preference.color;modo.value=preference.modo;
  if(chips)for(const b of chips.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.colorElegir===preference.color||b.dataset.modoElegir===preference.modo));
  apply(document,'hub');scan();
 };
 open.addEventListener('click',()=>panel.showModal());
 for(const control of [color,modo])control.addEventListener('change',()=>{
  if(!choices.has(color.value)||!modes.has(modo.value))return;
  preference={color:color.value,modo:modo.value};
  try{localStorage.setItem(key,JSON.stringify(preference));}catch{}
  paint();
 });
 addEventListener('storage',e=>{if(e.key===key||e.key===null){preference=read();paint();}});
 new MutationObserver(scan).observe(list,{childList:true});paint();
})();
