(() => {
'use strict';
const modes=['symptoms','clear','not_assessable'];
const categories=['plaga','enfermedad','dano','inusual','otra'];
const valid=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
const pos=x=>x&&valid(x.block,1,4)&&valid(x.row_no,1,7)&&valid(x.plant,1,28);
const date=x=>typeof x==='string'&&/^(20\d\d|2100)-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const jpeg=x=>typeof x==='string'&&x.length<=320000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(x);
const table='dalbu_field_events';
const cols='id,block,row_no,plant,observed_on,created_at,kind,status,severity_pct,phenology,category,notes,label';
function verify(d){
 const {kind,block,row_no,plant,observed_on}=d;
 const notes=typeof d.notes==='string'?d.notes.trim():'',label=typeof d.label==='string'?d.label.trim():'';
 const photo_data=d.photo_data??null;
 if(!pos(d)||!date(observed_on)||notes.length>1200||label.length>100||photo_data!==null&&!jpeg(photo_data))return null;
 const row={block,row_no,plant,observed_on,kind,notes:notes||null,photo_data};
 if(kind==='assessment'){
  const {status,severity_pct,phenology}=d;
  if(!modes.includes(status)||!['R1','R2','R3','R4','R5','R6','NO_REGISTRADO'].includes(phenology))return null;
  if(severity_pct!==null&&(status!=='symptoms'||!Number.isFinite(severity_pct)||severity_pct<=0||severity_pct>100))return null;
  return {...row,status,severity_pct,phenology};
 }
 if(kind==='finding'&&categories.includes(d.category)&&(label||notes||photo_data))return {...row,category:d.category,label:label||null};
 return null;
}
window.dalbuFieldBridge=Object.freeze({attach(frame,{db,preview,onStage}){
 const mode=preview?'demo':db?'online':'readonly';
 let demoMaterials=[],records=[],alive=true,busy=false,rev=0,timer,channel,refreshTimer;
 const send=(type,values={})=>{if(alive)frame.contentWindow?.postMessage({app:'dalbu-field',type,...values},location.origin);};
 const check=async promise=>{const {data,error}=await promise;if(error)throw Error(error.message);return data||[];};
 const loadFindingSummary=async()=>{
  const out=[];
  for(let start=0;start<4000;start+=750){
   const page=await check(db.rpc('dalbu_field_finding_summary').order('block').order('row_no').order('plant').order('category').range(start,start+749));
   out.push(...page);if(page.length<750)break;
  }
  return out;
 };
 const same=(a,b)=>a.block===b.block&&a.row_no===b.row_no&&a.plant===b.plant;
 const withoutPhoto=({photo_data,...r})=>r;
 async function snapshot(){
  const ticket=++rev;
  try{
   if(mode==='readonly')return;
   let rows,findings,materials;
   if(mode==='demo'){
    rows=records.filter(x=>x.kind==='assessment').map(withoutPhoto);
    findings=records.filter(x=>x.kind==='finding').map(withoutPhoto);
    materials=demoMaterials;
   }else{
    [rows,findings,materials]=await Promise.all([
      check(db.rpc('dalbu_field_latest')),
      loadFindingSummary(),
      check(db.from('dalbu_plant_materials').select('block,row_no,group_no,material'))
    ]);
   }
   if(ticket===rev)send('snapshot',{rows,findings,materials});
  }catch{if(ticket===rev)send('read-error');}
 }
 const refresh=()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(snapshot,180);};
 async function onMessage(e){
   if(!alive||e.origin!==location.origin||e.source!==frame.contentWindow||e.data?.app!=='dalbu-field')return;
   const d=e.data;
   if(d.type==='ready'){
    send('mode',{mode});void snapshot();
    if(mode==='online'&&!timer){
     timer=setInterval(snapshot,15000);
     channel=db.channel('dalbu-field-monitor').on('postgres_changes',{event:'INSERT',schema:'public',table},refresh)
      .on('postgres_changes',{event:'*',schema:'public',table:'dalbu_plant_materials'},refresh).subscribe();
    }
    return;
   }
   if(d.type==='refresh'){void snapshot();return;}
   if(!Number.isSafeInteger(d.req)||!pos(d.p))return;
   if(d.type==='history'){
    try{
     const rows=mode==='demo'?records.filter(x=>same(x,d.p)).slice(0,12):mode==='online'?await check(db.from(table).select(cols+',photo_data').eq('block',d.p.block).eq('row_no',d.p.row_no).eq('plant',d.p.plant).order('observed_on',{ascending:false}).order('created_at',{ascending:false}).limit(12)):[];
     send('history',{req:d.req,rows});
    }catch{send('history-error',{req:d.req});}
   }
   if(d.type!=='save')return;
   const row=verify({...d.record,...d.p});
   if(!row||mode==='readonly'||busy){send('save-error',{req:d.req});return;}
   busy=true;
   try{
    if(mode==='demo')records.unshift({...row,id:crypto.randomUUID(),created_at:new Date().toISOString()});
    else await check(db.from(table).insert(row));
    if(row.kind==='assessment')onStage?.(row);
    send('saved',{req:d.req});void snapshot();
   }catch{send('save-error',{req:d.req});}
   finally{busy=false;}
 }
 window.addEventListener('message',onMessage);window.addEventListener('focus',refresh);
 return {materials(next){demoMaterials=next;refresh();},dispose(){alive=false;records=[];clearInterval(timer);clearTimeout(refreshTimer);if(channel)db.removeChannel(channel);window.removeEventListener('message',onMessage);window.removeEventListener('focus',refresh);}};
}});
})();
