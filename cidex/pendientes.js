'use strict';
const campo=(()=>{
 let store,opening=false,failed=false,writing=false,entries=[],restored=null;
 const dialog=$('local-dialog'),list=$('local-list'),open=$('local-open'),status=$('local-status');
 const note=text=>{$('local-notice').textContent=text;status.textContent=text;};
 const permitted=record=>record.edit?rights.editar:rights.cargar;
 const matches=record=>record.start===fechaRevision&&record.label===name(record.row.t)&&
   (!record.edit||db.r.some(x=>x.id===record.edit&&x.version===record.revision));
 const canSend=record=>ready&&!busy&&!writing&&permitted(record)&&navigator.onLine;
 function render(){
   open.textContent='En dispositivo ('+entries.length+')';
   open.hidden=!store;
   $('local-draft').hidden=!store||!pot;
   $('local-draft').disabled=busy||writing||fotoCidex.loading||!(editing?rights.editar:rights.cargar);
   if(!dialog.open)return;
   list.replaceChildren();
   for(const record of entries){
     const {row:r,label,edit,state}=record;
     const item=el('li');
     item.append(el('strong',(state==='draft'?'Borrador':'Pendiente')+' · '+(edit?'Corrección':'Lectura')),
       el('p',label+' · Maceta '+r.p+' · Día '+r.day+' · '+r.hour+' · Inicio '+record.date),
       el('p','Vivos '+(record.count.alive??'—')+' · En planta '+(record.count.on??'—')+' · No encontrados '+(record.count.missing??'—')),
       el('p',record.note));
     if(record.photo){const img=el('img');img.src='data:image/jpeg;base64,'+record.photo;img.alt='Foto local';img.className='reading-photo';item.append(img);}
     if(!permitted(record))item.append(el('p','Sin permiso vigente para enviar.'));
     else if(!matches(record))item.append(el('p','Cambió la revisión, el tratamiento o la fecha. Revisá la planilla.'));
     if(state==='draft'){
       const resume=btn('Retomar',()=>restore(record));
       resume.disabled=busy||writing||!permitted(record)||!matches(record);item.append(resume);
     }else{
       // El servidor puede devolver un recibo previo aun si ya avanzó la revisión.
       const send=btn('Enviar y verificar',()=>void retry(record));
       send.disabled=!canSend(record);item.append(send);
     }
     const remove=btn('Descartar copia local',async()=>{
       if(!confirm('¿Eliminar solo esta copia del dispositivo? No afecta al servidor.'))return;
       try{await drop(record);note('Copia local descartada.');}catch{note('No se pudo quitar la copia local.');}
     });
     remove.disabled=busy||writing||record.id===restored;item.append(remove);list.append(item);
   }
 }
 async function enable(){
   if(store||opening||failed||!ready||!(rights.editar||rights.cargar))return;
   opening=true;
   let storage;
   try{
     const {data,error}=await api.client.rpc('dalbu_cidex_dispositivo');
     if(error)throw error;
     storage=await abrirAlmacenCidex(data,api.usuario(),scope);
     const items=await storage.list();
     if(!api.vigente()){storage.close();return;}
     store=storage;entries=items;
     if(entries.length)note('Hay capturas locales. Revisalas en En dispositivo.');
     paintPots();syncCaptureLock();
   }catch{
     storage?.close();failed=true;
     note('No se pudo habilitar la persistencia local. Solo hay captura en línea. Volvé a entrar para reintentar.');
   }finally{opening=false;}
 }
 async function drop(record){
   await store.remove(record.id);
   entries=entries.filter(x=>x.id!==record.id);
   render();paintPots();
 }
 function snapshot(state,datos){
   return {id:uid(),state,datos,edit:editing||null,revision:editRevision,start:baseCaptura,date:fechaCaptura,
     row:{...session,t:treatment,p:pot},label:labelCaptura,count:{...potDraft},
     note:$('nota').value,extra:$('obs-extra').value,photo:fotoCidex.data};
 }
 async function persist(state,datos){
   if(writing||!store||!api.vigente()||!pot||fotoCidex.loading)return;
   const record=snapshot(state,datos);
   if(!permitted(record))return;
   writing=true;syncCaptureLock();
   try{
     await store.add(record,restored);
     entries=entries.filter(x=>x.id!==restored);entries.push(record);restored=null;
     return record;
   }catch{note('No se pudo conservar la captura en el dispositivo. No cierres esta pestaña.');}
   finally{writing=false;syncCaptureLock();}
 }
 function restore(record){
   if(!matches(record)||!permitted(record)||busy||writing)return;
   if(dirty()&&!confirm('¿Reemplazar la captura abierta por este borrador?'))return;
   dialog.close();clearDraft();restored=record.id;
   session={day:record.row.day,hour:record.row.hour};treatment=record.row.t;pot=record.row.p;
   editing=record.edit||'';editRevision=record.revision;
   setBase();$('day').value=session.day;$('hour').value=session.hour;
   potDraft={...record.count};$('nota').value=record.note;$('obs-extra').value=record.extra;
   fotoCidex.set(record.photo);$('obs-tools').open=!!(record.photo||record.note||record.extra);
   step=3;paintBugs();show('entry');tell('Borrador recuperado. Todavía no se envió.');
 }
 async function send(record){
   if(!canSend(record))return false;
   const args={p_usuario:api.usuario(),p_operacion:record.id,p_inicio:record.start,p_datos:record.datos,p_foto:record.photo};
   const ok=await api.guardar('dalbu_cidex_enviar',args,r=>!!r?.id&&Number.isInteger(r.revision)&&
     (record.edit?r.id===record.edit&&r.revision===record.revision+1:r.revision===1));
   if(!ok)return false;
   try{await drop(record);note('Guardado · confirmado por el servidor.');}
   catch{note('Confirmado por el servidor. No se pudo retirar la copia local.');}
   return true;
 }
 async function retry(record){
   if(!canSend(record))return;
   note('Pendiente de confirmación…');
   if(!await send(record))note('Pendiente. '+$('conexion').textContent);
 }
 open.onclick=()=>{dialog.showModal();render();};
 $('local-close').onclick=()=>dialog.close();
 dialog.onclose=()=>list.replaceChildren();
 $('local-draft').onclick=async()=>{
   if(busy||!await persist('draft',null))return;
   clearDraft();pot=0;paintPots();stage(2);
   note('Borrador en este dispositivo. Retomalo desde En dispositivo.');
 };
 return {enable,render,send,persist,
   get available(){return !!store},get writing(){return writing},
   find:r=>entries.find(x=>krecord(x.row)===krecord(r)),
   released(){restored=null;},
   close(){store?.close();store=null;entries=[];list.replaceChildren();}
 };
})();
