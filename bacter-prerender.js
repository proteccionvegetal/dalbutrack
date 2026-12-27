'use strict';
// Contextual Blender renders only: measurements and picking remain in the scientific viewer.
window.BacterPrerender=function(panel){
 const $=id=>document.getElementById(id),img=$('prerender-image'),choice=$('prerender-angle'),status=$('prerender-status'),hq=$('prerender-4k'),viewport=$('prerender-viewport');
 const views=[
 ['01-Satelital-CEV','Satelital · CEV y predio'],
 ['02-Aerea-oblicua','Aérea oblicua'],
 ['03-Desde-CEV','Desde el CEV'],
 ['04-Lateral','Lateral de los invernaderos'],
 ['05-Interior','Interior de un invernadero'],
 ['06-Parcelas','Parcelas de maíz']
 ];
 const urls=(i,kind)=>'referencias/prerender/'+views[i][0]+'-'+kind+'.webp?v=1';
 views.forEach(([_,label],i)=>choice.add(new Option(label,String(i))));
 let active=false,index=matchMedia('(orientation: portrait) and (pointer: coarse)').matches?0:1,serial=0,loaded=-1,high=false,highPending=false,zoom=1,x=0,y=0,cover=true,panAllowed=false,autoCenter=true;
 const pointers=new Map(),markers=$('prerender-blocks');
 markers.addEventListener('click',e=>{const b=e.target.closest('[data-render-block]');if(b)document.querySelector('#site-legend [data-site-block="'+b.dataset.renderBlock+'"]').click()});
 markers.addEventListener('pointerdown',e=>e.stopPropagation());
 const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
 function frame(){
  const w=viewport.clientWidth,h=viewport.clientHeight;
  if(!img.naturalWidth||!w||!h)return;
  const base=(cover?Math.max:Math.min)(w/img.naturalWidth,h/img.naturalHeight),iw=img.naturalWidth*base,ih=img.naturalHeight*base;
  const maxX=Math.max(0,(iw*zoom-w)/2),maxY=Math.max(0,(ih*zoom-h)/2);
  if(autoCenter){if(index===0&&cover&&h<iw*.82)y=.19*ih*zoom;autoCenter=false;}x=clamp(x,-maxX,maxX);y=clamp(y,-maxY,maxY);panAllowed=maxX>1||maxY>1;
  img.style.width=iw+'px';img.style.height=ih+'px';img.style.transform='translate(-50%, -50%) translate('+x+'px,'+y+'px) scale('+zoom+')';
  // Orthographic 4K camera: x=-4.5, depth=9.5, square 100 m. No observation state is inferred.
  markers.hidden=index!==0||img.dataset.ready!=='true';
  if(!markers.hidden)for(const b of markers.querySelectorAll('button')){
   const i=Number(b.dataset.renderBlock)-1,u=((i-1.5)*5.9+54.5)/100,v=(-9.5+40.5)/100;
   const px=w/2+x+(u-.5)*iw*zoom,py=h/2+y+(v-.5)*ih*zoom;
   b.style.left=px+'px';b.style.top=py+'px';b.hidden=px<15||px>w-15||py<15||py>h-15;
  }
  $('zoom-level').textContent=Math.round(zoom*100)+' %';viewport.classList.toggle('zoomed',panAllowed);$('prerender-fit').textContent=cover?'Completa':'Llenar';
 }
 function read(src){
  return new Promise((resolve,reject)=>{const item=new Image();item.decoding='async';item.onload=()=>resolve(item);item.onerror=reject;item.src=src;});
 }
 function ready(item,quality){
  img.src=item.src;img.alt=views[index][1]+' · Recreación prerenderizada';img.dataset.ready='true';
  img.dataset.quality=quality;status.textContent=quality==='4k'?'4K · Recreación ilustrativa':'Vista optimizada · Recreación ilustrativa';hq.disabled=quality==='4k';
  img.onload=()=>{if(quality==='movil')autoCenter=true;frame()};frame();
 }
 async function quality(){
  if(!active||high||highPending||loaded!==index)return;
  const turn=serial;highPending=true;hq.disabled=true;status.textContent='Cargando 4K…';
  try{const item=await read(urls(index,'4k'));if(!active||serial!==turn)return;high=true;ready(item,'4k')}
  catch{if(serial===turn&&active){status.textContent='Vista optimizada · Recreación ilustrativa';hq.disabled=false}}
  finally{if(serial===turn)highPending=false}
 }
 async function load(){
  if(!active||!viewport.clientWidth||!viewport.clientHeight||loaded===index)return;
  const turn=++serial,i=index;loaded=index;high=false;highPending=false;hq.disabled=true;
  img.dataset.ready='false';markers.hidden=true;status.textContent='Cargando vista…';
  try{
   const item=await read(urls(i,'movil'));if(!active||serial!==turn)return;
   ready(item,'movil');
   // On a large display load the selected 4K image progressively. Mobile requests it only on demand.
   if(viewport.clientWidth>=900&&navigator.connection?.saveData!==true)quality();
  }catch{if(serial===turn){loaded=-1;status.textContent='No se pudo cargar la vista. Elegí otra o pasá a 3D.'}}
 }
 function choose(i){
  i=(i+views.length)%views.length;if(i===index&&loaded===i)return;
  index=i;choice.value=String(index);zoom=1;x=y=0;autoCenter=true;loaded=-1;++serial;frame();load();
 }
 function show(){active=true;panel.hidden=false;choice.value=String(index);load()}
 function hide(){active=false;panel.hidden=true;loaded=-1;high=false;highPending=false;++serial;pointers.clear()}
 function magnify(f){zoom=clamp(zoom*f,1,4);if(zoom===1)x=y=0;frame();if(zoom>1.35)quality()}
 function reset(){zoom=1;x=y=0;autoCenter=true;frame()}
 choice.onchange=()=>choose(Number(choice.value));
 $('prerender-prev').onclick=()=>choose(index-1);$('prerender-next').onclick=()=>choose(index+1);hq.onclick=quality;$('prerender-fit').onclick=()=>{cover=!cover;reset()};
 viewport.addEventListener('wheel',e=>{if(!active)return;e.preventDefault();magnify(Math.exp(-e.deltaY*.0015))},{passive:false});
 viewport.addEventListener('pointerdown',e=>{if(e.button!==0)return;viewport.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,start:e.clientX,wasPinch:pointers.size>0});if(pointers.size>1)for(const p of pointers.values())p.wasPinch=true});
 viewport.addEventListener('pointermove',e=>{const p=pointers.get(e.pointerId);if(!p)return;
  if(pointers.size===2){const q=[...pointers.values()].find(q=>q!==p),d=Math.hypot(p.x-q.x,p.y-q.y),n=Math.hypot(e.clientX-q.x,e.clientY-q.y);if(d>1)magnify(n/d)}
  else if(panAllowed){x+=e.clientX-p.x;y+=e.clientY-p.y;frame()}
  p.x=e.clientX;p.y=e.clientY;
 });
 function release(e){const p=pointers.get(e.pointerId);pointers.delete(e.pointerId);if(p&&!p.wasPinch&&!panAllowed&&e.type==='pointerup'&&Math.abs(e.clientX-p.start)>48)choose(index+(e.clientX<p.start?1:-1))}
 viewport.addEventListener('pointerup',release);viewport.addEventListener('pointercancel',release);
 viewport.addEventListener('keydown',e=>{if(e.key==='ArrowRight'){choose(index+1);e.preventDefault()}else if(e.key==='ArrowLeft'){choose(index-1);e.preventDefault()}else if(e.key==='+'||e.key==='='){magnify(1.2);e.preventDefault()}else if(e.key==='-'){magnify(1/1.2);e.preventDefault()}});
 new ResizeObserver(()=>{if(active){frame();load()}}).observe(viewport);
 return {show,hide,choose,magnify,reset};
};
