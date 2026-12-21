(() => {
 const $=id=>document.getElementById(id);
 const mod=Object.freeze({
  dalbuseed:{url:'./dalbuseed/',name:'DalbuSeed'},
  dalbucidex:{url:'../mambrincidex/simulacion-v2.html?en=dalbutrack',name:'DalbuCidex'},
  infectivas:{url:'./ensayo-real.html',name:'Infectivas'},
 });
 const frames=new Map(), home=$('hub-home'), section=$('hub-module'), back=$('hub-back');
 function route(){
  const id=location.hash.slice(1),current=Object.hasOwn(mod,id)?mod[id]:null;
  home.hidden=!!current;section.hidden=!current;back.hidden=!current;
  if(current&&!frames.has(id)){
   const f=document.createElement('iframe');f.title=current.name;
   f.src=current.url;
   frames.set(id,f);section.append(f);
  }
  for(const [key,f] of frames) f.hidden=key!==id;
  document.title=current?current.name+' · DalbuTrack':'DalbuTrack';
 }
 back.onclick=()=>{location.hash='';};
 window.addEventListener('hashchange',route);route();
 const install=$('hub-install'),guide=$('hub-install-help'), app=matchMedia('(display-mode: standalone)');
 let prompt, installed=false;
 const state=()=>{const yes=app.matches||navigator.standalone===true||installed;install.disabled=yes;install.textContent=yes?'Instalada':'Instalar';};
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;});
 window.addEventListener('appinstalled',()=>{prompt=undefined;installed=true;state();if(guide.open)guide.close();});
 app.addEventListener?.('change',state);state();
 install.onclick=async()=>{if(!prompt){guide.showModal();return;}const p=prompt;prompt=undefined;try{await p.prompt();if((await p.userChoice)?.outcome==='accepted'){installed=true;state();}}catch{guide.showModal();}};
 function network(){$('hub-network').textContent=navigator.onLine?'':'Sin conexión. Los ensayos en vivo necesitan Internet.';}
 window.addEventListener('online',network);window.addEventListener('offline',network);network();
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./dalbutrack-sw.js',{scope:'./'}).catch(()=>{});
})();
