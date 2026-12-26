'use strict';
// Convert measured centimetres to pixels using the scene's metre scale.
function bacterRulerGeometry(heightCm, ground, scale){
 const pxPerCm=scale/100;
 return {pxPerCm,top:ground-heightCm*pxPerCm};
}
if(typeof module!=='undefined'&&module.exports)module.exports={bacterRulerGeometry};
if(typeof window!=='undefined')window.BacterInspector=api=>{
 const $=id=>document.getElementById(id),el=name=>$('sp-'+name);
 const dialog=$('specimen'),view=el('canvas'),ctx=view.getContext('2d');
 const g=api.geometry,cut=$('bacter-corte'),limit=g.BLOCKS*g.ROWS*g.PLANTS;
 const pointers=new Map(),pi=Math.PI,constrain=(x,a,b)=>Math.min(b,Math.max(a,x));
 let id=0,stage=null,model=null,metric=null,labels=true,frame=0,yaw=-.38,pitch=0,zoom=1,focus=.5;
 const names={tassel:'Panoja',blade:'Lámina',ear:'Espiga',collar:'Collar'};
 const queue=()=>{if(dialog.open&&!frame)frame=requestAnimationFrame(draw)};
 function home(){
  yaw=-.38;pitch=0;zoom=1;focus=.5;queue();
 }
 function refresh(){
  if(!dialog.open)return;
  const {block:b,row:r,plant:n,group}=g.positionByNumber(id);
  const obs=api.observedPlant(b,r,n);
  stage=obs?.stage||null;
  const base=api.stageModel(stage);
  metric=base?.seed?null:api.renderHeight(obs);
  // The detached illustration has no roof. Never use a stale measurement
  // as the height of a more recent stage.
  model=base&&{...base,height:metric===null?base.height:metric/100};
  el('title').textContent='Planta '+id;
  el('location').textContent=['B'+b,g.tag('H',r),g.tag('G',group),g.tag('P',n)].join('  ·  ');
  el('prev').disabled=id===1;el('next').disabled=id===limit;
  el('stage').textContent=base?.seed?'Semilla':stage||'Sin registro';
  el('stage-date').textContent=obs?.observedOn?api.humanDate(obs.observedOn):'';
  el('height').textContent=obs?.heightCm==null?'Sin registro':api.cmFormat.format(obs.heightCm)+' cm';
  el('height-date').textContent=obs?.heightOn?api.humanDate(obs.heightOn):'';
  el('cut').replaceChildren(...Array.from(cut.options,o=>new Option(o.textContent,o.value)));
  el('cut').value=cut.value;
  let note='';
  if(!stage)note='Falta el estadio fenológico para mostrar una planta.';
  else if(base.seed)note='Semilla sin sembrar. Ilustración de referencia.';
  else{
   note=base.name+'. ';
   if(metric!==null)note+='La vista individual respeta la altura medida. Las demás proporciones son ilustrativas.';
   else if(obs?.heightOn&&obs.heightOn<obs.observedOn)note+='La altura es anterior al estadio. El dibujo tiene escala ilustrativa.';
   else note+='Escala ilustrativa. No hay una altura positiva aplicable al estadio.';
  }
  el('explain').textContent=note;
  el('open').disabled=$('record-actions').hidden;
  view.setAttribute('aria-label','Planta '+id+' · '+el('stage').textContent+' · Altura '+el('height').textContent+'. Arrastrá para girar.');
  for(const key of ['in','out','reset','top','labels'])el(key).disabled=!stage||base.seed;
  queue();
 }
 function change(by){
  const target=g.positionByNumber(id+by);
  if(!target)return;
  id+=by;api.move(target);refresh();
 }
 el('prev').onclick=()=>change(-1);el('next').onclick=()=>change(1);
 el('open').onclick=()=>{
  const p=g.positionByNumber(id);
  dialog.close();api.open(p.block,p.row,p.plant);
 };
 el('cut').onchange=()=>{
  cut.value=el('cut').value;cut.dispatchEvent(new Event('change'));
 };
 el('top').onclick=()=>{pitch=pitch>1.54?0:pi/2;zoom=1;focus=.5;queue()};
 el('labels').onclick=()=>{labels=!labels;queue()};
 el('reset').onclick=home;
 function magnify(factor){
  zoom=constrain(zoom*factor,1,4);
  if(zoom===1)focus=.5;
  queue();
 }
 el('in').onclick=()=>magnify(1.25);el('out').onclick=()=>magnify(.8);
 view.addEventListener('wheel',e=>{
  if(!model||model.seed)return;
  e.preventDefault();magnify(Math.exp(-e.deltaY*.0015));
 },{passive:false});
 view.onpointerdown=e=>{
  if(!model||model.seed||e.button!==0)return;
  view.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 };
 view.onpointermove=e=>{
  const p=pointers.get(e.pointerId);
  if(!p)return;
  const dx=e.clientX-p.x,dy=e.clientY-p.y;
  if(pointers.size===2){
   const other=[...pointers.values()].find(q=>q!==p);
   const d=Math.hypot(p.x-other.x,p.y-other.y);
   if(d>1)magnify(Math.hypot(e.clientX-other.x,e.clientY-other.y)/d);
  }else{
   yaw+=dx*.013;
   if(zoom>1&&pitch<1.54)focus=constrain(focus+dy/(view.clientHeight*zoom*.8),.04,.96);
   else pitch=constrain(pitch+dy*.008,0,pi/2);
  }
  p.x=e.clientX;p.y=e.clientY;queue();
 };
 view.onlostpointercapture=view.onpointerup=view.onpointercancel=e=>pointers.delete(e.pointerId);
 view.onkeydown=e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')yaw+=e.key==='ArrowLeft'?-.18:.18;
  else if(e.key==='ArrowUp'||e.key==='ArrowDown')pitch=constrain(pitch+(e.key==='ArrowUp' ? .12:-.12),0,pi/2);
  else if(e.key==='+'||e.key==='=')magnify(1.25);
  else if(e.key==='-')magnify(.8);
  else if(e.key==='0')home();
  else return;
  e.preventDefault();queue();
 };
 dialog.addEventListener('close',()=>{pointers.clear();cancelAnimationFrame(frame);frame=0});
 if(window.ResizeObserver)new ResizeObserver(queue).observe(view);
 else window.addEventListener('resize',queue);

 function line(x,y,x2,y2,color){
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke();
 }
 function text(value,x,y,color='#ccdbd2',align='center',size=12){
  ctx.fillStyle=color;ctx.font='600 '+size+'px system-ui';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(value,x,y);
 }
 function ruler(w,h,ground,scale){
  // The scene scale is pixels per metre; measurements are centimetres.
  const {pxPerCm,top}=bacterRulerGeometry(metric,ground,scale),x=30;
  line(x,ground,x,top,'#c1d4c48c');
  const step=Math.pow(10,Math.floor(Math.log10(metric)));
  const unit=step*(metric/step<2 ? .5:metric/step>6?2:1);
  for(let i=0;i*unit<metric-1e-7;i++){
   const y=ground-i*unit*pxPerCm;
   if(y<15||y>h-15||y-top<23)continue;
   line(x-3,y,x+5,y,'#bacbbc');
   text(api.cmFormat.format(i*unit),x-6,y,'#bccfc6','right',10);
  }
  line(x-4,top,x+13,top,'#f0cc80');
  text(api.cmFormat.format(metric)+' cm',x-10,top-12,'#ffd993','left',12);
 }
 function annotate(points,w,h){
  const entries=Object.entries(points).filter(([,p])=>p.y>=20&&p.y<h-20&&p.x>15&&p.x<w-15);
  let previous=4;
  entries.sort((a,b)=>a[1].y-b[1].y);
  for(const [key,p] of entries){
   const right=key!=='blade'||w<440;
   const x=right?w-14:52,end=right?x-56:x+54;
   const y=Math.max(previous+23,Math.min(h-18,p.y));
   if(y>h-10)continue;
   previous=y;
   line(p.x,p.y,end,y,'#ead49ca6');
   ctx.beginPath();ctx.arc(p.x,p.y,2.6,0,2*pi);ctx.fillStyle='#ffe3a0';ctx.fill();
   text(names[key],x,y,'#f6e5be',right?'right':'left',12);
  }
 }
 function draw(){
  frame=0;if(!dialog.open)return;
  const w=view.clientWidth,h=view.clientHeight,dpr=Math.min(window.devicePixelRatio||1,2);
  if(w<2||h<2)return;
  if(view.width!==Math.round(w*dpr)||view.height!==Math.round(h*dpr)){
   view.width=Math.round(w*dpr);view.height=Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  const top=pitch>1.54;
  el('top').setAttribute('aria-pressed',String(top));
  el('labels').setAttribute('aria-pressed',String(labels));
  if(!model){
   view.dataset.motor="Sin registro";
   text('Sin registro de estadio',w/2,h/2,'#d0ded6','center',15);return;
  }
  if(model.seed){
   view.dataset.motor="Ilustracion";
   const d=Math.min(w,h)*.56;
   ctx.drawImage(api.aerialSprite('SEMILLA',false),w/2-d/2,h/2-d/2,d,d);return;
  }
  const center=model.height*focus;
  const breadth=2.25*model.reach;
  const vertical=model.height*Math.cos(pitch)+breadth*Math.sin(pitch);
  const scale=Math.min((h-72)/Math.max(.01,vertical),(w-(labels?104:52))/breadth)*zoom;
  if(scale<=0)return;
  const ground=h/2+center*scale*Math.cos(pitch);
  if(!top){
   const rx=Math.min(w*.36,model.reach*scale*.81),ry=Math.max(4,rx*.13);
   ctx.save();ctx.translate(w/2,ground);ctx.scale(rx,ry);
   const shadow=ctx.createRadialGradient(0,0,.02,0,0,1);shadow.addColorStop(0,'#000b');shadow.addColorStop(1,'#0000');
   ctx.fillStyle=shadow;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  let points;
  try{
   points=api.render()?.inspect({ctx,w,h,dpr,stage,model,scale,yaw,pitch,center});
  }catch{points=null}
  if(!points){
   const project=(x,y,z)=>{
    const p=g.rawProject(x,y-center,z,yaw,pitch);
    return {x:w/2+p.x*scale,y:h/2+p.y*scale,depth:p.depth};
   };
   api.drawMaize({model,stage,row:1,plant:1,block:1,phase:0,wx:0,wz:0,ground:project(0,0,0)},project,scale,false,ctx);
  }
  view.dataset.motor=points?'WebGL':'Canvas';
  if(metric!==null&&pitch===0&&zoom===1)ruler(w,h,ground,scale);
  if(labels&&points&&!top)annotate(points,w,h);
  if(zoom>1)text(Math.round(zoom*100)+' %',12,16,'#fff','left',11);
 }
 return {open(number){id=number;home();dialog.showModal();refresh()},refresh};
};
