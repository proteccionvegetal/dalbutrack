'use strict';
// Esta RPC identifica una única edición. Nunca se mezclan las filas de otras bases.
const scope='7a27b03a-ef3c-4dc9-a55e-fca8693d5541';
let api, rights={}, busy=false, epoch=0, ready=false, editRevision, last='', incomplete=false;
let fechaRevision,baseCaptura,fechaCaptura,labelCaptura;
function setBase(){baseCaptura=fechaRevision;fechaCaptura=teamStart;labelCaptura=name(treatment);}
const capturaHabilitada=()=>ready||(!navigator.onLine&&campo.available&&!incomplete&&api.vigente());
const selectedRun=0, campoSession=null, scopeSuffix=()=>'', viewport=()=>null;
const knownReadings=()=>db.r, localForPot=r=>campo.find(r);
const authorLabel=()=> 'Cuenta verificada en servidor';
const capturedWhen=r=>el('small',r.when?' · '+new Date(r.when).toLocaleString('es-AR'):'');
function updateMamR(){
 $('stats-copy-r').disabled=$('stats-r-file').disabled=!db.r.length;
}
$('stats-copy-r').onclick=async()=>{
 try{await navigator.clipboard.writeText(mamStatsR);$('stats-r-status').textContent='Código copiado.'}
 catch{$('stats-r-status').textContent='Usá Descargar .R para guardar el código.'}
};
$('stats-r-file').onclick=()=>download([mamStatsR],'dalbucidex.R','text/plain;charset=utf-8');
function dropReservation(){potReservation=null}
function clearObs(){campo.released();fotoCidex.set(null);$('obs-extra').value='';$('obs-tools').open=false;}
function obsWarning(){
 const prev=earlierRows(db.r,treatment,pot,session)[0];
 const message=obs.warning(prev&&count(prev.b),potCounts.totals(potDraft));
 $('obs-warning').textContent=message;$('obs-warning').hidden=!message;
}
function dirty(){return Boolean(draft()||busy||campo.writing);}
function syncCaptureLock(){
 const blocked=busy||campo.writing||!capturaHabilitada()||!teamStart||incomplete;
 const allowed=editing?rights.editar:rights.cargar;
 for(const id of ['capture','start-data','desk-new-reading']) $(id).disabled=blocked||!rights.cargar;
 $('save').disabled=fotoCidex.loading||blocked||!allowed||!pot||!potCounts.totals(potDraft);
 $('capture-finish').hidden=!!pot;
 $('pot-release').hidden=!pot;
 $('pot-release').textContent=editing?'Cancelar corrección':'Liberar maceta';
 $('save').textContent=editing?'Guardar corrección':'Guardar lectura';
  $('entry').inert=busy||campo.writing;
 if(!ready&&campo.available)$('save').textContent='Dejar pendiente en dispositivo';
 campo.render();
}
function pickPot(n,automatic=false){
 if(busy||editing||!capturaHabilitada()||!rights.cargar||!session||!treatment)return 'cancelled';
 if(db.r.some(x=>x.p===n&&x.t===treatment&&slot(x)===slot(session)))return 'saved';
 if(!automatic&&draft()&&!confirm('¿Descartar la lectura sin guardar?'))return 'cancelled';
 clearDraft();pot=n;setBase();paintPots();stage(3);tell('');return 'opened';
}
function show(next){
 if(busy)return;
 if(next==='entry'&&!editing&&(!rights.cargar||!teamStart))return;
 if(next!=='entry'&&view==='entry'&&dirty()){
   if(!confirm('¿Descartar los cambios sin guardar?'))return;
   clearDraft();pot=0;step=0;
 }
 view=next;syncDeskLanding(next);
 $('entry').hidden=next!=='entry';$('saved').hidden=next!=='saved';
 $('capture').setAttribute('aria-pressed',String(next==='entry'));
 $('ledger').setAttribute('aria-pressed',String(next==='saved'));
 if(next==='saved'){syncLedgerPanels();paintRows();$('saved').scrollIntoView({block:'start'});}
 else closeSheet();
 if(next==='entry'){days();paintChoices();stage(step);window.scrollTo(0,0);}
 syncCaptureLock();
}
function openRecord(x){
 if(!capturaHabilitada()||!rights.editar||!teamStart||busy)return;
 editing=x.id;editRevision=x.version;treatment=x.t;pot=x.p;setBase();
 session={day:x.day,hour:x.hour};$('day').value=x.day;$('hour').value=x.hour;
 potDraft=potCounts.fromEntries(x.b);$('nota').maxLength=2000;
 $('nota').value=obsInfo(x).note;$('obs-extra').value=obsInfo(x).extra??'';
 step=3;paintBugs();show('entry');tell('Corrección · revisión '+editRevision);
}
async function archiveReading(r){
 if(!ready||busy||!rights.borrar||!teamStart||!confirm('¿Archivar esta lectura? Se conserva el historial.'))return;
 await api.guardar('dalbu_cidex_archivar',{p_id:r.id,p_revision:r.version},x=>x===true);
}
async function save(){
 const c=potCounts.totals(potDraft);
 if(fotoCidex.loading||campo.writing||!capturaHabilitada()||busy||!teamStart||!pot||!session||!c||!(editing?rights.editar:rights.cargar))return;
 if(c.missing>1)return tell('La planilla admite hasta un no encontrado.');
 if(baseCaptura!==fechaRevision||labelCaptura!==name(treatment))return tell('Cambió la fecha o el tratamiento. Revisá la ronda antes de enviar.');
 if(!db.t.some(t=>t.id===treatment))return tell('Tratamiento no identificado.');
 const extra=obs.extras(Number($('obs-extra').value));
 if($('obs-extra').value && extra===null)return tell('Revisá las observaciones.');
 const note=obs.encode($('nota').value.trim(),extra);
 if(note.length>2000)return tell('Acortá la nota.');
 const row={t:treatment,p:pot,...session},edit=!!editing;
 const datos={
   p_id:editing||null,p_revision:edit?editRevision:null,p_dia:row.day,p_hora:row.hour,
   p_tratamiento:name(treatment),p_maceta:pot,p_vivos:c.alive,p_en_planta:c.on,
   p_muertos:c.dead,p_no_encontrados:c.missing,p_nota:note
 };
 let ok=false;
 if(campo.available){
   const record=await campo.persist('pending',datos);
   if(!record)return;
   if(ready&&navigator.onLine)ok=await campo.send(record);
   if(!api.vigente())return;
   if(!ok)$('local-notice').textContent='Pendiente en dispositivo. Revisá la planilla y usá En dispositivo para verificar el envío.';
 }else{
 const adjunto=fotoCidex.data;
 const args=adjunto?{p_usuario:api.usuario(),p_operacion:uid(),p_inicio:fechaRevision,p_datos:datos,p_foto:adjunto}:datos;
 ok=await api.guardar(adjunto?'dalbu_cidex_enviar':'dalbu_cidex_guardar',args,result=>{const r=Array.isArray(result)?result[0]:result;
   return !!r?.id && Number.isInteger(r.revision) && (!edit||(r.id===editing&&r.revision===editRevision+1));});
 if(!ok)return;
 }
 clearDraft();pot=0;step=2;
 if(edit){show('saved');tell(ok?'Corrección guardada.':'Corrección pendiente en el dispositivo.');return}
 paintPots();stage(2);
 if(capturaHabilitada())await advanceAfterSave(row,epoch,!ok);
}
function adapt(rows){
 const labels=new Map(), seen=new Set(), list=[];
 if(!Array.isArray(rows))throw Error();
 for(const r of rows){
   if(!r.tratamiento?.trim()||!r.id||!Number.isInteger(r.revision)||!Number.isInteger(r.dia)||!Number.isInteger(r.maceta))throw Error();
   const id=r.tratamiento.toLowerCase();
   if(labels.has(id)&&labels.get(id)!==r.tratamiento)throw Object.assign(Error(),{code:'AMBIGUA'});
   labels.set(id,r.tratamiento);
   const b=potCounts.toEntries({alive:r.vivos,on:r.en_planta,missing:r.no_encontrados});
   const item={id:r.id,version:r.revision,t:id,p:r.maceta,day:r.dia,hour:r.hora.slice(0,5),b,note:r.nota||'',when:r.registrado_en,date:r.registrado_en};
   if(!b||count(b).dead!==r.muertos||seen.has(krecord(item)))throw Object.assign(Error(),{code:'AMBIGUA'});
   seen.add(krecord(item));list.push(item);
 }
 return {r:list,t:[...labels].map(([id,name])=>({id,name})).sort((a,b)=>a.name.localeCompare(b.name,'es'))};
}
$('save').onclick=save;
$('table-back').onclick=()=>show('start');
$('filter').onchange=paintRows;
$('csv').onclick=exportCsv;$('xlsx').onclick=exportXlsx;
$('fs').onclick=$('real-app-full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.().catch(()=>tell('Pantalla completa no disponible.'));
$('entry').addEventListener('input',()=>{if(!busy&&dirty())tell('Borrador · sin guardar')});
$('insects').addEventListener('click',()=>{syncCaptureLock();if(dirty())tell('Borrador · sin guardar')});
$('pot-release').addEventListener('click',e=>{
 if(!editing)return;e.stopImmediatePropagation();if(busy)return;
 if(confirm('¿Descartar la corrección?')){clearDraft();pot=0;step=0;show('saved');}
},true);
$('entry').addEventListener('click',e=>{
 if(editing&&e.target.closest('.msteps button[id^=s]'))e.stopImmediatePropagation();
},true);
abrirEnsayo(scope,{
 iniciar:a=>{api=a},sucio:dirty,cerrar:()=>campo.close(),
 leer:rpc=>rpc('dalbu_cidex_lecturas'),
 mostrar(rows,role,start){
   const signature=JSON.stringify([rows,role,start]);
   if(signature===last)return;
   const next=adapt(rows);
   fechaRevision=start.revision;rights=role;canArchive=role.borrar;teamStart=start.fecha||'';
   incomplete=rows.length>=1000||rows.some(x=>x.maceta>5||x.dia>999);
   db=next;days();paintChoices();paintRows();
   if(view==='entry')paintHistory();
   $('sin-catalogo').hidden=!!db.t.length;
   if(!teamStart)tell('Se necesita una fecha autorizada para iniciar la toma.');
   else if(incomplete)tell('Hay registros fuera del alcance de la grilla original. Captura bloqueada.');
   else if(editing&&!db.r.some(x=>x.id===editing&&x.version===editRevision))tell('La lectura cambió. Cancelá la corrección para ver la nueva revisión.');
   else if(!last)show('start');
   last=signature;
 },
 controles(enabled,role,date,pending){ready=enabled&&!incomplete;busy=pending;syncCaptureLock();if(ready)void campo.enable();}
});
