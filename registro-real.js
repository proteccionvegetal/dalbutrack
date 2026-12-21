(() => {
'use strict';
const $=id=>document.getElementById(id), status=$('estado'), journal=$('cuaderno'), panel=$('captura'), form=$('registro');
const fields=[$('fecha'),$('referencia'),$('observacion')], list=$('lista'), modal=$('confirmar');
const startPanel=$('inicio-panel'), startForm=$('inicio-form'), startDate=$('inicio-fecha'), startModal=$('inicio-confirmar'), startStatus=$('inicio-estado');
let start=null, startBase='', startRevision=null;
const modules=Object.freeze({
 cidex:{id:'7a27b03a-ef3c-4dc9-a55e-fca8693d5541',name:'DalbuCidex'},
 bacter:{id:'37a34d12-fb56-437d-a3d8-ff394791bd0f',name:'Dalbubacter'}
});
const key=new URLSearchParams(location.search).get('ensayo'), trial=Object.hasOwn(modules,key)?modules[key]:null;
function bridge(){
 try{
  if(parent===window||parent.location.origin!==location.origin)return null;
  return parent.dalbuSesionParaModulo?.(window)||null;
 }catch{return null;}
}
const client=trial&&bridge();
let cidex=null,bacter=null;
let uid=null, rights=null, editing=null, target=null, baseline='', busy=false, epoch=0, refreshed=0, subscription, timer;
const say=message=>{status.textContent=message;};
const content=()=>JSON.stringify(fields.map(e=>e.value));
const dateDirty=()=>!startForm.hidden&&startDate.value!==startBase;
const entryDirty=()=>!panel.hidden&&content()!==baseline;
Object.defineProperty(window,'dalbuRealSinGuardar',{value:()=>busy||entryDirty()||dateDirty()||!!cidex?.dirty()||!!bacter?.dirty()});
const validId=id=>typeof id==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
const authDenied=error=>['42501','PGRST301','PGRST302','PGRST303'].includes(error?.code)||[401,403].includes(error?.status);
function clearEditor(){
 editing=null; baseline=''; form.reset(); panel.hidden=true;
}
function hide(message){
 epoch++; rights=null; cidex?.reset();bacter?.reset(); target=null; busy=false; journal.hidden=true; list.replaceChildren(); clearEditor(); if(modal.open)modal.close(); clearStart(); say(message);
}
function release(message){
 hide(message);uid=null;
 if(timer)clearInterval(timer);
 subscription?.unsubscribe?.();
}
function lock(enabled){
 fields.forEach(e=>{e.disabled=enabled;});for(const id of ['nuevo','guardar','cancelar'])$(id).disabled=enabled;
 refreshStartControls();cidex?.renderControls();bacter?.renderControls();
}
function clearStart(){
 start=null;startBase='';startRevision=null;startDate.value='';startForm.hidden=true;startPanel.hidden=true;
 $('inicio-autorizar').hidden=true;startStatus.textContent='';
 if(startModal.open){startModal.returnValue='';startModal.close();}
}
function refreshStartControls(){
 $('inicio-autorizar').disabled=busy;
 startDate.disabled=busy;
 $('inicio-restablecer').disabled=busy||(!dateDirty()&&startRevision===start?.revision);
 $('inicio-guardar').disabled=busy||!start?.puede_fijar||startRevision!==start.revision||!dateDirty()||!startDate.value;
}
function displayStart(record,message){
 const edited=dateDirty();
 start=record;
 startPanel.hidden=false;
 $('inicio-vigente').textContent=!record?'No pude consultar la fecha de inicio.':record.fecha?'Fecha registrada: '+record.fecha.split('-').reverse().join('/'):'Todavía no se fijó una fecha.';
 $('inicio-autorizar').hidden=!rights?.admin||!record||record.puede_fijar;
 if(!rights?.admin&&startModal.open){startModal.returnValue='';startModal.close();}
 if(!record?.puede_fijar){
  startForm.hidden=true;startDate.value='';startBase='';startRevision=null;
 }else{
  startForm.hidden=false;
  if(!edited){startBase=record.fecha||'';startDate.value=startBase;startRevision=record.revision;}
 }
 if(message!==undefined){startStatus.textContent=message;}
 else if(edited&&record?.puede_fijar&&record.revision!==startRevision){
  startStatus.textContent='La fecha cambió en otro equipo. Tocá «Deshacer cambio» para revisar la versión vigente antes de volver a editar.';
 }
 refreshStartControls();
}
async function writeStart(name,args,success){
 if(!rights?.ver||busy||client!==bridge())return;
 const turn=epoch;
 busy=true;lock(true);startStatus.textContent='Enviando el cambio…';
 let message;
 try{
  const result=await client.rpc(name,args);
  if(turn!==epoch||client!==bridge())return;
  if(result.error||result.data!==true){
   message=authDenied(result.error)?'No hay autorización vigente para fijar la fecha.':result.error?.code==='40001'?'La fecha o el permiso cambiaron. Revisá la versión vigente.':'No pude confirmar el cambio. Revisá la fecha antes de volver a intentar.';
  }else{
   startDate.value=startBase;
   message=success;
  }
  await refresh('',message);
 }catch{
  if(turn===epoch){startStatus.textContent='No pude confirmar el cambio. Revisá la conexión y la fecha vigente.';}
 }finally{
  if(turn===epoch){busy=false;lock(false);}
 }
}
function localDay(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
function edit(entry){
 if(!rights?.ver||busy||(entry?!rights.editar:!rights.cargar))return;
 if(entryDirty()&&!confirm('¿Descartar los cambios sin guardar?'))return;
 lock(false);editing=entry;
 $('form-titulo').textContent=entry?'Editar nota':'Nueva nota';
 fields[0].value=entry?.fecha||localDay();fields[1].value=entry?.referencia||'';fields[2].value=entry?.observacion||'';
 baseline=content();panel.hidden=false;fields[1].focus();
}
function button(text,callback){
 const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=callback;return b;
}
function render(items){
 list.replaceChildren();$('vacio').hidden=items.length>0;
 for(const entry of items){
  const li=document.createElement('li'), ref=document.createElement('strong'), day=document.createElement('time'), detail=document.createElement('p');
  ref.textContent=entry.referencia;day.dateTime=entry.fecha;day.textContent=entry.fecha.split('-').reverse().join('/');detail.textContent=entry.observacion||'';
  const heading=document.createElement('p');heading.append(ref,' · ',day);li.append(heading,detail);
  const actions=document.createElement('div');actions.className='actions';
  if(rights.editar)actions.append(button('Editar',()=>edit(entry)));
  if(rights.borrar)actions.append(button('Archivar',()=>{if(busy||!rights?.borrar)return;target=entry;modal.returnValue='';modal.showModal();}));
  if(actions.childElementCount)li.append(actions);
  list.append(li);
 }
}
async function refresh(message='',startMessage){
 const request=++refreshed, turn=epoch;let result, access, rows;
 const stale=()=>request!==refreshed||turn!==epoch;
 if(!client||client!==bridge()){release('Entrá desde DalbuTrack para consultar el ensayo.');return;}
 try{
  result=await client.auth.getUser();
  if(stale())return;
  const user=result.data?.user;
  if(result.error||!user||user.is_anonymous||!user.email_confirmed_at){hide('No se pudo verificar la sesión para este ensayo.');return;}
  if(uid&&uid!==user.id){release('La sesión cambió. Volvé a abrir el ensayo desde DalbuTrack.');return;}
  uid=user.id;
  access=await client.rpc('dalbu_real_acceso');
  if(stale())return;
  const row=Array.isArray(access.data)?access.data.find(r=>r.ensayo_id===trial.id):null;
  if(access.error||row?.ver!==true){hide('Tu cuenta no tiene acceso a este ensayo o no se pudo verificar.');return;}
  const resultPair=await Promise.allSettled([client.rpc('dalbu_real_listar',{p_ensayo:trial.id}),client.rpc('dalbu_real_inicio',{p_ensayo:trial.id})]);
  rows=resultPair[0].status==='fulfilled'?resultPair[0].value:{};
  const inicio=resultPair[1].status==='fulfilled'?resultPair[1].value:{};
  if(stale())return;
  if(authDenied(inicio.error)){hide('La sesión no tiene acceso a este ensayo.');return;}
  if(stale())return;
  if(rows.error||!Array.isArray(rows.data)){hide('No se pudo consultar el ensayo con esta sesión.');return;}
  const items=rows.data.filter(item=>validId(item.id)&&Number.isInteger(item.revision)&&typeof item.fecha==='string'&&typeof item.referencia==='string'&&typeof item.observacion==='string');
  if(items.length!==rows.data.length){hide('No se pudo validar la planilla del ensayo.');return;}
  rights={ver:true,cargar:row.cargar===true,editar:row.editar===true,borrar:row.borrar===true,admin:row.admin===true};
  const actual=Array.isArray(inicio.data)&&inicio.data.length===1?inicio.data[0]:null;
  const validStart=actual&&(actual.fecha===null||(typeof actual.fecha==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(actual.fecha)))&&Number.isInteger(actual.revision)&&actual.revision>=0&&typeof actual.puede_fijar==='boolean';
  displayStart(validStart?actual:null,startMessage);cidex?.setAccess(rights,validStart?actual:null);bacter?.setAccess(rights,validStart?actual:null);
  if(!panel.hidden&&(editing?!rights.editar:!rights.cargar))clearEditor();
  if(modal.open&&!rights.borrar){target=null;modal.close();}
  journal.hidden=false;$('nuevo').hidden=!rights.cargar;$('rol').textContent=rights.cargar||rights.editar||rights.borrar?'Acceso autorizado':'Solo lectura';
  render(items);say(message);
 }catch{if(!stale())hide('No se pudo verificar el acceso. Volvé a abrir el ensayo cuando tengas conexión.');}
}
async function write(name,args,success,next){
 if(!rights||busy||client!==bridge())return;
 const turn=epoch;busy=true;lock(true);
 try{
  const result=await client.rpc(name,args);
  if(turn!==epoch||client!==bridge())return;
  if(result.error){
   if(authDenied(result.error)){await refresh('No hay permiso vigente para realizar esa acción.');return;}
   say('No pude confirmar el cambio. Revisá la planilla antes de volver a intentar.');return;
  }
  next?.();await refresh(success);
 }catch{if(turn===epoch)say('No pude confirmar el cambio. Revisá tu conexión y la planilla antes de reintentar.');}
 finally{if(turn===epoch){busy=false;lock(false);}}
}
if(trial){$('titulo').textContent=trial.name;document.title=trial.name+' · Registro privado';}
if(!client){hide('Entrá desde DalbuTrack para consultar el ensayo.');return;}
if(key==='cidex'){
 $('lista-titulo').textContent='Notas del ensayo';$('nuevo').textContent='Nueva nota';
 $('vacio').textContent='Todavía no hay notas en esta edición.';
 if(typeof window.dalbuPrepararCidex==='function')cidex=window.dalbuPrepararCidex({
  client,current:()=>client===bridge()&&!!rights?.ver,busyGlobal:()=>busy,
  onDenied:()=>hide('No se pudo comprobar el acceso a DalbuCidex. Volvé a abrir el ensayo.')
 });
 delete window.dalbuPrepararCidex;
}
if(key==='bacter'&&typeof window.dalbuPrepararBacter==='function'){
 $('lista-titulo').textContent='Notas del ensayo';$('nuevo').textContent='Nueva nota';
 $('vacio').textContent='Todavía no hay notas en esta edición.';
 bacter=window.dalbuPrepararBacter({
  client,current:()=>client===bridge()&&!!rights?.ver,busyGlobal:()=>busy,
  onDenied:()=>hide('No se pudo comprobar el acceso a Dalbubacter. Volvé a abrir el ensayo.')
 });
}
delete window.dalbuPrepararBacter;
startDate.oninput=refreshStartControls;
$('inicio-restablecer').onclick=()=>{
 if(!start?.puede_fijar||busy)return;
 startDate.value=startBase;
 displayStart(start,'');
};
$('inicio-autorizar').onclick=()=>{
 if(!rights?.admin||!start||start.puede_fijar||busy)return;
 startModal.returnValue='';startModal.showModal();
};
startModal.onclose=()=>{
 if(startModal.returnValue==='autorizar'&&rights?.admin&&start&&!start.puede_fijar)
  void writeStart('dalbu_real_autorizar_inicio',{p_ensayo:trial.id,p_perfil:null,p_correo_confirmado:null},'Autorización vigente para un guardado.');
};
startForm.onsubmit=event=>{
 event.preventDefault();
 if(!start?.puede_fijar||startRevision!==start.revision||!dateDirty()||!startDate.value)return;
 void writeStart('dalbu_real_fijar_inicio',{p_ensayo:trial.id,p_revision:startRevision,p_fecha:startDate.value},'Fecha de inicio guardada. La autorización ya se usó.');
};
$('nuevo').onclick=()=>edit(null);
$('cancelar').onclick=()=>{if(!entryDirty()||confirm('¿Descartar los cambios sin guardar?'))clearEditor();};
form.onsubmit=event=>{
 event.preventDefault();
 if(!rights||busy||(editing?!rights.editar:!rights.cargar))return;
 if(!fields[1].value.trim()){say('Escribí una referencia para este registro.');fields[1].focus();return;}
 void write('dalbu_real_guardar',{p_ensayo:trial.id,p_id:editing?.id??null,p_revision:editing?.revision??null,p_fecha:fields[0].value,p_referencia:fields[1].value.trim(),p_observacion:fields[2].value.trim()},'Registro guardado.',clearEditor);
};
modal.onclose=()=>{
 const entry=target;target=null;
 if(modal.returnValue==='archivar'&&entry&&rights?.borrar)void write('dalbu_real_archivar',{p_ensayo:trial.id,p_id:entry.id,p_revision:entry.revision},'Registro archivado.',()=>{if(editing?.id===entry.id)clearEditor();});
};
try{subscription=client.auth.onAuthStateChange((event,session)=>{
 if(event==='SIGNED_OUT'||(event!=='INITIAL_SESSION'&&uid&&session?.user?.id!==uid))release('La sesión terminó. Volvé a ingresar en DalbuTrack.');
})?.data?.subscription;}catch{release('No se pudo comprobar la sesión.');return;}
void refresh();
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&uid&&!busy)void refresh();});
timer=setInterval(()=>{if(uid&&!document.hidden&&!busy)void refresh();},20000);
})();
