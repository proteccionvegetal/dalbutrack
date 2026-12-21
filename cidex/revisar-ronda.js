(function (root) {
 'use strict';
 const pots=[1,2,3,4,5], slots=new Set(pots);
 function review(treatments, readings, pending, matchesRound) {
  const result={total:treatments.length*pots.length,saved:0,pending:0,missing:0,conflicts:0,groups:[]};
  for(const {id} of treatments){
   const seen=new Set(readings.filter(r=>r.t===id&&matchesRound(r)&&slots.has(r.p)).map(r=>r.p));
   const queued=new Map(pending.filter(x=>x.treatment===id&&slots.has(Number(x.pot))).map(x=>[Number(x.pot),x.state]));
   const group={id,saved:[],pending:[],missing:[],conflicts:[]};
   for(const p of pots){
    if(seen.has(p))group.saved.push(p);
    else if(queued.has(p))group.pending.push(p);
    else group.missing.push(p);
    if(queued.has(p)&&(seen.has(p)||queued.get(p)==='conflict'))group.conflicts.push(p);
   }
   for(const key of ['saved','pending','missing','conflicts'])result[key]+=group[key].length;
   result.groups.push(group);
  }
  return result;
 }
 // Add only the latest correction reason to the backend's existing bounded note.
 // Real editor identity is existing server-supplied edited_by, never a value here.
 const prefix='[MC:motivo-v1] ', reasonLimit=100;
 function encodeReason(note,reason){
  return prefix+JSON.stringify(reason.trim())+'\n'+(note||'');
 }
 // Preserve the device's original capture instant through edits and offline replay.
 // The prefix is nested inside the correction envelope (if any), then outside
 // free text or extra-insect metadata. Untagged historical rows stay unknown.
 const capturePrefix='[MC:h1] ', minCapture=Date.UTC(2000,0,1), maxCapture=Date.UTC(2300,0,1);
 const validCapture=at=>Number.isSafeInteger(at)&&at>=minCapture&&at<maxCapture;
 function withCaptureTime(note,at){
  note=note||'';
  return validCapture(at)?capturePrefix+at.toString(36)+'\n'+note:
    note.startsWith(capturePrefix)?capturePrefix+'-\n'+note:note;
 }
 function captureMetadata(note,reason){
  if(!note.startsWith(capturePrefix))return {note,reason};
  const m=note.slice(capturePrefix.length).match(/^(-|[0-9a-z]{8,9})(?:\r?\n|$)/);
  if(!m)return {note,reason};
  const rest=note.slice(capturePrefix.length+m[0].length);
  if(m[1]==='-')return {note:rest,reason};
  const at=parseInt(m[1],36);
  return validCapture(at)&&at.toString(36)===m[1]?{note:rest,reason,capturedAt:at}:{note,reason};
 }
 function decodeReason(row){
  const note=row?.note||'';
  if(!row?.edited_by||!note.startsWith(prefix))return captureMetadata(note,'');
  const end=note.indexOf('\n');
  try{
   const reason=JSON.parse(note.slice(prefix.length,end<0?note.length:end));
   if(typeof reason==='string'&&reason.trim()&&reason.length<=reasonLimit)
    return captureMetadata(end<0?'':note.slice(end+1),reason);
  }catch{}
  return captureMetadata(note,'');
 }
 const argentinaClock=new Intl.DateTimeFormat('es-AR',{
  timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
 });
 const captureLabel=at=>validCapture(at)?argentinaClock.format(at):'No registrada';
 const captureISO=at=>validCapture(at)?new Date(at).toISOString():'';
 const api={review,encodeReason,decodeReason,reasonLimit,withCaptureTime,captureLabel,captureISO};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.MambrinRoundReview=Object.freeze(api);
})(globalThis);
