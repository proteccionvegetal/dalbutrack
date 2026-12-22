(() => {
 'use strict';
 const b=document.querySelector('#cidex-mambrin-tesis');
 if(!b)return;
 let seq=0;
 const bridge=()=>{try{return parent!==window&&parent.dalbuSesionParaModulo?.(window)}catch{return null}};
 async function comprobar(){
  const ticket=++seq;
  if(document.hidden||!navigator.onLine){b.hidden=true;return;}
  try{
   const client=bridge();
   if(!client||!parent.dalbuPuedeAbrirTesis?.(window)){b.hidden=true;return;}
   const {data,error}=await client.rpc('dalbu_mambrin_listar');
   if(ticket!==seq)return;
   b.hidden=Boolean(error||!Array.isArray(data)||!data.length||client!==bridge()||!parent.dalbuPuedeAbrirTesis?.(window));
   if(!b.hidden){const strong=b.querySelector('strong');if(strong)strong.textContent=data[0]?.nombre||'Tesis MambrinCidex';}
   else{const strong=b.querySelector('strong');if(strong)strong.textContent='Tesis MambrinCidex';}
  }catch{if(ticket===seq)b.hidden=true;}
 }
 b.addEventListener('click',()=>{if(!b.hidden)parent.dalbuCambiarCidexTesis?.(window,true);});
 document.addEventListener('visibilitychange',comprobar);window.addEventListener('online',comprobar);
 window.addEventListener('offline',()=>{seq++;b.hidden=true;});
 // Check again on later permission changes, only while visible.
 comprobar();const timer=setInterval(()=>{if(!document.hidden)comprobar()},15000);
 window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
})();
