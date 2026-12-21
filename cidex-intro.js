(() => {
 'use strict';
 if(new URLSearchParams(location.search).get('ensayo')!=='cidex'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const journal=document.getElementById('cuaderno');
 if(!journal||window.parent===window)return;
 const watcher=new MutationObserver(revisar);
 function revisar(){
  if(journal.hidden)return;
  watcher.disconnect();
  const intro=document.createElement('div');intro.className='cidex-intro';intro.setAttribute('aria-hidden','true');
  const badge=document.createElement('img');badge.src='./dalbutrack-192.png';badge.alt='';badge.width=108;badge.height=108;
  const title=document.createElement('p');title.textContent='DalbuCidex';
  intro.append(badge,title);
  const end=()=>intro.remove();
  intro.addEventListener('animationend',e=>{if(e.target===intro)end();});
  document.body.append(intro);
  window.setTimeout(end,2000);
 }
 watcher.observe(journal,{attributes:true,attributeFilter:['hidden']});revisar();
})();
