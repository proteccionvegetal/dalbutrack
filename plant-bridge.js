(() => {
'use strict';
const {normalize:normalizeStage}=globalThis.DalbuStages||(typeof require==='function'?require('./fenologia.js'):{});
const validPhoto=/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
const between=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const valid=p=>p&&between(p.block,1,4)&&between(p.row,1,7)&&between(p.plant,1,28);
const visitOk=s=>typeof s==='string'&&/^(20\d{2}|2100)-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const number=n=>n===null||n===undefined||n===''?null:Number(n);
const heightOk=n=>Number.isFinite(n)&&n>=0&&n<=999.9;
const match=(a,b)=>a.block===b.block&&a.row_no===b.row&&a.plant===b.plant;
const table='dalbu_plant_observations';
const sortByDate=(a,b)=>b.observed_on.localeCompare(a.observed_on)||b.created_at.localeCompare(a.created_at);
function demoLatest(records){
 const map=new Map();
 for(const row of [...records].sort(sortByDate)){
  const normalized=normalizeStage(row.stage);
  if(!normalized&&row.height_cm===null)continue;
  const key=[row.block,row.row_no,row.plant].join('/');
  if(!map.has(key))map.set(key,{block:row.block,row_no:row.row_no,plant:row.plant,stage:null,observed_on:null,height_cm:null,height_on:null});
  const x=map.get(key);
  if(normalized&&x.stage===null){x.stage=normalized;x.observed_on=row.observed_on;x.stage_at=row.created_at;}
  if(row.height_cm!==null&&x.height_cm===null){x.height_cm=row.height_cm;x.height_on=row.observed_on;x.height_at=row.created_at;}
 }
 return [...map.values()];
}
window.dalbuPlantBridge=Object.freeze({attach(frame,{db,preview}){
 let closed=false,records=[],active=false,busy=false,timer=null,revision=0;
 let snapshot=[], fieldSnapshot=[], pending=[];
 const mode=preview?'demo':db?'online':'readonly';
 const post=(type,fields={})=>{if(!closed&&frame.contentWindow)frame.contentWindow.postMessage({app:'dalbu-plant',type,...fields},location.origin);};
 function sendStages(){
  const map=new Map(snapshot.map(r=>[[r.block,r.row_no,r.plant].join('/'),{...r}]));
  const sources=[...fieldSnapshot.map(r=>({...r,field:true})),...demoLatest(pending)];
  for(const r of sources){
   const key=[r.block,r.row_no,r.plant].join('/');
   const x=map.get(key)||{block:r.block,row_no:r.row_no,plant:r.plant};
   if(r.stage&&(!x.observed_on||r.observed_on>x.observed_on||r.observed_on===x.observed_on&&(x.stage_at?Date.parse(r.stage_at)>=Date.parse(x.stage_at):!r.field))){x.stage=r.stage;x.observed_on=r.observed_on;x.stage_at=r.stage_at;}
   if(r.height_cm!==null&&(!x.height_on||(r.height_on>x.height_on||r.height_on===x.height_on&&(!x.height_at||Date.parse(r.height_at)>=Date.parse(x.height_at))))){x.height_cm=r.height_cm;x.height_on=r.height_on;x.height_at=r.height_at;}
   map.set(key,x);
  }
  post('stages',{rows:[...map.values()].map(r=>({block:Number(r.block),row:Number(r.row_no),plant:Number(r.plant),stage:normalizeStage(r.stage),
   observedOn:visitOk(r.observed_on)?r.observed_on:null,heightCm:heightOk(number(r.height_cm))?number(r.height_cm):null,heightOn:visitOk(r.height_on)?r.height_on:null})).filter(x=>valid(x)&&(x.stage||x.heightCm!==null))});
 }
 function confirmRows(rows){
  const stamp=new Date().toISOString();
  const list=rows.map(r=>({...r,height_cm:r.height_cm??null,created_at:stamp}));
  if(mode==='demo')records=[...list,...records].slice(0,6000);
  const fresh=new Map(list.map(r=>[[r.block,r.row_no,r.plant].join('/'),r]));
  pending=[...list,...pending.flatMap(r=>{
   const n=fresh.get([r.block,r.row_no,r.plant].join('/'));
   if(!n||n.observed_on<r.observed_on)return [r];
   const stage=n.stage?null:r.stage,height_cm=n.height_cm!==null?null:r.height_cm;
   return stage||height_cm!==null?[{...r,stage,height_cm}]:[];
  })].slice(0,6000);
  sendStages();
 }
 async function readObservations(){
  const all=[],size=500;
  for(let offset=0;;offset+=size){
   const {data,error}=await db.from(table).select('block,row_no,plant,stage,observed_on,height_cm,created_at,id')
    .or('stage.not.is.null,height_cm.not.is.null').order('observed_on',{ascending:false}).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+size-1);
   if(error)throw error;
   all.push(...(data||[]));if(!data||data.length<size)return demoLatest(all);
  }
 }
 async function fieldStages(){
  if(mode!=='online')return fieldSnapshot;
  const all=[],size=500;
  for(let offset=0;;offset+=size){
   const {data,error}=await db.from('dalbu_field_events').select('id,block,row_no,plant,phenology,observed_on,created_at')
    .eq('kind','assessment').neq('phenology','NO_REGISTRADO')
    .order('observed_on',{ascending:false}).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+size-1);
   if(error)throw error;
   all.push(...(data||[]));if(!data||data.length<size)return demoLatest(all.map(r=>({...r,stage:r.phenology,height_cm:null})));
  }
 }
 async function latest(){
  if(mode==='readonly'||!active)return;
  const ticket=++revision, waiting=pending;
  const field=fieldStages().catch(()=>fieldSnapshot);
  try{
   let data;
   if(mode==='demo')data=demoLatest(records);
   else{
    try{data=await readObservations();}
    catch{
     const result=await db.rpc('dalbu_plant_latest_v2');
     if(result.error)throw result.error;
     data=result.data||[];
    }
   }
   const fields=await field;
   if(ticket!==revision||closed)return;
   snapshot=data;fieldSnapshot=fields;
   // Until the read reflects a confirmed write, keep the local visual update.
   const actual=new Map(snapshot.map(r=>[[r.block,r.row_no,r.plant].join('/'),r]));
   const fieldActual=new Map(fields.map(r=>[[r.block,r.row_no,r.plant].join('/'),r]));
   const attempted=new Set(waiting);
   pending=pending.filter(r=>{
    if(!attempted.has(r))return true;
    const x=(r.fromField?fieldActual:actual).get([r.block,r.row_no,r.plant].join('/'));
    return (r.stage&&!(x?.observed_on>r.observed_on||x?.observed_on===r.observed_on&&(x.stage===r.stage||Date.parse(x.stage_at)>Date.parse(r.created_at))))||
      (r.height_cm!==null&&!(x?.height_on>r.observed_on||x?.height_on===r.observed_on&&(Number(x.height_cm)===r.height_cm||Date.parse(x.height_at)>Date.parse(r.created_at))));
   });
   sendStages();post('stages-ok');
  }catch{if(ticket===revision)post('stages-error');}
 }
 async function history(p){
  if(mode==='demo')return records.filter(r=>match(r,p)).sort(sortByDate).slice(0,8);
  if(mode!=='online')return [];
  const {data,error}=await db.rpc('dalbu_plant_history_v2',{b:p.block,r:p.row,p:p.plant});
  if(!error)return data||[];
  if(!['PGRST202','42883','42501'].includes(error.code))throw error;
  const result=await db.from(table).select('stage,height_cm,observed_on,created_at,notes,photo_data')
   .eq('block',p.block).eq('row_no',p.row).eq('plant',p.plant).order('observed_on',{ascending:false}).order('created_at',{ascending:false}).limit(8);
  if(result.error)throw result.error;
  return result.data||[];
 }
 async function receive(e){
  if(closed||e.origin!==location.origin||e.source!==frame.contentWindow)return;
  const d=e.data;if(!d||d.app!=='dalbu-plant')return;
  if(d.type==='ready'){active=true;post('mode',{mode});void latest();if(mode==='online'&&!timer)timer=setInterval(latest,20000);return;}
  if(!valid(d.p)||!Number.isSafeInteger(d.req)||d.req<0)return;
  if(d.type==='history'){try{post('history',{req:d.req,rows:await history(d.p)});}catch{post('history-error',{req:d.req});}}
  if(d.type!=='save')return;
  if(mode==='readonly'||busy){post('save-error',{req:d.req});return;}
  const stage=d.stage==null?null:d.stage, observed=d.observedOn, height=d.heightCm==null?null:d.heightCm;
  const notes=typeof d.notes==='string'?d.notes.trim():null;
  const photo=d.photo==null?null:d.photo;
  if(!visitOk(observed)||(height!==null&&!heightOk(height))||(stage!==null&&normalizeStage(stage)!==stage)||
     (notes&&notes.length>1000)||(photo!==null&&(typeof photo!=='string'||photo.length>140000||!validPhoto.test(photo)))||
     (!stage&&!notes&&!photo&&height===null)){
   post('save-error',{req:d.req,message:'Revisá la fecha, la altura o los datos del registro.'});return;
  }
  busy=true;
  try{
   const row={block:d.p.block,row_no:d.p.row,plant:d.p.plant,stage,observed_on:observed,height_cm:height,notes:notes||null,photo_data:photo};
   if(mode==='online'){const {error}=await db.from(table).insert(row);if(error){if(error.code==='23514'){post('save-error',{req:d.req,message:'La base no admite el estadio '+(stage||'elegido')+'. No se guardó el registro.'});return;}throw Error();}}
   confirmRows([row]);post('saved',{req:d.req});void latest();
  }catch{post('save-error',{req:d.req});}
  finally{busy=false;}
 }
 const stopField=window.dalbuFieldBridge?.attach(frame,{db,preview,onStage(row){
  if(!normalizeStage(row.phenology))return;
  const entry={...row,fromField:true,stage:row.phenology,height_cm:null,created_at:new Date().toISOString()};
  if(mode==='demo')fieldSnapshot=demoLatest([entry,...fieldSnapshot.map(r=>({...r,created_at:r.stage_at||''}))]);
  if(!pending.some(r=>r.fromField&&match(r,{block:entry.block,row:entry.row_no,plant:entry.plant})&&r.observed_on>entry.observed_on))pending=[entry,...pending.filter(r=>!(r.fromField&&match(r,{block:entry.block,row:entry.row_no,plant:entry.plant})&&r.observed_on<=entry.observed_on))].slice(0,6000);
  sendStages();void latest();
 }});
 const stopBulk=window.dalbuPlantBulk?.attach(frame,{db,preview,refreshStages:latest,refreshField:stopField?.materials,confirmRows});
 const onFocus=()=>void latest();
 window.addEventListener('message',receive);window.addEventListener('focus',onFocus);
 return ()=>{closed=true;stopBulk?.();stopField?.dispose();records=[];if(timer)clearInterval(timer);window.removeEventListener('message',receive);window.removeEventListener('focus',onFocus);};
}});
})();