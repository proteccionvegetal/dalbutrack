(() => {
'use strict';
Object.defineProperty(window,'dalbuPrepararBacter',{configurable:true,value:({client,current,busyGlobal,onDenied})=>{
 const $=id=>document.getElementById('bacter-'+id), block=$('panel'), form=$('form'), list=$('lista');
 const filters=[$('hilera'),$('planta')], fields=['fecha','estado','altura_cm','nota'].map(n=>form.elements[n]);
 const visibleStates=Object.freeze({sin_observaciones:'Sin observaciones',con_observaciones:'Con observaciones',no_evaluada:'No evaluada'});
 const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i, ymd=/^\d{4}-\d{2}-\d{2}$/;
 const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 let rights=null,start=null,sector=1,items=[],pending=false,version=0,generation=0,loaded=false,locationDraft=null,editing=null,baseline='',ask=null;
 const msg=s=>{$('estado').textContent=s;};
 const serialized=()=>JSON.stringify(fields.map(e=>e.value));
 const dirty=()=>pending||(!form.hidden&&serialized()!==baseline);
 function coords(){
  const sel=filters.map(e=>e.value===''?null:Number(e.value));
  return {sector,hilera:sel[0],planta:sel[1],valid:filters.every((e,i)=>e.validity.valid&&(sel[i]===null||int(sel[i],1,999)))};
 }
 function known(q){return q.valid&&int(q.hilera,1,999)&&int(q.planta,1,999);}
 function available(){return !!rights?.ver&&!!start&&loaded&&!pending&&!busyGlobal()&&current();}
 function controls(){
  const open=available();$('nuevo').hidden=!rights?.cargar;$('nuevo').disabled=!open||!known(coords());
  $('fecha-aviso').hidden=!!start;$('actualizar').disabled=pending;
  if(!form.hidden){
   for(const el of fields)el.disabled=!open||!(editing?rights?.editar:rights?.cargar);
   $('guardar').disabled=!open||!(editing?rights?.editar:rights?.cargar);
  }
 }
 function clearForm(){form.reset();locationDraft=null;editing=null;baseline=serialized();form.hidden=true;}
 function reset(){
  version++;generation++;rights=null;start=null;items=[];pending=false;loaded=false;ask=null;
  block.hidden=true;list.replaceChildren();clearForm();$('ubicacion').textContent='';
  if($('confirmar').open){$('confirmar').returnValue='';$('confirmar').close();}msg('');
 }
 function plainDate(s){return s.split('-').reverse().join('/');}
 function place({sector:b,hilera:h,planta:p}){return 'B'+b+' · Hilera '+h+' · Planta '+p;}
 function action(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;}
 function render(){
  const q=coords();
  const shown=q.valid?items.filter(i=>i.sector===q.sector&&(q.hilera===null||i.hilera===q.hilera)&&(q.planta===null||i.planta===q.planta)):[];
  const plot=$('grafica');
  if(plot){
    plot.hidden=!known(q)||!loaded||!shown.length;
    if(!plot.hidden){
      const ordered=[...shown].sort((a,b)=>a.fecha.localeCompare(b.fecha));
      const origin=Date.parse(ordered[0].fecha);
      window.DalbuGraficas?.mount(plot,{id:'Dalbubacter',title:'Altura registrada',subtitle:place(q),
        x:'Días desde '+plainDate(ordered[0].fecha),xunit:'d',y:'Altura',yunit:'cm',
        series:[{name:'Altura',values:ordered.map(r=>({x:(Date.parse(r.fecha)-origin)/86400000,y:r.altura_cm}))}]});
    }
  }
  $('historial-titulo').textContent=known(q)?'Historial · '+place(q):'Planilla · B'+q.sector+(q.hilera!==null&&q.valid?' · Hilera '+q.hilera:'')+(q.planta!==null&&q.valid?' · Planta '+q.planta:'');
  list.replaceChildren();list.hidden=!loaded||!shown.length;$('vacio').hidden=!loaded||!!shown.length;
  $('vacio').textContent=q.valid?'No hay observaciones guardadas para esta ubicación.':'Los números de hilera y planta tienen que estar entre 1 y 999.';
  for(const r of shown){
   const li=document.createElement('li');const header=document.createElement('strong'), date=document.createElement('time');
   header.textContent=place(r);date.dateTime=r.fecha;date.textContent=plainDate(r.fecha);
   li.append(header,' · ',date);
   const desc=document.createElement('p');desc.textContent=visibleStates[r.estado]+(r.altura_cm===null?'':' · '+r.altura_cm+' cm');li.append(desc);
   if(r.nota){const note=document.createElement('p');note.textContent=r.nota;li.append(note);}
   const ops=document.createElement('div');ops.className='actions';
   if(rights.editar&&start)ops.append(action('Editar',()=>choose(r)));
   if(rights.borrar&&start)ops.append(action('Archivar',()=>{if(dirty()){msg('Terminá o cancelá la observación abierta antes de archivar.');return;}request('archive',r);}));
   if(ops.childElementCount)li.append(ops);
   list.append(li);
  }
  controls();
 }
 function request(kind,target){
  if(!available())return;
  ask={kind,target};$('confirmar').returnValue='';
  $('confirmar-titulo').textContent=kind==='archive'?'¿Archivar esta observación?':'¿Descartar los cambios sin guardar?';
  $('confirmar-texto').textContent=kind==='archive'?'Se quitará de la planilla activa. El registro no se elimina.':'Se perderá lo que cargaste en este formulario.';
  $('confirmar-si').textContent=kind==='archive'?'Archivar':'Descartar';$('confirmar').showModal();
 }
 function today(){
  const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 }
 function open(entry,loc){
  if(!available()||!(entry?rights.editar:rights.cargar)||!known({...loc,valid:true}))return;
  form.reset();editing=entry;locationDraft=loc;
  $('form-titulo').textContent=entry?'Editar observación':'Nueva observación';
  $('ubicacion').textContent=place(loc);fields[0].value=entry?.fecha||today();
  fields[1].value=entry?.estado??'';fields[2].value=entry?.altura_cm??'';fields[3].value=entry?.nota??'';
  baseline=serialized();form.hidden=false;controls();fields[0].focus();
 }
 function choose(entry){
  if(!available()||!(entry?rights.editar:rights.cargar))return;
  const loc=entry?{sector:entry.sector,hilera:entry.hilera,planta:entry.planta}:coords();
  if(!known({...loc,valid:entry?true:loc.valid}))return;
  if(dirty()){request('discard',{entry,loc});return;}
  open(entry,loc);
 }
 const denied=e=>['42501','PGRST301','PGRST302','PGRST303'].includes(e?.code)||[401,403].includes(e?.status);
 function valid(r){
  return typeof r?.id==='string'&&uuid.test(r.id)&&Number.isSafeInteger(r.revision)&&r.revision>=0&&int(r.sector,1,4)&&int(r.hilera,1,999)&&int(r.planta,1,999)&&typeof r.fecha==='string'&&ymd.test(r.fecha)&&Object.hasOwn(visibleStates,r.estado)&&(r.altura_cm===null||(typeof r.altura_cm==='number'&&r.altura_cm>=0&&r.altura_cm<=1000))&&(r.nota===null||typeof r.nota==='string');
 }
 async function load(){
  if(!rights?.ver||!current())return;
  const serial=++version, turn=generation;
  try{
   const response=await client.rpc('dalbu_bacter_plantas');
   if(serial!==version||turn!==generation||!current())return;
   if(denied(response.error)){reset();onDenied();return;}
   if(response.error||!Array.isArray(response.data)||!response.data.every(valid))throw Error();
   items=response.data;loaded=true;render();
   if(items.length>=1000)msg('Se muestran solo las 1000 observaciones más recientes.');
  }catch{
   if(serial===version&&turn===generation){items=[];loaded=false;render();msg('No pude comprobar el historial de plantas. Actualizá la planilla para reintentar.');}
  }
 }
 async function mutate(proc, args){
  if(!available())return;
  const turn=generation;pending=true;controls();msg('Pendiente de confirmación…');
  try{
   const response=await client.rpc(proc,args);
   if(turn!==generation||!current())return;
   if(denied(response.error)){reset();onDenied();return;}
   if(response.error){msg(['23505','40001'].includes(response.error.code)?'La observación ya existe o cambió. Revisá la planilla antes de reintentar.':'No se guardó la observación. Revisá los datos.');await load();return;}
   const saved=Array.isArray(response.data)?response.data[0]:response.data;
   if(proc==='dalbu_bacter_archivar'?saved!==true:!uuid.test(saved?.id||'')||!Number.isSafeInteger(saved.revision))throw Error();
   clearForm();msg(proc==='dalbu_bacter_archivar'?'Observación archivada.':'Observación guardada.');await load();
  }catch{if(turn===generation){msg('No pude confirmar el cambio. Revisá la planilla antes de reintentar.');await load();}}
  finally{if(turn===generation){pending=false;controls();}}
 }
 for(const b of block.querySelectorAll('[data-bacter-sector]')){
  b.onclick=()=>{
   sector=Number(b.dataset.bacterSector);
   for(const other of block.querySelectorAll('[data-bacter-sector]'))other.setAttribute('aria-pressed',String(b===other));
   render();
  };
 }
 filters.forEach(e=>{e.oninput=render;});
 $('vista').onclick=()=>{
  const perspectiva=$('vista').getAttribute('aria-pressed')!=='true';
  $('vista').setAttribute('aria-pressed',String(perspectiva));$('vista').textContent=perspectiva?'Volver al plano':'Ver en perspectiva';
  $('sector').dataset.perspectiva=perspectiva?'si':'no';
 };
 $('nuevo').onclick=()=>choose(null);
 $('actualizar').onclick=()=>{if(!pending){msg('');void load();}};
 $('cancelar').onclick=()=>{if(pending)return;if(dirty())request('discard',null);else clearForm();};
 $('confirmar').onclose=()=>{
  const task=ask;ask=null;
  if(!task||$('confirmar').returnValue!=='si'||!available())return;
  if(task.kind==='discard'){clearForm();if(task.target)open(task.target.entry,task.target.loc);}
  else if(task.kind==='archive'&&rights.borrar)void mutate('dalbu_bacter_archivar',{p_id:task.target.id,p_revision:task.target.revision});
 };
 form.onsubmit=e=>{
  e.preventDefault();
  if(!available()||!locationDraft||!(editing?rights.editar:rights.cargar)||!form.reportValidity())return;
  const [fecha,estado,alt,nota]=fields.map(x=>x.value.trim()), altura=alt===''?null:Number(alt);
  if(!ymd.test(fecha)||!Object.hasOwn(visibleStates,estado)||(altura!==null&&(!Number.isFinite(altura)||altura<0||altura>1000))||nota.length>2000){msg('Revisá la fecha, el estado o la altura.');return;}
  void mutate('dalbu_bacter_guardar',{p_id:editing?.id??null,p_revision:editing?.revision??null,p_sector:locationDraft.sector,p_hilera:locationDraft.hilera,p_planta:locationDraft.planta,p_fecha:fecha,p_estado:estado,p_altura_cm:altura,p_nota:nota});
 };
 return {setAccess(perms,record){
  if(!perms?.ver||!current()){reset();return;}
  rights=perms;start=record?.fecha??null;
  if(!form.hidden&&(!start||(editing?!rights.editar:!rights.cargar)))clearForm();
  block.hidden=false;render();if(!pending)void load();
 },renderControls:controls,reset,dirty};
}});
})();
