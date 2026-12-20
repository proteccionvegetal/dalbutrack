(() => {
'use strict';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const tz=new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Buenos_Aires',dateStyle:'short',timeStyle:'short'});
const time=v=>{const d=new Date(v||'');return Number.isFinite(d.valueOf())?tz.format(d):'—';};
function duration(v){
 const s=Math.max(0,Number(v)||0),h=Math.floor(s/3600),m=Math.floor((s%3600)/60);
 return h?h+' h '+m+' min':m?m+' min':Math.floor(s)+' s';
}
const actions={INSERT:'Cargó',UPDATE:'Modificó',DELETE:'Eliminó',insert:'Cargó',update:'Modificó',delete:'Eliminó'};
const records={monitoreos:'un monitoreo',puntos:'un punto del mapa',dalbu_plant_observations:'un registro de planta',dalbu_plant_materials:'una asignación de híbrido',dalbu_field_events:'una evaluación o hallazgo'};
const avatarOk=s=>typeof s==='string'&&s.length<200030&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(s);
const button=(name,handler)=>{const b=el('button',name);b.type='button';b.addEventListener('click',handler);return b;};
function mount(host,{client,scope,scopeLabel,userId,name,avatar,signOut}){
 if(!host||!client||!scope||!userId)return null;
 let closed=false,sessionId=null,pulsePending=null,presenceBusy=false,panel='people',seen=[],panelEpoch=0,disposeChat,historyBefore=null,auditCursor=null;
 const wrap=el('div');wrap.className='dal-live-tools';
 const identity=el('div');identity.className='dal-live-identity';
 const fallback=el('span',String(name||'Integrante').trim().split(/\s+/).slice(0,2).map(w=>[...w][0]).join('').toUpperCase()||'I');fallback.className='dal-live-avatar';
 if(avatarOk(avatar)){
  const img=el('img');img.className='dal-live-avatar';img.alt='';img.src=avatar;
  img.addEventListener('error',()=>img.replaceWith(fallback),{once:true});identity.append(img);
 }else identity.append(fallback);
 const display=el('strong',name||'Integrante');identity.append(display);
 const dialog=el('dialog');dialog.className='dal-live-dialog';dialog.setAttribute('aria-label','Equipo y actividad');
 const launch=button('Equipo',open);launch.className='dal-live-open';launch.setAttribute('aria-haspopup','dialog');
 const bar=el('header');bar.append(el('h2','Equipo del ensayo'),button('Cerrar',()=>dialog.close()));
 const scopeText=el('p',scopeLabel||'Ensayo');scopeText.className='dal-live-scope';
 const nav=el('nav');nav.setAttribute('aria-label','Funciones del equipo');
 const items=[['people','En línea'],['audit','Cambios'],['sessions','Sesiones'],['chat','Chat']];
 const body=el('section');body.className='dal-live-body';
 const hint=el('p','DalbuTrack registra las sesiones del ensayo y la autoría de los cambios. Solo los integrantes autorizados pueden ver quién está en línea y usar el chat.');hint.className='dal-live-hint';
 for(const [key,title] of items){const b=button(title,()=>switchPanel(key));b.dataset.liveTab=key;b.setAttribute('aria-pressed',String(key===panel));nav.append(b);}
 dialog.append(bar,scopeText,nav,body,hint);
 dialog.addEventListener('close',()=>{disposeChat?.();disposeChat=null;if(!closed)launch.focus();});
 wrap.append(identity,launch);
 if(signOut){const exit=button('Salir',signOut);exit.className='dal-live-open';wrap.append(exit);}
 host.append(wrap);document.body.append(dialog);

 const refreshCounts=()=>{launch.textContent=seen.length?'Equipo · '+seen.length:'Equipo';};
 function people(){
   body.replaceChildren(el('h3','Personas conectadas'));
   const list=el('ul');
   for(const p of seen){const li=el('li');li.append(el('strong',p.display_name||'Integrante'),el('small',p.user_id===userId?'Estás en línea':'En línea'));list.append(li);}
   body.append(list);
   if(!seen.length)body.append(el('p','Todavía no hay presencia confirmada.'));
   body.append(el('p','La lista se actualiza automáticamente. Si se cierra una pestaña o se pierde la conexión, el estado puede tardar hasta unos 75 segundos en cambiar.'));
 }
 function setWait(txt='Cargando…'){body.replaceChildren(el('p',txt));}
 function panelFailure(){setWait('No se pudieron cargar estos datos. Volvé a intentar.');body.append(button('Reintentar',()=>switchPanel(panel)));}
 async function showHistory(addOlder=false){
   const epoch=panelEpoch;
   if(!addOlder){historyBefore=null;setWait();}
   const {data,error}=await client.rpc('dalbu_session_history',{p_scope:scope,p_before:historyBefore});
   if(closed||epoch!==panelEpoch||!dialog.open)return;
   if(error){panelFailure();return;}
   if(!addOlder){body.replaceChildren(el('h3','Historial de sesiones'));body.append(el('p','La duración refleja tiempo conectado al ensayo, no trabajo activo. Si se pierde la conexión, la salida es estimada según la última señal.'));}
   body.querySelector('.dal-live-more')?.remove();
   const rows=Array.isArray(data)?data:[];
   if(!rows.length&&!addOlder){body.append(el('p','No hay sesiones registradas.'));return;}
   let list=body.querySelector('ol');
   if(!list){list=el('ol');body.append(list);}
   for(const r of rows){
     const status=r.exit_kind==='online'?'En línea':r.exit_kind==='explicit'?'Salida: '+time(r.ended_at):'Última señal: '+time(r.ended_at)+' (salida estimada)';
     const li=el('li');li.append(el('strong',r.display_name||'Integrante'),el('small','Entrada: '+time(r.started_at)+' · '+status+' · '+duration(r.duration_seconds)));list.append(li);
   }
   if(rows.length===30){historyBefore=rows.at(-1).started_at;const b=button('Ver anteriores',()=>{b.disabled=true;void showHistory(true);});b.className='dal-live-more';body.append(b);}
 }
 async function changes(older=false){
   const epoch=panelEpoch;
   if(!older){auditCursor=null;setWait();}
   const {data,error}=await client.rpc('dalbu_audit_recent',{p_scope:scope,p_limit:75,p_before_time:auditCursor?.occurred_at??null,p_before_event:auditCursor?.event_cursor??null});
   if(closed||epoch!==panelEpoch||!dialog.open)return;
   if(error){panelFailure();return;}
   if(!older){
    body.replaceChildren(el('h3','Cambios registrados'));
    body.append(el('p','Se registran las altas, ediciones y bajas desde que se habilitó el historial. Acá no se exponen fotos ni notas de los registros.'));
   }
   body.querySelector('.dal-live-more')?.remove();
   if(!data?.length){body.append(el('p',older?'No hay más cambios en este ensayo.':'Todavía no hay cambios visibles para tu perfil.'));return;}
   const list=body.querySelector('ol')||el('ol');
   for(const r of data){
    const li=el('li');li.append(el('strong',r.display_name||r.actor_name||((r.actor_id===userId)?name:'Integrante')||'Integrante'),
     el('small',(actions[r.action]||'Registró')+' '+(records[r.table_name]||'un registro')+' · '+time(r.occurred_at)));
    if(typeof r.record_key==='string'&&r.record_key)li.append(el('small','Referencia: '+r.record_key.slice(0,100)));
    list.append(li);
   }
   if(!list.isConnected)body.append(list);
   if(data.length===75&&data.at(-1)?.event_cursor){
    auditCursor=data.at(-1);const b=button('Ver cambios anteriores',()=>{b.disabled=true;void changes(true).catch(panelFailure);});b.className='dal-live-more';body.append(b);
   }
 }
 function switchPanel(key){
   panel=key;panelEpoch++;disposeChat?.();disposeChat=null;
   for(const b of nav.querySelectorAll('[data-live-tab]'))b.setAttribute('aria-pressed',String(b.dataset.liveTab===key));
   if(key==='people'){people();void refreshPresence();}
   else if(key==='sessions')void showHistory().catch(()=>{if(panel===key&&dialog.open)panelFailure();});
   else if(key==='audit')void changes().catch(()=>{if(panel===key&&dialog.open)panelFailure();});
   else {
    body.replaceChildren();
    if(!window.DalbuChat?.mount){setWait('El chat no está disponible por el momento.');return;}
    disposeChat=window.DalbuChat.mount(body,{client,scope,userId,people:new Map(seen.map(x=>[x.user_id,x.display_name]))});
   }
 }
 function open(){if(closed)return;if(!dialog.open)dialog.showModal();switchPanel('people');}
 async function refreshPresence(){
   if(closed||presenceBusy)return;presenceBusy=true;
   try{
    const {data,error}=await client.rpc('dalbu_presence_now',{p_scope:scope});
    if(closed)return;
    if(error){if(dialog.open&&panel==='people')panelFailure();return;}
    seen=Array.isArray(data)?data:[];refreshCounts();
    if(dialog.open&&panel==='people')people();
   }catch{if(!closed&&dialog.open&&panel==='people')panelFailure();}
   finally{presenceBusy=false;}
 }
 function pulse(){
   if(closed||pulsePending)return;
   pulsePending=(async()=>{
    try{const {data,error}=await client.rpc('dalbu_session_pulse',{p_scope:scope,p_session:sessionId});
     if(!error&&typeof data==='string')sessionId=data;
     if(!closed)await refreshPresence();
    }catch{if(!closed)await refreshPresence();}
   })().finally(()=>{pulsePending=null;});
 }
 const onFocus=()=>pulse();
 const onVisible=()=>{if(document.visibilityState==='visible')pulse();};
 window.addEventListener('online',onFocus);window.addEventListener('focus',onFocus);document.addEventListener('visibilitychange',onVisible);
 const poll=setInterval(()=>{if(document.visibilityState!=='hidden')pulse();},20000);
 pulse();
 return {dispose({record=true}={}){
   if(closed)return Promise.resolve();
   closed=true;clearInterval(poll);window.removeEventListener('online',onFocus);window.removeEventListener('focus',onFocus);document.removeEventListener('visibilitychange',onVisible);
   disposeChat?.();disposeChat=null;if(dialog.open)dialog.close();dialog.remove();wrap.remove();
   if(!record)return Promise.resolve();
   return Promise.resolve(pulsePending).then(()=>sessionId?client.rpc('dalbu_session_leave',{p_session:sessionId}):null).catch(()=>{});
 }};
}
window.DalbuLive=Object.freeze({mount});
})();
