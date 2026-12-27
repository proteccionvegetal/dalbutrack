'use strict';
(() => {
const botany=globalThis.BacterMaiz||(typeof require==='function'?require('./bacter-maiz.js'):null);
const WIDTH=4.2,LENGTH=8, ROWS=7, PLANTS=28, PER_GROUP=4, GROUPS=7, BLOCKS=4;
const ROW_GAP=.50, POSITION_GAP=.25;
const ROW_MARGIN=(WIDTH-(ROWS-1)*ROW_GAP)/2;
const PLANT_MARGIN=(LENGTH-(PLANTS-1)*POSITION_GAP)/2;
const INITIAL_YAW=-.45, INITIAL_PITCH=.77;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const overheadYaw=(w,h)=>w>h*1.30?-Math.PI/2:0;
const groupOf=plant=>1+Math.floor((plant-1)/PER_GROUP);
const rowX=row=>-WIDTH/2+ROW_MARGIN+(row-1)*ROW_GAP;
const plantZ=plant=>-LENGTH/2+PLANT_MARGIN+(plant-1)*POSITION_GAP;
const tag=(which,n)=>which+String(n).padStart(2,'0');
const worldRows=Array.from({length:ROWS},(_,r)=>Array.from({length:PLANTS},(_,p)=>({row:r+1,plant:p+1,group:groupOf(p+1),x:rowX(r+1),z:plantZ(p+1)}))).flat();
function sceneBlocks(selected,site=true){
  if(selected)return [{block:selected,x:0,z:0}];
  // Experimental row is the middle group; local cutaway stays centered.
  const step=5.9; // Estimated centre pitch from owner GPS screenshot; internal geometry unchanged.
  return Array.from({length:BLOCKS},(_,i)=>({block:i+1,x:(i-1.5)*step,z:site?-CONTEXT_STEP:0}));
}
// Context geometry only: the four rows are counted from the front.
const CONTEXT_STEP=9.5,CONTEXT_PLOT_ROWS=4,CONTEXT_PLOT_COLUMNS=3;
// Visual calibration from supplied satellite scale and 12 visible door marks. Not a ground survey.
const GPS_CALIBRATION=Object.freeze({pixelsPerMetre:12.3,columnPitch:5.9,rowPitch:9.5,residualPx:6.52,approximate:true});
const SITE_GAP_RATIO=.30;
const SITE={"left":-38,"right":29,"rear":-38,"front":57};
const AREA_SITE=Object.freeze({left:-35,right:14,rear:-34.5,front:6.6});
const CONTEXT_PLOTS=Object.freeze(Array.from({length:CONTEXT_PLOT_ROWS*CONTEXT_PLOT_COLUMNS},(_,i)=>{
 const row=Math.floor(i/CONTEXT_PLOT_COLUMNS),column=i%CONTEXT_PLOT_COLUMNS;
 return Object.freeze({row:row+1,column:column+1,x:-24.25+(column-1)*6.42,z:-row*CONTEXT_STEP-LENGTH/2,w:5.73,l:LENGTH,crop:'maiz',covered:false});
}));
const SITE_PATHS=Object.freeze([[-35,16,4.85,5.33],[-10.7,-9.9,-34.0,6.0],[-35.0,17.0,-33.25,-32.6],[-4.4,26,13.0,14.4]]);
const AREA_PATHS=Object.freeze(SITE_PATHS.map(p=>[Math.max(p[0],AREA_SITE.left),Math.min(p[1],AREA_SITE.right),Math.max(p[2],AREA_SITE.rear),Math.min(p[3],AREA_SITE.front)]).filter(p=>p[0]<p[1]&&p[2]<p[3]).map(p=>Object.freeze(p)));
const OTHER_TUNNELS=Object.freeze(sceneBlocks(0).flatMap((t)=>[0,-2*CONTEXT_STEP].map(z=>Object.freeze({x:t.x,z,covered:false,empty:true}))));
const CAMERAS=Object.freeze({
 perspective:{yaw:INITIAL_YAW,pitch:INITIAL_PITCH,perspective:true},
 iso:{yaw:INITIAL_YAW,pitch:INITIAL_PITCH},
 front:{yaw:0,pitch:0},rear:{yaw:Math.PI,pitch:0},
 left:{yaw:-Math.PI/2,pitch:0},right:{yaw:Math.PI/2,pitch:0}
});
function rawProject(x,y,z,yaw,pitch){
  const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.sin(pitch),d=Math.cos(pitch);
  const depth=x*b+z*a;
  return {x:x*a-z*b,y:depth*c-y*d,depth};
}
function cameraPoint(x,y,z,yaw,pitch,distance=null){
 const q=rawProject(x,y,z,yaw,pitch);
 if(distance===null)return q;
 const near=q.depth*Math.cos(pitch)+y*Math.sin(pitch);
 const k=distance/Math.max(distance*.35,distance-near);
 return {x:q.x*k,y:q.y*k,depth:near};
}
function zoomPan(pan, anchor, middle, factor){
 return {x:anchor.x-middle.x-(anchor.x-middle.x-pan.x)*factor,y:anchor.y-middle.y-(anchor.y-middle.y-pan.y)*factor};
}
function pointInPolygon(px,py,poly){
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a.y>py)!==(b.y>py)&&px<(b.x-a.x)*(py-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
}
// Heights and the roof are illustrative, not surveyed or estimated field values.
const ROOF_HEIGHT=2.51, SHOULDER_HEIGHT=1.35, ROOF_CLEARANCE=.075;
const UNRECORDED_MAIZE=Object.freeze({seed:true,leaves:0,height:.026,reach:.072,fill:'#f0ce89',stem:'#977448'});
const reproductions=[
 ['VT','Panojamiento',0,'#477b38','#305a2e',0,1],
 ['R1','Floración femenina · sedas visibles',1,'#4f863c','#355b2b',0,.88],
 ['R2','Grano ampolla',2,'#4b7c3a','#395c2a',1,.74],
 ['R3','Grano lechoso',3,'#567f39','#445f28',2,.64],
 ['R4','Grano pastoso',4,'#64813e','#5d652e',3,.55],
 ['R5','Grano dentado',5,'#848148','#746632',6,.42],
 ['R6','Madurez fisiológica',6,'#a08450','#8e713d',10,.33]
];
const STAGE_MODELS=Object.freeze(Object.fromEntries([
 ['SEMILLA',UNRECORDED_MAIZE],
 ['VE',Object.freeze({leaves:0,height:.115,reach:.095,fill:'#6f9e38',stem:'#3d6c32',name:'Emergencia'})],
 ...Array.from({length:22},(_,k)=>{const n=k+1;return ['V'+n,Object.freeze({
   leaves:n,height:.125+.084*n,reach:.11+Math.min(n,18)*.022,
   fill:n<6?'#56873c':'#40743b',stem:'#325d30',name:n===1?'Una hoja con collar visible':n+' hojas con collar visible'
 })];}),
 ...reproductions.map(([code,name,ear,fill,stem,dry,tassel])=>[code,Object.freeze({name,ear,fill,stem,dry,tassel,leaves:16,height:1.93,reach:.52})])
]));
function roofY(x){
 const ratio=Math.abs(x)/(WIDTH/2);
 return ratio>1 ? 0 : SHOULDER_HEIGHT+(ROOF_HEIGHT-SHOULDER_HEIGHT)*Math.sqrt(Math.max(0,1-ratio**2));
}
const modelCache=new Map();
function displayModel(stage,compact,heightCm=null,profiled=true){
 const base=stageModel(stage)||UNRECORDED_MAIZE;
 if(base.seed)return base;
 const label=String(stage)+':'+profiled+':'+heightCm;
 if(modelCache.has(label))return modelCache.get(label);
 const outerRow=Math.abs(rowX(1));
 const reach=Math.min(base.reach*.87,(WIDTH/2-outerRow-.10)/1.28);
 // The lower leaves may be wider than the upper canopy. Both envelopes
 // must fit even on the outer row, independently of the plant's rotation.
 const broad=roofY(outerRow+1.28*reach)-ROOF_CLEARANCE;
 const peak=profiled&&botany?Math.min(broad/botany.shoulder,roofY(outerRow+botany.tipWidth*reach)-ROOF_CLEARANCE):broad;
 const desired=heightCm===null?base.height:heightCm/100;
 const height=Math.min(Math.max(.025,desired),peak);
 const result={...base,reach,height,scaled:desired>height+.001};
 if(modelCache.size>1600)modelCache.clear();
 modelCache.set(label,result);
 return result;
}
const validPosition=(b,r,n)=>Number.isInteger(b)&&b>=1&&b<=BLOCKS&&Number.isInteger(r)&&r>=1&&r<=ROWS&&Number.isInteger(n)&&n>=1&&n<=PLANTS;
const plantNumber=(b,r,n)=>(b-1)*ROWS*PLANTS+(r-1)*PLANTS+n;
function positionByNumber(id){
 if(!Number.isInteger(id)||id<1||id>ROWS*PLANTS*BLOCKS)return null;
 const index=id-1,plant=index%PLANTS+1;
 return {block:Math.floor(index/(ROWS*PLANTS))+1,row:Math.floor(index/PLANTS)%ROWS+1,group:groupOf(plant),plant};
}
// Project the two arched ends, then take their convex silhouette. This also
// works when the ground rectangle collapses to a line in an elevation.
function tunnelHull(bp){
 const points=[];
 for(const z of [-LENGTH/2,LENGTH/2]){
  points.push(bp(-WIDTH/2,0,z),bp(WIDTH/2,0,z));
  for(let i=0;i<=32;i++){
   const angle=i*Math.PI/32;
   points.push(bp(-WIDTH/2*Math.cos(angle),SHOULDER_HEIGHT+(ROOF_HEIGHT-SHOULDER_HEIGHT)*Math.sin(angle),z));
  }
 }
 points.sort((a,b)=>a.x-b.x||a.y-b.y);
 const turn=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 function chain(ordered){
  const line=[];
  for(const p of ordered){
   while(line.length>=2&&turn(line[line.length-2],line[line.length-1],p)<=0)line.pop();
   line.push(p);
  }
  line.pop();return line;
 }
 return [...chain(points),...chain(points.reverse())];
}
const stageModel=stage=>Object.prototype.hasOwnProperty.call(STAGE_MODELS,stage)?STAGE_MODELS[stage]:null;
const normalizeStage=globalThis.DalbuStages?.normalize||(typeof require==='function'?require('./fenologia.js').normalize:v=>v);
function validDate(v){
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;
 const d=new Date(v);return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v?v:null;
}
function parseStageRows(rows){
 const map=new Map();
 if(!Array.isArray(rows))return map;
 for(const item of rows){
  if(!item||!validPosition(item.block,item.row,item.plant))continue;
  const stage=normalizeStage(item.stage),date=validDate(item.observedOn);
  const heightOn=validDate(item.heightOn??item.observedOn),h=item.heightCm;
  const id=plantNumber(item.block,item.row,item.plant);
  const rec=map.get(id)||{stage:null,heightCm:null,observedOn:null,heightOn:null};
  if(date&&stage&&(!rec.observedOn||date>rec.observedOn)){rec.stage=stage;rec.observedOn=date}
  if(heightOn&&Number.isFinite(h)&&h>=0&&h<=1000&&(!rec.heightOn||heightOn>rec.heightOn)){rec.heightCm=h;rec.heightOn=heightOn}
  if(rec.stage||rec.heightCm!==null)map.set(id,rec);
 }
 return map;
}
const BUILDINGS=Object.freeze([{"x":-21.16,"z":9.09,"w":4.7,"d":3.4,"h":2.5,"roof":"#ad7961","name":"Anexo menor (huella aproximada)","kind":"annex"},{"x":0.78,"z":20.5,"w":11.5,"d":6.8,"h":3.5,"roof":"#d8c9a7","name":"CEV (edificio frente a los invernaderos)","kind":"cev"},{"x":2.03,"z":34.92,"w":8.3,"d":18.4,"h":3.2,"roof":"#888a88","name":"Edificio longitudinal contiguo","kind":"shed"},{"x":-16.98,"z":24.28,"w":11.8,"d":9.8,"h":3.0,"roof":"#999b97","name":"Edificio lateral","kind":"shed"},{"x":-17.22,"z":40.23,"w":7.3,"d":20.0,"h":2.8,"roof":"#a69b8e","name":"Sector longitudinal lateral (huella aproximada)","kind":"shed"}]);
const GPS_TREES=Object.freeze([[5.17,11.09,7.0,3.5],[7.6,18.37,8.8,4.1],[-7.83,34.33,9.3,5.9],[-5.76,51.37,8.2,4.0],[17.64,42.55,8.8,4.8],[19.12,29.33,7.2,4.2],[19.55,53.8,9.1,4.4],[-23.47,48.19,7.4,4.8],[12.04,47.99,9.2,4.0],[25.75,33.59,7.5,4.2],[-10.96,59.23,7.0,3.2],[1.91,55.52,8,4.2]]);
const GPS_ORCHARD=Object.freeze([[17.0,-20.0],[17.0,-16.9],[17.0,-13.8],[17.0,-10.7],[17.0,-7.6],[17.0,-4.5],[17.0,-1.4],[17.0,1.7],[20.35,-20.0],[20.35,-16.9],[20.35,-13.8],[20.35,-10.7],[20.35,-7.6],[20.35,-4.5],[20.35,-1.4],[20.35,1.7],[23.7,-20.0],[23.7,-16.9],[23.7,-13.8],[23.7,-10.7],[23.7,-7.6],[23.7,-4.5],[23.7,-1.4],[23.7,1.7],[27.05,-20.0],[27.05,-16.9],[27.05,-13.8],[27.05,-10.7],[27.05,-7.6],[27.05,-4.5],[27.05,-1.4],[27.05,1.7]]);
// Reuse height only when it was observed in the current stage window.
function renderHeight(obs){
 return obs&&Number.isFinite(obs.heightCm)&&obs.heightCm>0&&(!obs.observedOn||obs.heightOn>=obs.observedOn)?obs.heightCm:null;
}
// Limit off-screen raster cost, not plant count or data, on high-DPI displays.
function renderPixelRatio(w,h,dpr,maxRatio=1.6,maxPixels=1600000){
 if(!(w>0&&h>0))return 1;
 return Math.min(Math.max(1,Number(dpr)||1),maxRatio,Math.sqrt(maxPixels/(w*h)));
}
const geometry={GPS_CALIBRATION,GPS_TREES,GPS_ORCHARD,renderPixelRatio,ROOF_CLEARANCE,positionByNumber,tunnelHull,BUILDINGS,WIDTH,LENGTH,ROWS,PLANTS,PER_GROUP,GROUPS,BLOCKS,ROW_GAP,POSITION_GAP,ROW_MARGIN,PLANT_MARGIN,groupOf,rowX,plantZ,tag,worldRows,sceneBlocks,OTHER_TUNNELS,CONTEXT_PLOTS,SITE_PATHS,AREA_PATHS,AREA_SITE,SITE_GAP_RATIO,SITE,CAMERAS,rawProject,cameraPoint,zoomPan,pointInPolygon,STAGE_MODELS,displayModel,roofY,ROOF_HEIGHT,SHOULDER_HEIGHT,overheadYaw,validPosition,plantNumber,stageModel,parseStageRows,renderHeight};
if(typeof module!=='undefined'&&module.exports)module.exports=geometry;
if(typeof document==='undefined')return;
if(new URLSearchParams(location.search).get('embed')==='1')document.body.classList.add('croquis-embedded');
const $=id=>document.getElementById(id);
const canvas=$('scene');
const ctx=canvas.getContext('2d');
const materials=ctx&&globalThis.DalbuMaterials?.create(ctx,()=>requestDraw(),WIDTH,LENGTH,ROOF_HEIGHT,SHOULDER_HEIGHT);
for(const b of document.querySelectorAll('[data-close-workspace]'))b.addEventListener('click',()=>b.closest('dialog').close());
$('view-locate').addEventListener('click',()=>{
 $('find-number').value=state.plant?plantNumber(state.block,state.row,state.plant):'';
 $('locate-dialog').showModal();
});
$('find-position').addEventListener('submit',event=>{
 event.preventDefault();
 const p=positionByNumber($('find-number').valueAsNumber);
 if(!p)return;
 select(p.block,p.row,p.group,p.plant);
 $('locate-dialog').close();
 orient('top');previewPlant(p.block,p.row,p.plant);
 canvas.focus({preventScroll:true});
});
$('locate-dialog').querySelector('#plant').addEventListener('change',e=>{if(+e.target.value)$('locate-dialog').close();});
const block=$('block'), row=$('row'), group=$('group'), plant=$('plant');
const positionKey=$('position-key'),positionInfo=$('position-info');
const guide=$('maize-guide');
function loadGuide(){
  if(!guide.open)return;
  for(const image of guide.querySelectorAll('img[data-src]:not([src])'))image.src=image.dataset.src;
}
guide?.addEventListener('toggle',loadGuide);
if(guide)loadGuide();

const state={block:0,row:0,group:0,plant:0,yaw:INITIAL_YAW,pitch:INITIAL_PITCH,zoom:1,pan:{x:0,y:0},interaction:'auto',scope:'site',perspective:true,angle:'perspective',pointers:new Map(),paused:false,moved:false,frame:0};
let cover=true,webgl,attempted=false,flight=null,previousView=null;
const photo=globalThis.BacterPrerender?.($('prerender-panel'),(b,i)=>{if(!photoMode)return;state.scope=i===5?'area':'site';select(b);});
let photoMode=!!photo;
function setPhotoMode(enabled){
 photoMode=!!enabled&&!!photo;
 canvas.hidden=photoMode;canvas.closest('.stage-card').dataset.photoMode=String(photoMode);
 $('view-render').setAttribute('aria-pressed',String(photoMode));
 $('view-render').textContent=photoMode?'Ir a 3D':'Vista realista';
 if(photoMode)photo.show();else photo?.hide();
 requestDraw();
}
$('view-render').onclick=()=>{if(photoMode){setPhotoMode(false);return;}const b=state.block;if(b){select(b);photo.block(b);}else{state.scope='site';select(0);}setPhotoMode(true);};
function initGL(){
 if(attempted)return;
 attempted=true;canvas.dataset.motor='Canvas';
 const launch=()=>{try{webgl=globalThis.bacterRenderer(geometry,requestDraw)}catch{webgl=null}canvas.dataset.motor=webgl?'WebGL':'Canvas';requestDraw();};
 if(globalThis.bacterRenderer){launch();return;}
 const scripts=['vendor/three.min.js','bacter-texturas.js?v=1','bacter-pbr-assets.js?v=1','bacter-terreno.js?v=8','bacter-webgl.js?v=10'];
 Promise.all(scripts.map(src=>new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=src;el.onload=resolve;el.onerror=reject;document.head.append(el)}))).then(launch).catch(()=>{canvas.dataset.motor='Canvas';requestDraw()});
}

let spots=[],floors=[],badges=[],recordedStages=new Map(),hoverPoint=null,tooltipSelection=false;
const infoDock=$('plant-dock');
const tooltip=document.createElement('div');tooltip.id='croquis-plant-tip';tooltip.className='croquis-plant-tip';tooltip.hidden=true;
const tooltipName=document.createElement('strong'),tooltipStage=document.createElement('span');tooltip.append(tooltipName,tooltipStage);infoDock.append(tooltip);
const dockHint=$('plant-dock-hint');
const observedPlant=(b,r,n)=>recordedStages.get(plantNumber(b,r,n))||null;
const humanDate=v=>v.split('-').reverse().join('/');
const cmFormat=new Intl.NumberFormat('es-AR',{maximumFractionDigits:2});
function stageLabel(b,r,n){
 const obs=observedPlant(b,r,n);
 const stage=obs?.stage?((obs.stage==='SEMILLA'?'Semilla registrada':obs.stage+' · '+stageModel(obs.stage).name)+(obs.observedOn?' ('+humanDate(obs.observedOn)+')':'')):
   obs?'Estadio sin registro':'Sin registro';
 if(!obs?.stage&&obs?.heightCm>0)return stage+' · '+cmFormat.format(obs.heightCm)+' cm ('+humanDate(obs.heightOn)+') · indicador de altura';
 if(obs?.stage&&renderHeight(obs)!==null&&displayModel(obs.stage,false,renderHeight(obs),!!webgl).scaled)return stage+' · '+cmFormat.format(obs.heightCm)+' cm ('+humanDate(obs.heightOn)+') · dibujo limitado por cubierta';
 return obs?.heightCm!=null?stage+' · '+cmFormat.format(obs.heightCm)+' cm'+(obs.heightOn?' ('+humanDate(obs.heightOn)+')':''):stage;
}
const recordPanel=$('record-panel');
const entryLink=$('record-entry'), recordActions=$('record-actions'), recordHint=$('record-selection'), recordOpen=$('record-individual');
const setRecordAccess=mode=>{
 const allowed=mode==='demo'||mode==='online';
 recordActions.hidden=!allowed;entryLink.hidden=allowed;
 recordPanel.dataset.mode=mode;
};
setRecordAccess('readonly');
addEventListener('dalbu:plant-mode',event=>setRecordAccess(event.detail));
recordOpen.addEventListener('click',()=>{
 if(!state.plant){
  recordHint.textContent='Elegí bloque, hilera y planta para abrir su ficha.';
  $('locate-dialog').showModal();
  const field=!state.block?block:!state.row?row:plant;field.focus();
  return;
 }
 confirmPlant(state.block,state.row,state.plant);
});
const coarsePointer=window.matchMedia('(pointer: coarse)');
const touchCard=document.createElement('aside');touchCard.id='plant-touch-info';touchCard.hidden=true;touchCard.setAttribute('aria-label','Información de la planta seleccionada');
const touchText=document.createElement('div');touchText.className='plant-touch-copy';touchText.setAttribute('aria-live','polite');
const touchTitle=document.createElement('strong'), touchStage=document.createElement('span');touchText.append(touchTitle,touchStage);
const touchOpen=document.createElement('button');touchOpen.textContent='Abrir ficha';touchOpen.type='button';
const touchDismiss=document.createElement('button');touchDismiss.type='button';touchDismiss.className='plant-touch-dismiss';touchDismiss.textContent='×';touchDismiss.setAttribute('aria-label','Ocultar información');
const inspect=document.createElement('button');
inspect.type='button';inspect.id='inspect-plant';inspect.textContent='Ver planta';
touchCard.append(touchText,inspect,touchOpen,touchDismiss);infoDock.append(touchCard);
let pickedTouch=null;
function hideTouch(){pickedTouch=null;touchCard.hidden=true;dockHint.hidden=!tooltip.hidden;}
function updateTouch(){
 if(!pickedTouch)return;
 const {b,r,n}=pickedTouch;
 if(b!==state.block||r!==state.row||n!==state.plant){hideTouch();return;}
 touchTitle.textContent='Planta '+plantNumber(b,r,n)+' · B'+b+' · '+tag('H',r)+' · '+tag('P',n);
 touchStage.textContent=stageLabel(b,r,n);
}
function previewPlant(b,r,n){
 if(!validPosition(b,r,n))return;
 pickedTouch={b,r,n};hoverPoint=null;tooltipSelection=false;hideTooltip();
 updateTouch();touchCard.hidden=false;dockHint.hidden=true;requestDraw();
}
touchOpen.addEventListener('click',()=>{if(!pickedTouch)return;const {b,r,n}=pickedTouch;confirmPlant(b,r,n);tooltipSelection=false;requestDraw();});
touchDismiss.addEventListener('click',hideTouch);
function hideTooltip(){tooltip.hidden=true;dockHint.hidden=!touchCard.hidden;canvas.classList.remove('plant-pointer');}
function showTooltip(p){
  if(!touchCard.hidden){hideTooltip();return;}
  tooltipName.textContent='Planta '+plantNumber(p.block,p.row,p.plant)+' · B'+p.block+' · '+tag('H',p.row)+' · '+tag('P',p.plant);
  tooltipStage.textContent=stageLabel(p.block,p.row,p.plant);
  tooltip.hidden=false;dockHint.hidden=true;
}
function reflectTooltip(){
  if(hoverPoint){const p=spotAt(hoverPoint);if(p){showTooltip(p,hoverPoint);canvas.classList.add('plant-pointer');return;}}
  if(tooltipSelection&&state.plant){const p=spots.find(p=>p.block===state.block&&p.row===state.row&&p.plant===state.plant);if(p){showTooltip(p,p.ground);return;}}
  hideTooltip();
}
function confirmPlant(b,r,n){
  if(!validPosition(b,r,n))return;
  hoverPoint=null;tooltipSelection=true;requestDraw();
  window.dispatchEvent(new CustomEvent('dalbu:plant-selected',{detail:{block:b,row:r,plant:n}}));
}
window.addEventListener('dalbu:plant-stages',event=>{
  recordedStages=parseStageRows(event.detail);sync();specimen?.refresh();
});
const opts=(el,max,prefix)=>{for(let n=1;n<=max;n++){const option=document.createElement('option');option.value=String(n);option.textContent=prefix==='B'?'B'+n:tag(prefix,n);el.append(option);}};
opts(block,BLOCKS,'B');opts(row,ROWS,'H');opts(group,GROUPS,'G');
function updatePlants(){
  const first=state.group?(state.group-1)*PER_GROUP+1:1,last=state.group?first+PER_GROUP-1:PLANTS;
  const current=+plant.value;
  if(plant.dataset.range===first+':'+last)return;
  plant.dataset.range=first+':'+last;
  const all=document.createElement('option');all.value='0';all.textContent='Todas las plantas';plant.replaceChildren(all);
  for(let n=first;n<=last;n++){const o=document.createElement('option');o.value=String(n);o.textContent=tag('P',n);plant.append(o);}
  plant.value=current>=first&&current<=last?String(current):'0';
}
function sync(){
  updateTouch();
  block.value=String(state.block);row.value=String(state.row);group.value=String(state.group);
  updatePlants();plant.value=String(state.plant);
  recordHint.textContent=state.plant?'Planta '+plantNumber(state.block,state.row,state.plant)+' seleccionada.':'Elegí una planta en el dibujo o con los selectores.';
  row.disabled=!state.block;group.disabled=!state.row;plant.disabled=!state.row;
  $('view-overall').setAttribute('aria-pressed',String(!state.block&&state.scope==='site'));
  $('view-area').setAttribute('aria-pressed',String(!state.block&&state.scope==='area'));
  $('view-four').setAttribute('aria-pressed',String(!state.block&&state.scope==='four'));
  $('view-top').setAttribute('aria-pressed',String(state.pitch>=Math.PI/2-.0001));
  $('stage-title').textContent=state.block?'Bloque B'+state.block:state.scope==='site'?'Predio completo':state.scope==='area'?'Área experimental':'Cuatro invernaderos';
  const count=state.block?ROWS*PLANTS:BLOCKS*ROWS*PLANTS;
  const start=state.block?(state.block-1)*ROWS*PLANTS:0;
  let staged=0;
  for(const [id,entry] of recordedStages)if(id>start&&id<=start+count&&entry.stage)staged++;
  $('db-count').textContent=staged+' / '+count+' con estadio';
  $('site-camera').value=state.angle;
  document.querySelectorAll('[data-site-block]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.siteBlock===state.block)));
  $('site-context-key').hidden=$('site-path-key').hidden=!!state.block||state.scope==='four';
  updateInteraction();
  $('zoom-level').textContent=Math.round(state.zoom*100)+' %';
  if(!state.block){positionKey.textContent='B1–B4';positionInfo.textContent='4 bloques · 784 posiciones';}
  else{
    positionKey.textContent=['B'+state.block,state.row?tag('H',state.row):'',state.group?tag('G',state.group):'',state.plant?tag('P',state.plant):''].filter(Boolean).join(' · ');
    if(state.plant)positionInfo.textContent='Planta '+plantNumber(state.block,state.row,state.plant)+' · '+stageLabel(state.block,state.row,state.plant);
    else if(state.group){const first=(state.group-1)*PER_GROUP+1;positionInfo.textContent='4 posiciones · '+tag('P',first)+' a '+tag('P',first+PER_GROUP-1);}
    else if(state.row)positionInfo.textContent='7 grupos de 4 · 28 posiciones';
    else positionInfo.textContent='7 hileras · 196 posiciones';
  }
  requestDraw();
}
function select(b,r=0,g=0,p=0){
  if(b&&(r||p)&&photoMode)setPhotoMode(false);
  hideTouch();const old=state.block;hoverPoint=null;tooltipSelection=false;hideTooltip();
  state.block=b;state.row=b?r:0;state.group=b&&r?g:0;state.plant=b&&r?p:0;
  if(old!==b){
   flight=null;
   if(b&&!old&&previousView&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const position=sceneBlocks(0,state.scope!=='four').find(t=>t.block===b);
    const origin=previousView.project(position.x,0,position.z);
    flight={start:performance.now(),origin,scale:previousView.scale};
   }
   state.zoom=1;state.pan={x:0,y:0};state.interaction='auto';}
  sync();
}
block.addEventListener('change',()=>select(+block.value));row.addEventListener('change',()=>select(state.block,+row.value));
group.addEventListener('change',()=>select(state.block,state.row,+group.value));
plant.addEventListener('change',()=>{const p=+plant.value;select(state.block,state.row,p?groupOf(p):state.group,p);if(p)previewPlant(state.block,state.row,p);});
const minZoom=.55,maxZoom=8;
function applyPan(x,y){
 const margin=Math.max(1,state.zoom)*1.05;
 state.pan={x:clamp(x,-canvas.clientWidth*margin,canvas.clientWidth*margin),y:clamp(y,-canvas.clientHeight*margin,canvas.clientHeight*margin)};
}
function autoPan(){return state.zoom>1.05||['top','left','right','front','rear'].includes(state.angle);}
function isMoving(){return state.interaction==='pan'||state.interaction==='auto'&&autoPan();}
function updateInteraction(){
 const move=isMoving();
 $('nav-pan').setAttribute('aria-pressed',String(move));
 $('nav-rotate').setAttribute('aria-pressed',String(!move));
 canvas.classList.toggle('pan-ready',move);
}
function zoom(f,anchor=null){
 flight=null;
 const old=state.zoom,next=clamp(old*f,minZoom,maxZoom),middle={x:canvas.clientWidth/2,y:canvas.clientHeight/2};
 const pan=zoomPan(state.pan,anchor||middle,middle,next/old);
 state.zoom=next;applyPan(pan.x,pan.y);
 $('zoom-level').textContent=Math.round(state.zoom*100)+' %';updateInteraction();requestDraw();
}
function refreshCamera(){
  $('view-top').setAttribute('aria-pressed',String(state.pitch>=Math.PI/2-.0001));updateInteraction();requestDraw();
}
function orient(which){
 const c=CAMERAS[which];
 if(which!=='perspective')flight=null;
 state.angle=which;state.perspective=Boolean(c?.perspective);state.interaction='auto';
 state.zoom=1;state.pan={x:0,y:0};
 if(which==='top'){
  state.pitch=Math.PI/2;
  state.yaw=state.block?overheadYaw(canvas.clientWidth,canvas.clientHeight):(canvas.clientWidth>canvas.clientHeight?0:Math.PI/2);
 }else if(c){
  state.yaw=c.yaw;state.pitch=c.pitch;
  if(!state.block&&state.scope==='area'&&which==='perspective'){state.yaw=-.30;state.pitch=1.04}
 }
 $('site-camera').value=state.angle;
 $('zoom-level').textContent='100 %';
 refreshCamera();
}
function markFreeAngle(){if(state.angle!=='custom'){state.angle='custom';$('site-camera').value='custom';}}
function resetCamera(){orient('perspective');sync();}
$('site-camera').addEventListener('change',e=>{const angle=e.target.value;if(angle!=='custom')orient(angle);});
$('site-legend').addEventListener('click',e=>{
 const button=e.target.closest('button[data-site-block]');if(!button)return;
 const b=Number(button.dataset.siteBlock);select(b);if(photoMode)photo.block(b);else resetCamera();
});
for(const [id,mode] of [['nav-pan','pan'],['nav-rotate','rotate']])$(id).addEventListener('click',()=>{
  if(photoMode){photo.setNav(mode);return;}
 state.interaction=mode;updateInteraction();canvas.focus({preventScroll:true});
});
const fullButton=$('view-fullscreen');
const fullLabel=fullButton.querySelector('span');
const refreshFull=()=>{
 const active=Boolean(document.fullscreenElement||document.body.classList.contains('viewer-only'));
 fullButton.setAttribute('aria-pressed',String(active));
 fullLabel.textContent=active?'Salir de pantalla completa':'Pantalla completa';
 requestDraw();
};
document.addEventListener('fullscreenchange',refreshFull);
fullButton.addEventListener('click',async()=>{
 if(document.fullscreenElement){await document.exitFullscreen();return;}
 if(document.body.classList.contains('viewer-only')){document.body.classList.remove('viewer-only');refreshFull();return;}
 try{
  if(!document.fullscreenEnabled||!document.documentElement.requestFullscreen)throw Error();
  await document.documentElement.requestFullscreen();
 }catch{document.body.classList.add('viewer-only');refreshFull();}
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('viewer-only')&&!document.querySelector('dialog[open]')){document.body.classList.remove('viewer-only');refreshFull();}});
const coverButton=$('view-cover');
addEventListener('dalbu:theme',requestDraw);
addEventListener('dalbu:solar',()=>{if(!ctx)return;requestDraw();});
if(coverButton){
  coverButton.hidden=!materials;
  coverButton.addEventListener('click',()=>{cover=!cover;coverButton.setAttribute('aria-pressed',String(cover));requestDraw();});
}
$('zoom-in').addEventListener('click',()=>photoMode?photo.magnify(1.2):zoom(1.2));
$('zoom-out').addEventListener('click',()=>photoMode?photo.magnify(1/1.2):zoom(1/1.2));
$('view-overall').addEventListener('click',()=>{state.scope='site';select(0);if(photoMode)photo.choose(1);else resetCamera();cover=true;coverButton.setAttribute('aria-pressed','true');});
$('view-area').addEventListener('click',()=>{
 state.scope='area';select(0);if(photoMode)photo.choose(5);else resetCamera();cover=true;coverButton.setAttribute('aria-pressed','true');
});
// Optional local references stay in the browser. No upload or database write.
const reference=$('photo-panel'),source=$('photo-source'),file=$('photo-file');
const images={air:source.dataset.air,front:source.dataset.front};
let currentPhoto='air';
function showReference(which,orientView=true){
 currentPhoto=which;
 const air=which==='air';
 $('photo-air').setAttribute('aria-pressed',String(air));
 $('photo-front').setAttribute('aria-pressed',String(!air));
 source.hidden=!images[which];
 if(images[which])source.src=images[which];else source.removeAttribute('src');
 source.alt=air?'Fotografía aérea de los macrotúneles y las parcelas':'Estructura y cubierta de los invernaderos';
 $('photo-caption').textContent=source.hidden?'Elegí una foto en este dispositivo.':air?'Fila central · B1–B4 provisionales':'Arcos, cerramiento y acceso frontal';
 if(!orientView)return;
 if(air)$('view-area').click();
 else{
  if(photoMode)setPhotoMode(false);$('view-four').click();cover=true;coverButton.setAttribute('aria-pressed','true');
  state.pitch=.19;state.yaw=-.92;markFreeAngle();refreshCamera();
 }
}
function toggleReference(open){
 reference.hidden=!open;
 $('view-photo').setAttribute('aria-pressed',String(open));
 if(open)showReference(currentPhoto);
 else $('view-photo').focus({preventScroll:true});
 requestDraw();
}
$('view-photo').onclick=()=>toggleReference(reference.hidden);
$('photo-close').onclick=()=>toggleReference(false);
$('photo-air').onclick=()=>showReference('air');
$('photo-front').onclick=()=>showReference('front');
$('photo-open').onclick=()=>file.click();
file.onchange=async()=>{
 const image=file.files[0],which=currentPhoto;
 if(!image)return;
 file.value='';
 if(!['image/png','image/jpeg','image/webp'].includes(image.type)||image.size>15000000){
  $('photo-caption').textContent='Usá una foto JPG, PNG o WebP de hasta 15 MB.';return;
 }
 const url=URL.createObjectURL(image),probe=new Image();
 probe.src=url;
 try{await probe.decode()}catch{
  URL.revokeObjectURL(url);$('photo-caption').textContent='No se pudo leer la imagen.';return;
 }
 if(images[which]?.startsWith('blob:'))URL.revokeObjectURL(images[which]);
 images[which]=url;
 if(currentPhoto===which)showReference(which,false);
};
$('view-four').addEventListener('click',()=>{state.scope='four';select(0);if(photoMode)photo.group();else resetCamera();});
$('view-top').addEventListener('click',()=>orient(state.pitch>=Math.PI/2-.0001?'perspective':'top'));
$('reset').addEventListener('click',()=>photoMode?photo.reset():resetCamera());
if(!ctx){
  canvas.setAttribute('aria-label','Croquis no disponible en este navegador');
  $('site-camera').disabled=true;
  $('scene-help').textContent='El dibujo no está disponible. Usá los selectores para recorrer el croquis.';
  for(const id of ['view-overall','view-area','view-four','view-top','nav-pan','nav-rotate','reset','zoom-out','zoom-in'])if(id!=='view-overall')$(id).disabled=true;
}
function requestDraw(){if(ctx&&!state.frame)state.frame=requestAnimationFrame(draw);}
function path(points,close=false){
  ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
  for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
  if(close)ctx.closePath();
}
function stroke(points,color,width=1){path(points);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
function roundRect(x,y,w,h,r){
  ctx.beginPath();
  if(typeof ctx.roundRect==='function')ctx.roundRect(x,y,w,h,r);
  else ctx.rect(x,y,w,h);
}
function label(point,name,small=false){
  ctx.font=(small?'700 10':'800 13')+'px system-ui,sans-serif';
  const width=ctx.measureText(name).width+(small?8:15),height=small?16:24;
  const x=clamp(point.x-width/2,4,Math.max(4,canvas.clientWidth-width-4));
  const y=clamp(point.y-height/2,4,Math.max(4,canvas.clientHeight-height-4));
  roundRect(x,y,width,height,small?4:8);ctx.fillStyle=small?'#eef6eeed':'#193c30f2';ctx.fill();
  ctx.fillStyle=small?'#28533c':'#fff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(name,x+width/2,y+height/2+.5);
}
const plantPhase=p=>p.phase??((p.plant*1.618+p.row*.49+p.block*.73)%Math.PI);
function drawMaize(p,project,scale,hover=false,brush=ctx){
  const ctx=brush;
  const stroke=(points,color,w)=>{ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(const q of points.slice(1))ctx.lineTo(q.x,q.y);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();};
  const m=p.model;
  const stem=hover?'#96500a':m.stem, blade=hover?'#ffc63e':m.fill, shaded=hover?'#ed9b17':m.stem;
  const phase=plantPhase(p),h=m.height,lean=m.reach*.08,stalkTop=m.tassel ? .88 : 1;
  const at=(angle,lateral,rise,side=0)=>project(p.wx+Math.cos(angle)*lateral-Math.sin(angle)*side+Math.cos(phase)*lean*rise/h,clamp(rise,0,h),p.wz+Math.sin(angle)*lateral+Math.cos(angle)*side+Math.sin(phase)*lean*rise/h);
  if(m.seed){drawKernel(p,scale,hover,false);return;}
  if(!m.leaves){
    const base=at(phase,0,0),bend=at(phase,m.reach*.27,h*.64),tip=at(phase,m.reach*.56,h),back=at(phase,-m.reach*.31,h*.58);
    ctx.beginPath();ctx.moveTo(base.x,base.y);ctx.quadraticCurveTo(bend.x,bend.y,tip.x,tip.y);ctx.quadraticCurveTo(back.x,back.y,base.x,base.y);ctx.closePath();
    ctx.fillStyle=blade;ctx.fill();ctx.strokeStyle=stem;ctx.lineWidth=hover?1.3:.78;ctx.stroke();return;
  }
  stroke([p.ground,at(phase,0,h*stalkTop)],stem,clamp(scale*(hover?.047:.027),.75,3.8));
  if(scale>36)stroke([at(phase,-.005,h*.055),at(phase,-.003,h*stalkTop)],hover?'#ffcb50':m.dry>6?'#ceae68':'#8eaa61',clamp(scale*.011,.45,1.45));
  const ribbons=Array.from({length:m.leaves},(_,i)=>{
    const f=i/Math.max(1,m.leaves-1),angle=phase+(i%2)*Math.PI+Math.floor(i/2)*.065+Math.sin(i+p.plant)*.14;
    const rise=h*(.12+.65*f),reach=m.reach*(.86+.37*Math.sin(Math.PI*f)-.53*f)*(1+Math.sin(i*4.73+p.plant)*.095);
    const width=reach*(.175-.075*f),peak=h*(.25-.095*f),droop=h*(.025+.15*(1-f)+(m.dry>i ? .085 : 0));
    const pt=(l,v,w=0)=>at(angle,reach*l,Math.max(.005,rise+v),width*w);
    return {start:pt(0,0),a:pt(.14,peak*.80,-.52),b:pt(.40,peak*1.17,-.85),crest:pt(.59,peak*.86,-.60),c:pt(.76,peak*.68,-.36),d:pt(.88,-droop*.62,-.19),end:pt(1,-droop),e:pt(.84,-droop*.35,.30),f:pt(.69,peak*.60,.76),g:pt(.53,peak*.69,1.09),h:pt(.29,peak*.77,.91),j:pt(.13,peak*.51,.51),vein:pt(.47,peak*.95),tone:i%3,dried:(m.dry??0)>i};
  }).sort((a,b)=>a.crest.depth-b.crest.depth);
  const bez=(a,b,c)=>ctx.bezierCurveTo(a.x,a.y,b.x,b.y,c.x,c.y);
  for(const l of ribbons){
    ctx.beginPath();ctx.moveTo(l.start.x,l.start.y);bez(l.a,l.b,l.crest);bez(l.c,l.d,l.end);bez(l.e,l.f,l.g);bez(l.h,l.j,l.start);ctx.closePath();
    const grad=ctx.createLinearGradient(l.start.x,l.start.y,l.end.x,l.end.y);
    grad.addColorStop(0,l.dried&&!hover?'#766034':shaded);
    grad.addColorStop(.44,l.dried&&!hover?'#b19653':l.tone===2?shaded:blade);
    grad.addColorStop(1,hover?'#ffe29a':l.dried?'#c9aa6b':l.tone===2?'#659249':'#9abc65');
    ctx.fillStyle=grad;ctx.fill();ctx.strokeStyle=stem;ctx.lineWidth=clamp(scale*.010,.36,.90);ctx.stroke();
    if(scale>69){ctx.beginPath();ctx.moveTo(l.start.x,l.start.y);ctx.quadraticCurveTo(l.vein.x,l.vein.y,l.end.x,l.end.y);ctx.strokeStyle=hover?'#fff1a5':'#e1f2a888';ctx.lineWidth=.65;ctx.stroke();}
  }
  if(m.ear){
    const angle=phase+1.45,offset=m.reach*.13;
    const base=at(angle,offset*.32,h*.49),tip=at(angle,offset*(m.ear===1?1.7:2.12),h*(m.ear===1?.60:.64));
    stroke([base,tip],hover?'#ffd176':m.ear>=5?'#c4a05d':'#84994d',clamp(scale*(m.ear===1?.027:.046),.85,4.5));
    if(scale>32)stroke([base,tip],hover?'#fff1a5':m.ear>=5?'#9d8049':'#4e7031',.48);
    if(m.ear<=4){
      for(let k=-1;k<=1;k++){
        const silk=at(angle+.12,offset*(2.2+k*.20),h*(.60+(m.ear===1?.065:.048)+k*.012));
        stroke([tip,silk],m.ear===1?'#e2c29b':'#a87655',clamp(scale*.007,.45,1.1));
      }
    }
  }
  if(m.tassel){
    const tint=hover?'#fff0a2':m.ear>=5?'#dbc393':'#c1ac72';
    const start=at(phase,0,h*.85);
    stroke([start,at(phase,.007,h)],tint,clamp(scale*.013,.55,1.85));
    for(let k=0;k<6;k++){
      const f=k/5,angle=phase+k*2.4,r=m.reach*(.30-.14*f);
      stroke([at(angle,0,h*(.86+.07*f)),at(angle,r*.56,h*(.921+.019*f)),at(angle,r,h*(.937+.042*f))],tint,clamp(scale*.012,.48,1.5)*(.72+.28*m.tassel));
    }
  }

}

const aerialSprites=new Map();
function aerialSprite(stage,hover){
  const key=(stage||'neutral')+(hover?'!':'');
  if(aerialSprites.has(key))return aerialSprites.get(key);
  const m=stageModel(stage)||UNRECORDED_MAIZE,buffer=document.createElement('canvas');
  buffer.width=buffer.height=192;
  const art=buffer.getContext('2d');
  art.translate(96,96);art.lineCap='round';art.lineJoin='round';
  const tones=hover?['#865313','#f8b937','#ffdf73','#ffcb4a']:stage?['#245337',m.fill,'#b9d477','#3d743b']:['#486b52','#7ba078','#b7cda6','#648d64'];
  if(m.seed){
    const gold=art.createLinearGradient(-44,-49,42,52);gold.addColorStop(0,hover?'#fff2a1':'#fff0bb');gold.addColorStop(.49,hover?'#ffd34f':'#eecb80');gold.addColorStop(1,hover?'#e59d22':'#c69853');
    art.beginPath();art.moveTo(-64,-10);art.bezierCurveTo(-58,-62,-21,-75,24,-66);
    art.bezierCurveTo(58,-60,70,-39,58,-15);art.bezierCurveTo(50,11,28,35,8,52);
    art.quadraticCurveTo(-7,69,-28,53);art.bezierCurveTo(-56,34,-68,13,-64,-10);art.closePath();
    art.fillStyle=gold;art.fill();art.strokeStyle=hover?'#a77223':'#956a37';art.lineWidth=8;art.stroke();
    art.beginPath();art.moveTo(-35,5);art.quadraticCurveTo(-28,27,-12,40);art.quadraticCurveTo(2,53,16,32);
    art.quadraticCurveTo(36,5,10,3);art.quadraticCurveTo(-14,-3,-35,5);
    art.fillStyle=hover?'#fff4a6':'#ffe9b2';art.fill();art.strokeStyle=hover?'#e5a32b':'#d5ac69';art.lineWidth=4;art.stroke();
    aerialSprites.set(key,buffer);return buffer;
  }
  if(!m.leaves){
    art.beginPath();art.moveTo(-31,25);art.bezierCurveTo(-40,4,-9,-52,25,-61);
    art.bezierCurveTo(18,-18,39,-5,14,23);art.quadraticCurveTo(-8,39,-31,25);art.closePath();
    art.fillStyle=tones[1];art.fill();art.lineWidth=4;art.strokeStyle=tones[0];art.stroke();
    art.beginPath();art.moveTo(-23,20);art.quadraticCurveTo(-5,11,18,-47);art.strokeStyle=tones[2];art.lineWidth=5;art.stroke();
    aerialSprites.set(key,buffer);return buffer;
  }
  for(let i=0;i<m.leaves;i++){
    const f=i/Math.max(1,m.leaves-1),side=i%2?1:-1;
    const l=89*(.99-.52*f)*(i%3===0?.92:1);
    const w=Math.max(2.4,l*(.081+.027*(1-f))), bend=side*l*(.18+.10*f);
    const angle=(i%2)*Math.PI+Math.floor(i/2)*.52+side*.10;
    art.save();art.rotate(angle);
    const color=art.createLinearGradient(0,0,l,0);
    const dry=!hover&&i<(m.dry??0);
    color.addColorStop(0,dry?'#795e34':tones[0]);color.addColorStop(.23,dry?'#988252':tones[1]);color.addColorStop(.61,dry?'#c2a871':i%3===1?tones[2]:tones[1]);color.addColorStop(1,dry?'#baa16b':tones[3]);
    art.beginPath();art.moveTo(-1,0);
    art.bezierCurveTo(l*.19,-w*.36,l*.43,-w*.89,l*.66,bend*.32-w*.33);
    const fullTip=stage==='V2'&&i===0;
    if(fullTip)art.quadraticCurveTo(l*1.06,bend*1.03,l*.94,bend*1.08);
    else art.quadraticCurveTo(l*.81,bend*.60,l,bend);
    art.bezierCurveTo(l*.79,bend*.72,l*.59,bend*.38+w,l*.38,w*.69);
    art.quadraticCurveTo(l*.14,w*.15,-1,0);art.closePath();
    art.fillStyle=color;art.fill();art.strokeStyle=tones[0];art.lineWidth=1.15;art.stroke();
    art.beginPath();art.moveTo(0,0);art.quadraticCurveTo(l*.54,0,l*.91,bend*.83);
    art.strokeStyle=hover?'#ffebad':'#edf5c582';art.lineWidth=1.05;art.stroke();art.restore();
  }
  // The central coil is visual, not an additional counted leaf.
  art.beginPath();art.arc(0,0,12.5,0,Math.PI*2);art.fillStyle=tones[0];art.fill();
  art.beginPath();art.arc(0,0,8.9,-.82,Math.PI*1.63);art.strokeStyle=tones[2];art.lineWidth=3.2;art.stroke();
  art.beginPath();art.arc(0,0,4.4,1.15,Math.PI*2.05);art.strokeStyle=tones[3];art.lineWidth=2.6;art.stroke();
  if(m.tassel){art.strokeStyle=hover?'#ffe6a2':'#ccb884';art.lineWidth=2.8;for(let i=0;i<7;i++){const t=i*2.4;art.beginPath();art.moveTo(0,0);art.quadraticCurveTo(13*Math.cos(t),13*Math.sin(t),24*Math.cos(t+.14),24*Math.sin(t+.14));art.stroke();}}
  aerialSprites.set(key,buffer);return buffer;
}
function drawKernel(p,scale,hover,overhead){
  const size=Math.max(overhead?4.5:5.2,scale*.205)*(hover?1.26:1);
  ctx.save();ctx.translate(p.ground.x,p.ground.y);
  if(!overhead)ctx.scale(1,.72);
  ctx.rotate(state.yaw+plantPhase(p));
  const src=aerialSprite(p.stage,hover);ctx.drawImage(src,-size/2,-size/2,size,size);ctx.restore();
}
function drawAerialMaize(p,scale,hover,compact,overall){
  if(p.model.seed){drawKernel(p,scale,hover,true);return;}
  const model=stageModel(p.stage);
  const maturity=!model?.leaves?.70:(.80+.29*(model.leaves-2)/10);
  const reach=(overall?.103:compact?.116:.153)*scale*maturity;
  const radius=Math.max(1.1,reach)*(hover?1.32:1),sprite=aerialSprite(p.stage,hover);
  const diameter=radius*2.38;
  ctx.save();ctx.translate(p.ground.x,p.ground.y);
  // The plant turns with the ground plane when rotating the overhead view.
  ctx.rotate(state.yaw+Math.PI/2+plantPhase(p));
  ctx.drawImage(sprite,-diameter/2,-diameter/2,diameter,diameter);ctx.restore();
}
function drawGallery(){
 const selection=$('gallery-stage'),canvas=$('gallery-portrait'),caption=$('gallery-caption');
 if(!selection||!canvas||!caption)return;
 const stage=selection.value;
 const model=stageModel(stage)||UNRECORDED_MAIZE;
 const art=canvas.getContext('2d'),w=canvas.width,h=canvas.height,floor=h*.865;
 if(!art)return;
 const dark=document.documentElement.dataset.dalTheme==='dark';
 const bg=art.createLinearGradient(0,0,0,h);
 bg.addColorStop(0,dark?'#243b32':'#eaf3e9');bg.addColorStop(1,dark?'#142821':'#d6e7d6');
 art.fillStyle=bg;art.fillRect(0,0,w,h);
 art.beginPath();art.ellipse(w*.50,floor+4,64,10,0,0,2*Math.PI);art.fillStyle=dark?'#081d1480':'#395c3136';art.fill();
 if(model.seed){
   art.drawImage(aerialSprite('SEMILLA',false),w/2-32,floor-51,64,64);
 }else{
   const kernel=model.ear>=2, scale=119, origin=kernel?w*.396:w*.50;
   const project=(x,y,z)=>({x:origin+(x*.78-z*.61)*scale,y:floor-y*scale+z*.12*scale,depth:z+x*.22});
   const spot={row:2,plant:7,block:1,stage,wx:0,wz:0,phase:-.67,ground:project(0,0,0),model};
   drawMaize(spot,project,scale,false,art);
   if(kernel){
    const x=w*.79,y=h*.60, k=model.ear;
    art.save();art.translate(x,y);
    art.beginPath();art.arc(0,0,42,0,Math.PI*2);art.fillStyle=dark?'#284c3c':'#f9fbf1';art.fill();
    art.strokeStyle=dark?'#537665':'#b4cbb8';art.lineWidth=1.3;art.stroke();
    art.beginPath();art.moveTo(-5,21);art.bezierCurveTo(-11,14,-17,-6,-15,-15);
    if(k>=5)art.bezierCurveTo(-10,-25,-5,-15,0,-16),art.bezierCurveTo(8,-15,9,-25,16,-18);
    else art.quadraticCurveTo(1,-27,16,-14);
    art.bezierCurveTo(18,-6,10,15,5,22);art.quadraticCurveTo(0,25,-5,21);art.closePath();
    const grain=art.createLinearGradient(-13,-12,14,20);
    grain.addColorStop(0,k===2?'#fbf5c6':'#ffe082');grain.addColorStop(.70,k===2?'#ede6af':'#e1a74e');grain.addColorStop(1,'#c4914c');
    art.fillStyle=grain;art.fill();art.strokeStyle='#986f3c';art.stroke();
    if(k===5){art.beginPath();art.moveTo(-9,7);art.quadraticCurveTo(1,10,9,7);art.strokeStyle='#f7ecbf';art.lineWidth=1.6;art.stroke();}
    if(k===6){art.beginPath();art.moveTo(-4,21);art.quadraticCurveTo(0,25,5,21);art.strokeStyle='#44352a';art.lineWidth=3;art.stroke();}
    art.fillStyle=dark?'#e3f1e0':'#2d503c';art.textAlign='center';art.font='700 11px system-ui';art.fillText('GRANO · '+stage,0,57);art.restore();
   }
 }
 const descriptor=model.seed?'Posición sin sembrar':model.name;
 caption.textContent=(model.seed?'Semilla':stage)+' · '+descriptor+'. Ilustración de referencia, no es un registro.';
 canvas.setAttribute('aria-label',model.seed?'Ilustración de una semilla de maíz':'Ilustración de maíz en '+stage+': '+descriptor);
 for(const b of $('gallery-shortcuts').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.stage===stage));
}
const gallerySelect=$('gallery-stage');
if(gallerySelect){
 globalThis.DalbuStages.populate(gallerySelect);
 gallerySelect.value='R1';
 gallerySelect.addEventListener('change',drawGallery);
 $('gallery-shortcuts').addEventListener('click',e=>{
  const btn=e.target.closest('button[data-stage]');if(btn){gallerySelect.value=btn.dataset.stage;drawGallery();}
 });
 $('view-gallery').addEventListener('click',()=>{
   $('guide-dialog').showModal();guide.open=true;loadGuide();drawGallery();gallerySelect.focus({preventScroll:true});
 });
 guide.addEventListener('toggle',()=>{if(guide.open)drawGallery();});
 addEventListener('dalbu:theme',()=>{if(guide.open)drawGallery();});
 if(guide.open)drawGallery();
}
function draw(){
  state.frame=0;
  if(photoMode){photo.show();return;}
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(w<10||h<10)return;
  if(state.angle==='top'&&state.block)state.yaw=overheadYaw(w,h);
  const compact=w<=510||(coarsePointer.matches&&w<=720);
  const aerial=state.pitch>=Math.PI/2-.015;
  if(coverButton)coverButton.disabled=aerial||!ctx;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const pw=Math.round(w*dpr),ph=Math.round(h*dpr);
  if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  initGL();materials?.backdrop(w,h);
  const fullSite=!state.block&&state.scope!=='four',bs=sceneBlocks(state.block,fullSite);
  // Frame the documented section of the same site without translating its contents.
  const area=state.scope==='area',bounds=area?AREA_SITE:SITE;
  const a=Math.cos(state.yaw);
  const cx=fullSite?(bounds.left+bounds.right)/2:0,cz=fullSite?(bounds.front+bounds.rear)/2:0;
  const span=fullSite?Math.hypot(bounds.right-bounds.left,bounds.front-bounds.rear):state.block?Math.hypot(WIDTH,LENGTH):Math.hypot(WIDTH*4+2.34,LENGTH);
  const dist=state.perspective?span*1.58:null;
  const raw=(x,y,z)=>cameraPoint(x-cx,y,z-cz,state.yaw,state.pitch,dist);
  const v=[];
  for(const b of bs)for(const x of [-WIDTH/2,WIDTH/2])for(const z of [-LENGTH/2,LENGTH/2])for(const y of [-.075,ROOF_HEIGHT])v.push(raw(b.x+x,y,b.z+z));
  if(fullSite)for(const x of [bounds.left,bounds.right])for(const z of [bounds.rear,bounds.front])for(const y of [-.25,4.2])v.push(raw(x,y,z));
  const x0=Math.min(...v.map(p=>p.x)),x1=Math.max(...v.map(p=>p.x)),y0=Math.min(...v.map(p=>p.y)),y1=Math.max(...v.map(p=>p.y));
  const space=h<260?15:fullSite?(w<460?22:32):w<460?25:43;
  let scale=Math.max(.05,Math.min((w-space*2)/Math.max(.1,x1-x0),(h-space*2)/Math.max(.1,y1-y0)))*state.zoom;
  let originX=w/2-(x0+x1)/2*scale+state.pan.x,originY=h/2-(y0+y1)/2*scale+state.pan.y;
  if(flight){
   const t=clamp((performance.now()-flight.start)/470,0,1),ease=t*t*(3-2*t);
   scale=flight.scale*Math.pow(scale/flight.scale,ease);
   originX=flight.origin.x+(originX-flight.origin.x)*ease;
   originY=flight.origin.y+(originY-flight.origin.y)*ease;
   if(t<1)requestDraw();else flight=null;
  }
  const project=(x,y,z)=>{const p=raw(x,y,z);return {x:originX+p.x*scale,y:originY+p.y*scale,depth:p.depth};};
  previousView={project,scale};
  spots=[];floors=[];
  ctx.lineJoin='round';ctx.lineCap='round';
  const refInFront=!aerial&&a<-.33;
  const drawReferences=()=>{
    for(const t of [...OTHER_TUNNELS].sort((a,b)=>raw(a.x,0,a.z).depth-raw(b.x,0,b.z).depth)){
      const bp=(x,y,z)=>project(t.x+x,y,t.z+z);
      materials.contextTunnel(bp,scale,aerial,t.covered);
      if(aerial)stroke([bp(-.46,.04,LENGTH/2),bp(.46,.04,LENGTH/2)],'#222d29',Math.max(1.5,scale*.07));
    }
  };
  const solar=globalThis.DalbuSolar?.current();
  if(fullSite&&materials&&!webgl){
    materials.site(project,bounds,scale,aerial,CONTEXT_PLOTS,area?AREA_PATHS:SITE_PATHS);
    globalThis.DalbuSolar?.grounds(ctx,project,area?[]:BUILDINGS,solar);
    for(const building of [...(area?[]:BUILDINGS)].sort((i,j)=>raw(i.x,0,i.z).depth-raw(j.x,0,j.z).depth))globalThis.DalbuSolar?.building(ctx,project,building);

    if(!webgl&&!refInFront)drawReferences();
  }
  if(!webgl&&solar?.shade)for(const b of [...bs,...(fullSite?OTHER_TUNNELS:[])])globalThis.DalbuSolar.shade(ctx,project,{x:b.x,z:b.z,w:WIDTH,d:LENGTH,h:ROOF_HEIGHT},solar,.16);
  for(const b of [...bs].sort((a,b)=>raw(a.x,0,a.z).depth-raw(b.x,0,b.z).depth)){
    const bp=(x,y,z)=>project(b.x+x,y,b.z+z);
    const base=[[-WIDTH/2,-LENGTH/2],[WIDTH/2,-LENGTH/2],[WIDTH/2,LENGTH/2],[-WIDTH/2,LENGTH/2]];
    const mapped=base.map(([x,z])=>bp(x,0,z));
    const shadow=mapped.map(p=>({x:p.x+Math.max(1,scale*.05),y:p.y+Math.max(3,scale*.08)}));
    floors.push({poly:!state.block&&!aerial?tunnelHull(bp):mapped,block:b.block});
    if(webgl)continue;
    if(materials)materials.ground(bp,mapped,scale,aerial);
    else{path(shadow,true);ctx.fillStyle='#d0dcd1';ctx.fill();
    path(mapped,true);ctx.fillStyle='#e1eadb';ctx.fill();ctx.strokeStyle='#799985';ctx.lineWidth=1.3;ctx.stroke();}
    if(aerial)stroke([bp(-.46,.03,LENGTH/2),bp(.46,.03,LENGTH/2)],'#222d29',Math.max(1.5,scale*.07));
    // Ground group shading indicates segmentation only, not genotype or treatment.
    for(let g=1;g<=GROUPS;g++){
      const begin=plantZ((g-1)*PER_GROUP+1)-.10,end=plantZ(g*PER_GROUP)+.10;
      if(g%2===0){
        path([bp(-WIDTH/2+.12,0,begin),bp(WIDTH/2-.12,0,begin),bp(WIDTH/2-.12,0,end),bp(-WIDTH/2+.12,0,end)],true);
        ctx.fillStyle=materials?'#56402c26':'#d5e1d2';ctx.fill();
      }
    }
    for(let r=1;r<=ROWS;r++){
      const x=rowX(r), highlight=state.block===b.block&&state.row===r;
      if(materials)materials.bed(bp,x,highlight,scale);
      else stroke([bp(x,0,-LENGTH/2+.38),bp(x,0,LENGTH/2-.38)],highlight?'#51775a':aerial?'#9eb4a0a0':'#96b29a',highlight?2:1);
      if(highlight&&state.group){
        const start=plantZ((state.group-1)*PER_GROUP+1)-.13,end=plantZ(state.group*PER_GROUP)+.13;
        path([bp(x-.19,0,start),bp(x+.19,0,start),bp(x+.19,0,end),bp(x-.19,0,end)],true);
        ctx.fillStyle='#f5c565a1';ctx.fill();
      }
    }
    const lean=!aerial;
    if(materials&&lean)materials.frame(bp,scale,false,false);
    if(!materials&&lean){
      // A neutral wire silhouette, not measured structural geometry.
      for(const z of [-LENGTH/2,0,LENGTH/2]){
        const arch=Array.from({length:13},(_,i)=>{const t=Math.PI*i/12;return bp(-Math.cos(t)*WIDTH/2,Math.sin(t)*1.03,z);});
        stroke(arch,'#678d7e8c',1);
      }
      stroke([bp(0,1.03,-LENGTH/2),bp(0,1.03,LENGTH/2)],'#678d7e8c',1);
    }
  }
  for(const b of bs)for(const p of worldRows){
    const wx=p.x+b.x,wz=p.z+b.z,obs=observedPlant(b.block,p.row,p.plant),stage=obs?.stage||null,model=displayModel(stage,compact,renderHeight(obs),!!webgl);
    const measured=!stage&&obs?.heightCm>0?Math.min(obs.heightCm/100,roofY(rowX(1))-ROOF_CLEARANCE):0;
    const ground=project(wx,0,wz),tip=project(wx,measured||model.height,wz);
    spots.push({...p,wx,wz,measured,model,stage,screen:tip,ground,block:b.block,hit:Math.max(5,Math.min(12,scale*.12+2))});
  }
  spots.sort((a,b)=>a.screen.depth-b.screen.depth);
  const hovered=hoverPoint?spotAt(hoverPoint):null;
  const radius=clamp(scale*.047,1,4.1);
  const paint=(p,isHover)=>{
    const selected=state.block===p.block&&state.row===p.row&&state.plant===p.plant;
    const mark=p.ground,k=isHover?Math.max(radius*2.45,5.5):selected?Math.max(radius*1.8,3.5):radius;
    if(selected||isHover){ctx.beginPath();ctx.arc(mark.x,mark.y,k+4,0,Math.PI*2);ctx.fillStyle=isHover?'#ffd257a8':'#eda03571';ctx.fill();ctx.strokeStyle=isHover?'#9b4e0a':'#855216';ctx.lineWidth=isHover?2:1.3;ctx.stroke();}
    if(!p.stage){if(p.measured)stroke([mark,p.screen],'#90c6bd',2);ctx.beginPath();ctx.arc(mark.x,mark.y,Math.max(1,radius),0,Math.PI*2);ctx.strokeStyle='#e7dbc2';ctx.stroke();return}
    if(aerial)drawAerialMaize(p,scale,isHover||selected,compact,!state.block);
    else{
      drawMaize(p,project,scale,isHover||selected);
      if(!p.model.seed){ctx.beginPath();ctx.arc(mark.x,mark.y,isHover?k*.7:Math.max(1,k*.65),0,Math.PI*2);ctx.fillStyle=isHover?'#ca650c':selected?'#8e4b13':p.model.stem;ctx.fill();}
    }

  };
  if(webgl){
    try{webgl({ctx,w,h,dpr,bs,spots,state,dist,scale,project,cx,cz,cover,solar,fullSite,aerial,records:recordedStages})}
    catch(error){console.warn('Vista alternativa',error);webgl=null;canvas.dataset.motor='Canvas';requestDraw();return}
    const marked=hovered||spots.find(p=>p.block===state.block&&p.row===state.row&&p.plant===state.plant);
    if(marked){
     ctx.beginPath();ctx.arc(marked.ground.x,marked.ground.y,Math.max(7,scale*.11),0,Math.PI*2);
     ctx.strokeStyle='#ffcf69';ctx.lineWidth=3;ctx.stroke();
     if(!aerial)stroke([marked.ground,marked.screen],'#ffdb7388',3);
    }
  }else{
  if(materials)for(const p of spots)materials.plantShadow(p,scale,aerial,solar,project);
  for(const p of spots)if(p!==hovered)paint(p,false);
  if(materials&&!aerial){
    for(const b of bs){const bp=(x,y,z)=>project(b.x+x,y,b.z+z);materials.frame(bp,scale,cover,true);}
  }
  if(hovered)paint(hovered,true);
  if(fullSite&&materials&&refInFront)drawReferences();

  }
  const labelPoints=[];
  for(const b of bs){
    const lead=project(b.x,0,b.z-LENGTH/2-.23);
    const far=project(b.x,0,b.z+LENGTH/2+.23);
    const nearest=fullSite?project(b.x,aerial?0:(cover?ROOF_HEIGHT:0),b.z):lead.y>far.y?lead:far;
    labelPoints.push({x:nearest.x,y:nearest.y+(fullSite?0:12),code:'B'+b.block,block:b.block});
    if(state.block&&aerial&&scale>=60){
      for(let r=1;r<=ROWS;r++){
        const head=project(b.x+rowX(r),0,b.z-LENGTH/2-.18);
        label(head,tag('H',r),true);
      }
    }
  }
  badges=[];
  if(labelPoints.every((v,i)=>labelPoints.slice(0,i).every(u=>Math.abs(u.x-v.x)>29||Math.abs(u.y-v.y)>22))){
   for(const p of labelPoints){
    if(p.x<0||p.x>w||p.y<0||p.y>h)continue;
    label(p,p.code);badges.push(p);
   }
  }
  const fixed=['front','rear','left','right','top','iso'].includes(state.angle);
  if(fixed){
    const length=scale*2;
    if(length>22&&length<w*.42&&w>600&&h>320){
      stroke([{x:15,y:h-18},{x:15+length,y:h-18}],'#193d30',3);
      stroke([{x:15,y:h-21},{x:15,y:h-15}],'#193d30',3);
      stroke([{x:15+length,y:h-21},{x:15+length,y:h-15}],'#193d30',3);
      label({x:15+length*.5,y:h-30},'2 m',true);
    }
  }
  reflectTooltip();
}
function screenPoint(e){const b=canvas.getBoundingClientRect();return {x:(e.clientX-b.left)*(b.width?canvas.clientWidth/b.width:1),y:(e.clientY-b.top)*(b.height?canvas.clientHeight/b.height:1)};}
function spotAt(point){
  let found=null,best=Infinity;
  for(const p of spots){
    const gx=p.ground.x,gy=p.ground.y,dx=p.screen.x-gx,dy=p.screen.y-gy;
    const floor=Math.hypot(point.x-gx,point.y-gy), length=dx*dx+dy*dy;
    const t=length?clamp(((point.x-gx)*dx+(point.y-gy)*dy)/length,0,1):0;
    const crown=Math.hypot(point.x-gx-dx*t,point.y-gy-dy*t);
    // Prioritize a plant's own position over taller foliage from its neighbors.
    const score=floor<=p.hit*.67?floor*.45:crown+p.hit*.4;
    if(crown<=p.hit&&score<=best){found=p;best=score;}
  }
  return found;
}
function pick(point){
  if(state.frame){cancelAnimationFrame(state.frame);draw();}
  if(!state.block){
   const hit=badges.find(b=>Math.abs(b.x-point.x)<18&&Math.abs(b.y-point.y)<16)
    ||[...floors].reverse().find(b=>pointInPolygon(point.x,point.y,b.poly));
   if(hit){select(hit.block);resetCamera()}
   return;
  }
  const found=spotAt(point);
  if(found){select(found.block,found.row,found.group,found.plant);previewPlant(found.block,found.row,found.plant);return;}
  hideTouch();requestDraw();
}
function distance(){const [a,b]=state.pointers.values();return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0;}
function midpoint(){const [a,b]=state.pointers.values();return a&&b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2}:null;}
canvas.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse'&&e.button!==0)return;
  if(flight){flight=null;requestDraw()}
  const point=screenPoint(e);
  if(!state.pointers.size){state.moved=false;state.paused=false;hoverPoint=null;tooltipSelection=false;hideTooltip();requestDraw();}
  state.pointers.set(e.pointerId,{...point,anchorX:point.x,anchorY:point.y});
  if(state.pointers.size>1){state.moved=true;state.paused=true;}
  try{canvas.setPointerCapture(e.pointerId);}catch{}
});
canvas.addEventListener('pointermove',e=>{
  const p=state.pointers.get(e.pointerId);
  if(!p){if(e.pointerType==='mouse'||e.pointerType==='pen'){const before=hoverPoint?spotAt(hoverPoint):null;hoverPoint=screenPoint(e);tooltipSelection=false;reflectTooltip();if(before!==spotAt(hoverPoint))requestDraw();}return;}
  const point=screenPoint(e),prev=distance(),previousMid=midpoint(),dx=point.x-p.x,dy=point.y-p.y;
  p.x=point.x;p.y=point.y;
  if(state.pointers.size>1){
    const next=distance();
    if(prev>0&&next>0&&previousMid){const mid=midpoint();zoom(next/prev,previousMid);applyPan(state.pan.x+mid.x-previousMid.x,state.pan.y+mid.y-previousMid.y);requestDraw();}
    return;
  }
  if(Math.hypot(point.x-p.anchorX,point.y-p.anchorY)>4)state.moved=true;
  if(state.moved){
    canvas.classList.add('dragging');
    if(e.shiftKey||isMoving()){applyPan(state.pan.x+dx,state.pan.y+dy);requestDraw();}
    else{markFreeAngle();state.yaw+=dx*.009;state.pitch=clamp(state.pitch+dy*.008,0,Math.PI/2);refreshCamera();}
  }
});
function release(e,cancelled=false){
  if(!state.pointers.has(e.pointerId))return;
  const point=screenPoint(e);
  state.pointers.delete(e.pointerId);
  if(!state.pointers.size){
    requestDraw();canvas.classList.remove('dragging');
    if(!cancelled&&!state.moved&&!state.paused)pick(point);
  }
}
canvas.addEventListener('pointerup',e=>release(e));
canvas.addEventListener('pointercancel',e=>release(e,true));
canvas.addEventListener('lostpointercapture',e=>release(e,true));

canvas.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch'){hoverPoint=null;if(!tooltipSelection)hideTooltip();requestDraw();}});
canvas.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey)return;e.preventDefault();zoom(e.deltaY<0?1.12:1/1.12,screenPoint(e));},{passive:false});
canvas.addEventListener('keydown',e=>{
  const amount=.12;
  if(e.key.startsWith('Arrow')&&(isMoving()||e.shiftKey)){
    const delta=e.key==='ArrowLeft'?[-24,0]:e.key==='ArrowRight'?[24,0]:e.key==='ArrowUp'?[0,-24]:[0,24];
    applyPan(state.pan.x+delta[0],state.pan.y+delta[1]);e.preventDefault();requestDraw();return;
  }
  if(e.key==='ArrowLeft')state.yaw-=amount;
  else if(e.key==='ArrowRight')state.yaw+=amount;
  else if(e.key==='ArrowUp')state.pitch=clamp(state.pitch+amount,.29,Math.PI/2);
  else if(e.key==='ArrowDown')state.pitch=clamp(state.pitch-amount,0,Math.PI/2);
  else if(e.key==='+'||e.key==='=')zoom(1.2);
  else if(e.key==='-'||e.key==='−')zoom(1/1.2);
  else if(e.key==='0')resetCamera();
  else if(e.key==='Escape'){hoverPoint=null;tooltipSelection=false;hideTooltip();return;}
  else if((e.key==='Enter'||e.key===' ')&&state.plant&&!e.repeat){previewPlant(state.block,state.row,state.plant);touchOpen.focus();}
  else return;
  if(e.key.startsWith('Arrow'))markFreeAngle();
  e.preventDefault();refreshCamera();
});
setPhotoMode(photoMode);
const specimen=globalThis.BacterInspector?.({
 geometry,observedPlant,renderHeight,stageModel,humanDate,cmFormat,drawMaize,aerialSprite,
 render:()=>webgl,
 move(p){select(p.block,p.row,p.group,p.plant);previewPlant(p.block,p.row,p.plant)},
 open:confirmPlant
});
inspect.hidden=!specimen;
inspect.onclick=()=>{
 if(pickedTouch)specimen.open(plantNumber(pickedTouch.b,pickedTouch.r,pickedTouch.n));
};
if(typeof ResizeObserver==='function')new ResizeObserver(requestDraw).observe(canvas);
else window.addEventListener('resize',requestDraw);
sync();
})();
