'use strict';
// Contextual Cycles frames: selectable experimental blocks still use the original measurements and permissions.
window.BacterPrerender=function(panel,onSelection=()=>{}){
 const $=id=>document.getElementById(id),img=$('prerender-image'),choice=$('prerender-angle'),status=$('prerender-status'),hq=$('prerender-4k'),viewport=$('prerender-viewport');
 // Prototipo local aislado. No se transmite el estado de la selección científica.
 if(['localhost','127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).get('recorrido')==='1' && !$('recorrido-local')){
  const open=document.createElement('button');
  open.id='recorrido-local';open.type='button';open.textContent='Recorrido 3D';
  hq.after(open);
  open.onclick=()=>{
   const dialog=document.createElement('dialog'),close=document.createElement('button'),frame=document.createElement('iframe');
   dialog.setAttribute('aria-label','Recorrido ilustrativo del predio');
   dialog.style.cssText='width:94vw;height:90dvh;padding:8px;background:#142922;color:white;border:0;border-radius:10px';
   close.type='button';close.textContent='Volver al visor';
   frame.title='DalbuBacter · recreación 3D local';
   frame.style.cssText='display:block;width:100%;height:calc(100% - 44px);border:0;margin-top:6px';
   frame.referrerPolicy='no-referrer';
   frame.src='http://127.0.0.1:18766/viewer.html';
   close.onclick=()=>dialog.close();
   dialog.onclose=()=>{dialog.remove();open.focus()};
   dialog.append(close,frame);document.body.append(dialog);dialog.showModal();
  };
 }
 const fixed=[
 ['01-Satelital-CEV','Satelital · CEV y predio'],
 ['02-Aerea-oblicua','Aérea oblicua'],
 ['03-Desde-CEV','Desde el CEV'],
 ['04-Lateral','Lateral de los invernaderos'],
 ['05-Interior','Interior de un invernadero'],
 ['06-Parcelas','Parcelas de maíz'],
 ['07-Predio-ampliado','Predio y entorno lejano'],
 ...Array.from({length:4},(_,i)=>['B'+(i+1)+'-Detalle','B'+(i+1)+' · Vista cercana'])
 ];
 const orbit=Array.from({length:12},(_,i)=>['Orbita-'+String(i).padStart(2,'0'),'Giro '+(i*30)+'°']);
 const views=[...fixed,...orbit],baseOrbit=fixed.length,wide=6,firstBlock=7,isOrbit=i=>i>=baseOrbit;
 const urls=(i,kind)=>'referencias/prerender/'+views[i][0]+'-'+kind+'.webp?v=2';
 fixed.forEach(([_,label],i)=>choice.add(new Option(label,String(i))));choice.add(new Option('Giro 360°','orbit'));
 let active=false,index=matchMedia('(orientation: portrait) and (pointer: coarse)').matches?0:1,serial=0,loaded=-1,high=false,highPending=false,zoom=1,x=0,y=0,cover=true,panAllowed=false,autoCenter=true,nav='pan',dragging=false,orbitDelta=0,qualityTimer=0;
 const pointers=new Map(),markers=$('prerender-blocks'),cached=new Map();
 markers.addEventListener('click',e=>{const b=e.target.closest('[data-render-block]');if(b)document.querySelector('#site-legend [data-site-block="'+b.dataset.renderBlock+'"]').click()});
 markers.addEventListener('pointerdown',e=>e.stopPropagation());
 const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
 const suffix=()=>isOrbit(index)?' · Giro '+(index-baseOrbit)*30+'°':'';
 function syncControls(){
  if(!panel.isConnected)return;
  choice.value=isOrbit(index)?'orbit':String(index);
  $('nav-pan')?.setAttribute('aria-pressed',String(nav==='pan'));$('nav-rotate')?.setAttribute('aria-pressed',String(nav==='rotate'));
  viewport.classList.toggle('rotating',nav==='rotate');
 }
 function frame(){
  if(!panel.isConnected)return;
  const w=viewport.clientWidth,h=viewport.clientHeight;
  if(!img.naturalWidth||!w||!h)return;
  const base=(cover?Math.max:Math.min)(w/img.naturalWidth,h/img.naturalHeight),iw=img.naturalWidth*base,ih=img.naturalHeight*base;
  const maxX=Math.max(0,(iw*zoom-w)/2),maxY=Math.max(0,(ih*zoom-h)/2);
  if(autoCenter){if((index===0||index===wide)&&cover&&h<iw*.82)y=(index===0?.19:.14)*ih*zoom;autoCenter=false;}
  x=clamp(x,-maxX,maxX);y=clamp(y,-maxY,maxY);panAllowed=maxX>1||maxY>1;
  img.style.width=iw+'px';img.style.height=ih+'px';img.style.transform='translate(-50%, -50%) translate('+x+'px,'+y+'px) scale('+zoom+')';
  // Orthographic centres/extents: near (-4.5,9.5), 100m; far (-18,21), 218m. Approximate layout only.
  const map=index===0?[54.5,40.5,100]:index===wide?[127,88,218]:null;
  markers.hidden=!map||img.dataset.ready!=='true'||5.9/map[2]*iw*zoom<28;
  if(!markers.hidden)for(const b of markers.querySelectorAll('button')){
   const i=Number(b.dataset.renderBlock)-1,u=((i-1.5)*5.9+map[0])/map[2],v=(-9.5+map[1])/map[2];
   const px=w/2+x+(u-.5)*iw*zoom,py=h/2+y+(v-.5)*ih*zoom;
   b.style.left=px+'px';b.style.top=py+'px';b.hidden=px<15||px>w-15||py<15||py>h-15;
  }
  $('zoom-level').textContent=Math.round((index===wide?zoom/2.18:zoom)*100)+' %';viewport.classList.toggle('zoomed',panAllowed);$('prerender-fit').textContent=cover?'Completa':'Llenar';
 }
 function read(src){
  if(cached.has(src)){const item=cached.get(src);cached.delete(src);cached.set(src,item);return item}
  const promise=new Promise((resolve,reject)=>{const item=new Image();item.decoding='async';item.onload=()=>resolve(item);item.onerror=reject;item.src=src;});
  cached.set(src,promise);promise.catch(()=>cached.delete(src));while(cached.size>6)cached.delete(cached.keys().next().value);return promise;
 }
 function ready(item,quality){
  img.src=item.src;img.alt=views[index][1]+' · Recreación prerenderizada';img.dataset.ready='true';
  img.dataset.quality=quality;status.textContent=(quality==='4k'?'4K':'Vista optimizada')+suffix()+' · Recreación ilustrativa';hq.disabled=quality==='4k';
  img.onload=()=>{if(quality==='movil'&&!isOrbit(index))autoCenter=true;frame()};frame();
 }
 async function quality(){
  if(!active||high||highPending||loaded!==index||img.dataset.ready!=='true'||dragging)return;
  const turn=serial;highPending=true;hq.disabled=true;status.textContent='Cargando 4K…';
  try{const item=await read(urls(index,'4k'));if(!active||serial!==turn)return;high=true;ready(item,'4k')}
  catch{if(serial===turn&&active){status.textContent='Vista optimizada'+suffix()+' · Recreación ilustrativa';hq.disabled=false}}
  finally{if(serial===turn)highPending=false}
 }
 function scheduleQuality(){
  clearTimeout(qualityTimer);if(!active||dragging)return;
  if((viewport.clientWidth>=900&&navigator.connection?.saveData!==true)||zoom>1.35)qualityTimer=setTimeout(quality,340);
 }
 function orbitStep(step){const n=isOrbit(index)?index-baseOrbit:0;return baseOrbit+(n+step+orbit.length)%orbit.length}
 async function load(){
  if(!active||!panel.isConnected||!viewport.clientWidth||!viewport.clientHeight||loaded===index)return;
  const turn=++serial,i=index;loaded=index;high=false;highPending=false;hq.disabled=true;
  img.dataset.ready='false';markers.hidden=true;status.textContent='Cargando vista…';
  try{
   const item=await read(urls(i,'movil'));if(!active||serial!==turn)return;
   ready(item,'movil');scheduleQuality();
   if(isOrbit(i)&&navigator.connection?.saveData!==true){read(urls(orbitStep(1),'movil')).catch(()=>{});read(urls(orbitStep(-1),'movil')).catch(()=>{})}
  }catch{if(serial===turn){loaded=-1;status.textContent='No se pudo cargar la vista. Elegí otra o pasá a 3D.'}}
 }
 function choose(i,opts={}){
  clearTimeout(qualityTimer);i=clamp(Number(i)||0,0,views.length-1);if(i===index&&loaded===i)return;
  index=i;
  if(opts.notify)onSelection(index>=firstBlock&&index<baseOrbit?index-firstBlock+1:0,index);
  if(!opts.keepZoom){zoom=opts.zoom||1;x=y=0;autoCenter=true;}
  nav=isOrbit(i)?'rotate':'pan';syncControls();loaded=-1;++serial;frame();load();
 }
 function step(by){if(isOrbit(index))choose(orbitStep(by),{keepZoom:true});else choose((index+by+fixed.length)%fixed.length,{notify:true})}
 function show(){active=true;panel.hidden=false;syncControls();load()}
 function hide(){active=false;panel.hidden=true;loaded=-1;high=false;highPending=false;++serial;pointers.clear();clearTimeout(qualityTimer)}
 function magnify(f,anchor){
  const old=zoom,next=clamp(old*f,.45,12);
  if(index===0&&next<.73){choose(wide,{zoom:Math.min(2,next*2.18),notify:true});return}
  if(index===wide&&next>2.4){choose(0,{zoom:next/2.18,notify:true});return}
  if(index>=firstBlock&&index<baseOrbit&&next<.72){choose(1,{zoom:1,notify:true});return}
  zoom=next;
  if(anchor){const rect=viewport.getBoundingClientRect(),ax=anchor.x-rect.left-rect.width/2,ay=anchor.y-rect.top-rect.height/2;x=ax+(x-ax)*zoom/old;y=ay+(y-ay)*zoom/old;}
  frame();if(zoom>1.35)quality();
 }
 function reset(){zoom=1;x=y=0;autoCenter=true;frame()}
 function setNav(mode){nav=mode;if(mode==='rotate'&&!isOrbit(index))choose(baseOrbit,{notify:true});syncControls()}
 choice.onchange=()=>choice.value==='orbit'?choose(baseOrbit,{notify:true}):choose(Number(choice.value),{notify:true});
 $('prerender-prev').onclick=()=>step(-1);$('prerender-next').onclick=()=>step(1);hq.onclick=quality;$('prerender-fit').onclick=()=>{cover=!cover;reset()};
 viewport.addEventListener('wheel',e=>{if(!active)return;e.preventDefault();magnify(Math.exp(-e.deltaY*.0015),{x:e.clientX,y:e.clientY})},{passive:false});
 viewport.addEventListener('pointerdown',e=>{if(e.button!==0)return;viewport.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,start:e.clientX,wasPinch:pointers.size>0});if(pointers.size>1)for(const p of pointers.values())p.wasPinch=true;dragging=true;clearTimeout(qualityTimer);orbitDelta=0});
 viewport.addEventListener('pointermove',e=>{const p=pointers.get(e.pointerId);if(!p)return;
  if(pointers.size===2){const q=[...pointers.values()].find(q=>q!==p),d=Math.hypot(p.x-q.x,p.y-q.y),n=Math.hypot(e.clientX-q.x,e.clientY-q.y);if(d>1)magnify(n/d,{x:(e.clientX+q.x)/2,y:(e.clientY+q.y)/2})}
  else if(nav==='rotate'){orbitDelta+=e.clientX-p.x;const delta=Math.trunc(orbitDelta/35);if(delta){orbitDelta-=delta*35;choose(orbitStep(-delta),{keepZoom:true})}}
  else if(panAllowed){x+=e.clientX-p.x;y+=e.clientY-p.y;frame()}
  p.x=e.clientX;p.y=e.clientY;
 });
 function release(e){const p=pointers.get(e.pointerId);pointers.delete(e.pointerId);if(p&&!p.wasPinch&&!panAllowed&&nav==='pan'&&e.type==='pointerup'&&Math.abs(e.clientX-p.start)>48)step(e.clientX<p.start?1:-1);if(!pointers.size){dragging=false;scheduleQuality();}}
 viewport.addEventListener('pointerup',release);viewport.addEventListener('pointercancel',release);
 viewport.addEventListener('keydown',e=>{if(e.key==='ArrowRight'){step(1);e.preventDefault()}else if(e.key==='ArrowLeft'){step(-1);e.preventDefault()}else if(e.key==='+'||e.key==='='){magnify(1.2);e.preventDefault()}else if(e.key==='-'){magnify(1/1.2);e.preventDefault()}});
 new ResizeObserver(()=>{if(active){frame();load()}}).observe(viewport);
 return {show,hide,choose,magnify,reset,setNav,block:b=>choose(firstBlock+b-1),group:()=>choose(1,{zoom:1.28})};
};
