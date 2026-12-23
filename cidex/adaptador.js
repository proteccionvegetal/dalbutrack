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
let mamAbbott,mamSurvival;
function updateMamR(){
 $('stats-copy-r').disabled=$('stats-r-file').disabled=!db.r.length;
 const panel=$('stats-abbott');
 if(!panel||!window.LemarR)return;
 const config={
  title:'Mortalidad corregida (Abbott) · R', scriptUrl:'./abbott.R?v=survival1',
  outputs:[{file:'dalbucidex-abbott.csv',label:'Mortalidad observada y corregida por ronda',type:'csv'},{file:'dalbucidex-abbott.svg',label:'Curvas de mortalidad corregida por ronda',type:'svg'}],
  getInput(){
   const o=summarizeMamStats(db.r); if(!o.data.length)return null;
   const controls=orderedTreatments().filter(isControlTreatment);
   const classification=id=>controls.length===1?(id===controls[0].id?'testigo':'tratado'):
    controls.length?'ambiguo':'sin_testigo';
   const lookup=new Map(o.rounds);
   // Only readings already present in the authorized view, never profiles or notes.
   return {csv:window.LemarR.csv(['Id','Tratamiento','Ronda','Minuto','Rol','Maceta','Vivos','Muertos','No_encontrados'],
    o.data.map(p=>[p.id,p.label,lookup.get(p.minute),p.minute,classification(p.id),p.pot,p.alive,p.dead,p.missing]))};
  },
  runCode:'d <- read.csv2("/tmp/lemar/input.csv", dec=".", check.names=FALSE, colClasses="character"); for (k in c("Minuto","Vivos","Muertos","No_encontrados")) d[[k]] <- as.numeric(d[[k]]); dir.create("/tmp/lemar/out", showWarnings=FALSE); o <- cidex_abbott(d); write.csv(o, "/tmp/lemar/out/dalbucidex-abbott.csv", row.names=FALSE, na=""); cidex_abbott_svg(o, "/tmp/lemar/out/dalbucidex-abbott.svg")'
 };
 mamAbbott ||= window.LemarR.mount(panel,config);
 mamSurvival ||= window.LemarR.mountSurvival?.(panel,{...config,runCode:'d <- read.csv2("/tmp/lemar/input.csv",dec=".",check.names=FALSE,colClasses="character"); for(k in c("Minuto","Vivos","Muertos","No_encontrados"))d[[k]]<-as.numeric(d[[k]]); cidex_supervivencia(d,"/tmp/lemar/out")'});
 mamAbbott.update();mamSurvival?.update();
}
async function mamStatsFullR(){
 const res=await fetch('./abbott.R?v=survival1',{credentials:'same-origin'});
 if(!res.ok)throw Error('No se pudo leer el script actualizado.');
 const r=await res.text();
 return mamStatsR+'\n'+r+'\n# Supervivencia con los conteos del CSV, sin reconstruir identidades.\n'+
  'z <- data.frame(Grupo=d$Tratamiento,Unidad=d$Unidad,Hora=d$Horas_desde_primera,Vivos=d$Vivos,Muertos=d$Muertos,Faltan=d$No_encontrados)\n'+
  'dalbu_supervivencia(dalbu_cohortes(z,n_previsto=5L),"resultados-supervivencia","Cidex: horas desde primera ronda; cohortes de cinco.")\n';
}
$('stats-copy-r').onclick=async()=>{
 try{await navigator.clipboard.writeText(await mamStatsFullR());$('stats-r-status').textContent='Código copiado.'}
 catch{$('stats-r-status').textContent='Usá Descargar .R para guardar el código actualizado.'}
};
$('stats-r-file').onclick=async()=>{
 try{download([await mamStatsFullR()],'dalbucidex.R','text/plain;charset=utf-8')}
 catch{$('stats-r-status').textContent='No se pudo descargar el código actualizado. Reintentá.'}
};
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
 if(db.t.find(t=>t.id===treatment)?.archived){tell('El tratamiento está archivado. Elegí otro.');return 'cancelled';}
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
 if(!editing&&db.t.find(t=>t.id===treatment)?.archived)return tell('El tratamiento está archivado. Elegí otro.');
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
function adapt(rows,catalogo=[]){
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
 const meta=new Map();
 for(const row of catalogo){
   if(typeof row?.nombre!=='string'||!row.nombre.trim())throw Error('Catálogo no válido');
   const key=row.nombre.toLowerCase();
   if(!labels.has(key))labels.set(key,row.nombre);
   meta.set(key,row);
 }
 return {r:list,t:[...labels].map(([id,name])=>{const t=meta.get(id);return {
   id,name,label:t?.etiqueta||name,archived:t?.archivado===true,revision:t?.revision
 };}).sort((a,b)=>a.label.localeCompare(b.label,'es'))};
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
let catalogAvailable=false, catalogSending=false, catalogEdit=null;
const catalogDialog=$('cidex-catalog'), catalogName=$('cidex-catalog-name'),catalogStatus=$('cidex-catalog-status');
function catalogControls(){
 for(const id of ['cidex-open-catalog','cidex-open-catalog-entry']){
   $(id).hidden=!rights.admin||!catalogAvailable;
   $(id).disabled=busy||!navigator.onLine||!api?.vigente();
 }
 $('cidex-catalog-submit').disabled=catalogSending||busy||!rights.admin||!catalogAvailable||!navigator.onLine||!api?.vigente();
 $('cidex-catalog-close').disabled=catalogSending;
 catalogName.disabled=catalogSending;
 for(const b of $('cidex-catalog-list').querySelectorAll('button')){
   b.disabled=catalogSending||busy||!rights.admin||!navigator.onLine||!api?.vigente();
 }
}
function setCatalogEdit(t=null){
 catalogEdit=t;
 catalogName.value=t?.label||'';
 $('cidex-catalog-submit').textContent=t?'Guardar nombre':'Guardar tratamiento';
 $('cidex-catalog-cancel-edit').hidden=!t;
}
$('cidex-catalog-cancel-edit').onclick=()=>{setCatalogEdit();catalogStatus.textContent='';catalogName.focus()};
function renderCatalog(){
 $('cidex-catalog-list').replaceChildren(...db.t.map(t=>{
   const li=el('li');li.append(el('strong',t.label+(t.archived?' · Archivado':'')));
   if(!Number.isInteger(t.revision))return li;
   const actions=el('div');actions.className='cidex-catalog-actions';
   actions.append(btn('Modificar',()=>{setCatalogEdit(t);catalogStatus.textContent='Editando: '+t.label;catalogName.focus()}),
     btn(t.archived?'Restaurar':'Quitar',()=>void archiveTreatment(t)));
   li.append(actions);return li;
 }));
}
async function archiveTreatment(t){
 if(catalogSending||busy||!rights.admin||!navigator.onLine||!api?.vigente())return;
 if(!t.archived&&!confirm('¿Quitar «'+t.label+'» de Toma de datos? Se conservan sus lecturas y podrás restaurarlo.'))return;
 catalogSending=true;catalogControls();catalogStatus.textContent='Guardando…';
 try{
   const ok=await api.guardar('dalbu_cidex_editar_tratamiento',{p_clave:t.id,p_revision:t.revision,p_etiqueta:null,p_archivado:!t.archived},r=>r===true);
   if(!api.vigente())return;
   if(ok&&catalogEdit?.id===t.id)setCatalogEdit();
   catalogStatus.textContent=ok?(t.archived?'Tratamiento restaurado.':'Tratamiento archivado. Sus lecturas se conservan.'):'No se confirmó. Actualizá la lista antes de reintentar.';
 }finally{catalogSending=false;if(api?.vigente())catalogControls()}
}
function openCatalog(){
 if(!rights.admin||!catalogAvailable||busy||!api?.vigente())return;
 setCatalogEdit();catalogStatus.textContent='';
 catalogDialog.showModal();catalogName.focus();
}
$('cidex-open-catalog').onclick=$('cidex-open-catalog-entry').onclick=openCatalog;
$('cidex-catalog-close').onclick=()=>catalogDialog.close();
catalogDialog.addEventListener('cancel',e=>{if(catalogSending)e.preventDefault()});
$('cidex-catalog-form').onsubmit=async e=>{
 e.preventDefault();
 const nombre=catalogName.value.trim(),key=nombre.toLowerCase();
 if($('cidex-catalog-submit').disabled)return;
 if(!nombre||nombre.length>120||/[\x00-\x1f\x7f]/.test(nombre)){catalogStatus.textContent='Ingresá un nombre válido.';return}
 if(db.t.some(t=>t.id!==catalogEdit?.id&&(t.id===key||t.label.toLowerCase()===key))){catalogStatus.textContent='Ese tratamiento ya figura en el ensayo.';return}
 catalogSending=true;catalogControls();catalogStatus.textContent='Guardando…';
 try{
   const changing=catalogEdit;
   const ok=changing?await api.guardar('dalbu_cidex_editar_tratamiento',{p_clave:changing.id,p_revision:changing.revision,p_etiqueta:nombre,p_archivado:null},r=>r===true):
     await api.guardar('dalbu_cidex_agregar_tratamiento',{p_nombre:nombre},r=>typeof r==='string'&&r.toLowerCase()===key);
   if(!api.vigente())return;
   if(!ok){catalogStatus.textContent='No se confirmó el guardado. Revisá la conexión y los permisos.';return}
   setCatalogEdit();
   catalogStatus.textContent=changing?'Nombre modificado.':db.t.some(t=>t.id===key)?'Guardado. Ya aparece en Toma de datos.':'Guardado. La lista se actualizará al sincronizar.';
 }finally{
   catalogSending=false;if(api?.vigente())catalogControls();
 }
};
async function leerCatalogo(rpc){
 try{return await rpc('dalbu_cidex_catalogo_v2')}
 catch(e){if(!['PGRST202','42883'].includes(e.code))throw e}
 try{return await rpc('dalbu_cidex_catalogo')}
 catch(e){if(['PGRST202','42883'].includes(e.code))return null;throw e}
}
abrirEnsayo(scope,{
 iniciar:a=>{api=a},sucio:dirty,cerrar:()=>campo.close(),
 leer:rpc=>Promise.all([rpc('dalbu_cidex_lecturas'),leerCatalogo(rpc)]),
 mostrar([rows,catalog],role,start){
   const signature=JSON.stringify([rows,catalog,role,start]);
   if(signature===last)return;
   if(catalog!==null&&!Array.isArray(catalog))throw Error('Catálogo no válido');
   const next=adapt(rows,catalog??[]);
   catalogAvailable=catalog!==null;
   fechaRevision=start.revision;rights=role;canArchive=role.borrar;teamStart=start.fecha||'';
   incomplete=rows.length>=1000||rows.some(x=>x.maceta>5||x.dia>999);
   db=next;days();paintChoices();paintRows();
   if(view==='entry')paintHistory();
   $('sin-catalogo').hidden=!!activeTreatments().length;
   renderCatalog();
   if(!rights.admin&&catalogDialog.open)catalogDialog.close();
   catalogControls();
   if(!teamStart)tell('Se necesita una fecha autorizada para iniciar la toma.');
   else if(incomplete)tell('Hay registros fuera del alcance de la grilla original. Captura bloqueada.');
   else if(editing&&!db.r.some(x=>x.id===editing&&x.version===editRevision))tell('La lectura cambió. Cancelá la corrección para ver la nueva revisión.');
   else if(!last)show('start');
   last=signature;
 },
 controles(enabled,role,date,pending){ready=enabled&&!incomplete;busy=pending;syncCaptureLock();catalogControls();if(ready)void campo.enable();}
});
