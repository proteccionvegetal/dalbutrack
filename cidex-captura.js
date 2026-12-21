(() => {
'use strict';
Object.defineProperty(window,'dalbuPrepararCidex',{configurable:true,value:({client,current,busyGlobal,onDenied})=>{
 const $=id=>document.getElementById(id);
 const block=$('cidex-captura'), form=$('cidex-form'), dateHint=$('cidex-fecha-aviso'), tally=$('cidex-total'), status=$('cidex-estado'), tbody=$('cidex-filas'), confirm=$('cidex-confirmar');
 const names=['dia','hora','tratamiento','maceta','vivos','en_planta','muertos','no_encontrados','nota'];
 const inputs=names.map(n=>form.elements[n]);
 const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
 let rights=null, date=null, items=[], pending=false, ticket=0, loadTicket=0, editing=null, modalEntry=null, modalKind=null, baseline='', blocked=true;
 const value=()=>JSON.stringify(inputs.map(x=>x.value));
 const dirty=()=>pending||(!form.hidden&&value()!==baseline);
 function tell(s){status.textContent=s;}
 function counts(){
  const values=inputs.slice(4,8).map(x=>x.value.trim()===''?NaN:Number(x.value));
  const [alive,on,dead,missing]=values;
  const sum=alive+dead+missing;
  tally.textContent=Number.isNaN(sum)?'Completá los recuentos para verificar el total.':'Total: '+sum+' de 5 · En planta: '+(Number.isNaN(on)?'—':on);
  return values.every(v=>Number.isInteger(v)&&v>=0&&v<=5)&&sum===5&&on<=alive&&missing<=1;
 }
 function controls(){
  const write=!!rights?.ver&&!!date&&!pending&&!busyGlobal()&&!blocked;
  $('cidex-nuevo').hidden=!rights?.cargar; $('cidex-nuevo').disabled=!write;
  if(!form.hidden){
   for(const f of inputs)f.disabled=!write||(editing?!rights?.editar:!rights?.cargar);
   $('cidex-guardar').disabled=!write||(editing?!rights?.editar:!rights?.cargar)||!counts();
  }
 }
 function clearForm(){
  editing=null;form.reset();baseline=value();form.hidden=true;counts();
 }
 function reset(){
  ticket++;loadTicket++;rights=null;date=null;items=[];pending=false;blocked=true;modalEntry=null;modalKind=null;
  block.hidden=true;tbody.replaceChildren();clearForm();if(confirm.open){confirm.returnValue='';confirm.close();}tell('');
 }
 function permitEdit(){return current()&&!!rights?.ver&&!!date&&!pending&&!busyGlobal()&&!blocked;}
 function open(entry){
  if(!permitEdit()||(entry?!rights.editar:!rights.cargar))return;
  if(dirty()){
   prompt('discard',entry);return;
  }
  edit(entry);
 }
 function edit(entry){
  form.reset();editing=entry;
  if(entry)for(const n of names)form.elements[n].value=n==='hora'?entry[n].slice(0,5):entry[n]??'';
  $('cidex-form-titulo').textContent=entry?'Editar lectura':'Nueva lectura';
  form.hidden=false;baseline=value();controls();form.elements.dia.focus();
 }
 function prompt(kind,entry){
  if(!permitEdit())return;
  modalEntry=entry;modalKind=kind;
  $('cidex-confirmar-titulo').textContent=kind==='archive'?'¿Archivar esta lectura?':'¿Descartar la lectura sin guardar?';
  $('cidex-confirmar-texto').textContent=kind==='archive'?'Se quitará de la planilla activa sin borrar el historial.':'Los cambios de esta captura todavía no están guardados.';
  $('cidex-confirmar-si').textContent=kind==='archive'?'Archivar':'Descartar';
  confirm.returnValue='';confirm.showModal();
 }
 function action(label,fn){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;
 }
 function render(){
  tbody.replaceChildren();$('cidex-vacio').hidden=items.length>0||blocked;$('cidex-tabla').hidden=!items.length||blocked;
  for(const r of items){
   const row=document.createElement('tr');
   const labels=['Día','Hora','Tratamiento','Maceta','Vivos','En planta','Muertos','No encontrados','Nota'];
   for(let i=0;i<names.length;i++){
    const key=names[i], cell=document.createElement('td');cell.dataset.label=labels[i];
    cell.textContent=key==='hora'?r.hora.slice(0,5):String(r[key]??'');row.append(cell);
   }
   const actions=document.createElement('td');actions.className='cidex-fila-acciones';actions.dataset.label='Acciones';
   if(rights.editar&&date)actions.append(action('Editar',()=>open(r)));
   if(rights.borrar&&date)actions.append(action('Archivar',()=>{if(dirty()){tell('Guardá o descartá la lectura que estás editando antes de archivar otra.');return;}prompt('archive',r);}));
   row.append(actions);tbody.append(row);
  }
 }
 const authDenied=error=>['42501','PGRST301','PGRST302','PGRST303'].includes(error?.code)||[401,403].includes(error?.status);
 function validRow(r){
  return uuid.test(r?.id||'')&&Number.isSafeInteger(r.revision)&&r.revision>=0&&Number.isInteger(r.dia)&&typeof r.hora==='string'&&typeof r.tratamiento==='string'&&(typeof r.maceta==='string'||Number.isInteger(r.maceta))&&names.slice(4,8).every(k=>Number.isInteger(r[k]))&&(r.nota===null||typeof r.nota==='string');
 }
 async function load(){
  if(!rights?.ver||!current())return;
  const seq=++loadTicket, turn=ticket;
  try{
   const response=await client.rpc('dalbu_cidex_lecturas');
   if(seq!==loadTicket||turn!==ticket||!current())return;
   if(authDenied(response.error)){reset();onDenied();return;}
   if(response.error||!Array.isArray(response.data)||!response.data.every(validRow))throw Error();
   items=response.data;blocked=false;render();controls();
  }catch{
   if(seq===loadTicket&&turn===ticket){items=[];blocked=true;render();controls();tell('No pude comprobar la planilla de DalbuCidex. Volvé a abrir el ensayo para reintentar.');}
  }
 }
 async function mutate(proc,args){
  if(!permitEdit())return;
  const turn=ticket;pending=true;controls();tell('Enviando la lectura…');
  try{
   const response=await client.rpc(proc,args);
   if(turn!==ticket||!current())return;
   if(authDenied(response.error)){tell('No hay permiso vigente para esa acción.');onDenied();return;}
   const saved=Array.isArray(response.data)?response.data[0]:response.data;
   if(response.error){tell(['23505','40001'].includes(response.error.code)?'Esa lectura ya existe o cambió en otro dispositivo. Revisá la planilla antes de reintentar.':'No se pudo guardar la lectura. Revisá los campos.');await load();return;}
   if(proc==='dalbu_cidex_archivar'?saved!==true:!uuid.test(saved?.id||'')||!Number.isSafeInteger(saved.revision))throw Error();
   clearForm();tell(proc==='dalbu_cidex_archivar'?'Lectura archivada.':'Lectura guardada.');await load();
  }catch{if(turn===ticket){tell('No pude confirmar el cambio. Revisá la planilla antes de reintentar.');await load();}}
  finally{if(turn===ticket){pending=false;controls();}}
 }
 $('cidex-nuevo').onclick=()=>open(null);
 $('cidex-cancelar').onclick=()=>{if(pending)return;if(dirty())prompt('discard',undefined);else clearForm();};
 $('cidex-actualizar').onclick=()=>{if(!pending){tell('');void load();}};
 form.oninput=()=>{counts();controls();};
 form.onsubmit=e=>{
  e.preventDefault();
  if(!permitEdit()||(editing?!rights.editar:!rights.cargar)||!form.reportValidity()||!counts())return;
  const [dia,hora,tratamiento,maceta,vivos,en_planta,muertos,no_encontrados,nota]=inputs.map(x=>x.value.trim());
  if(!tratamiento||!maceta){tell('Completá el tratamiento y la maceta.');return;}
  void mutate('dalbu_cidex_guardar',{p_id:editing?.id??null,p_revision:editing?.revision??null,p_dia:Number(dia),p_hora:hora,p_tratamiento:tratamiento,p_maceta:Number(maceta),p_vivos:Number(vivos),p_en_planta:Number(en_planta),p_muertos:Number(muertos),p_no_encontrados:Number(no_encontrados),p_nota:nota});
 };
 confirm.onclose=()=>{
  const kind=modalKind, entry=modalEntry;modalKind=null;modalEntry=null;
  if(confirm.returnValue!=='si'||!permitEdit())return;
  if(kind==='discard'){
   clearForm();if(entry!==undefined)edit(entry);else $('cidex-nuevo').focus();
  }else if(kind==='archive'&&entry&&rights.borrar)void mutate('dalbu_cidex_archivar',{p_id:entry.id,p_revision:entry.revision});
 };
 return {
  setAccess(perms,start){
   if(!perms?.ver||!current()){reset();return;}
   const newly=!rights?.ver;rights=perms;date=start?.fecha??null;
   if(!form.hidden&&(!date||(editing?!rights.editar:!rights.cargar)))clearForm();
   block.hidden=false;dateHint.hidden=!!date;
   if(newly)void load();else if(!pending){render();controls();void load();}
  },
  renderControls:controls,
  dirty,
  reset
 };
}});
})();
