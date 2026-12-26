(() => {
'use strict';
Object.defineProperty(window,'dalbuPrepararBacter',{configurable:true,value:({client,current,busyGlobal,onDenied})=>{
 const $=id=>document.getElementById('bacter-'+id), block=$('panel'), form=$('form'), list=$('lista');
 const filters=[$('hilera'),$('planta')], fields=['fecha','estado','altura_cm','nota'].map(n=>form.elements[n]);
 const visibleStates=Object.freeze({sin_observaciones:'Sin observaciones',con_observaciones:'Con observaciones',no_evaluada:'No evaluada'});
 const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i, ymd=/^\d{4}-\d{2}-\d{2}$/;
 const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 let rights=null,start=null,sector=1,items=[],pending=false,version=0,generation=0,loaded=false,locationDraft=null,editing=null,baseline='',ask=null;
 let extended=false;
 const cut=$('corte'),group=$('grupo'),photo=$('foto'),stage=$('etapa');
 DalbuStages.populate(stage,'Sin registro');
 const active=()=>items.filter(r=>!cut.value||r.fecha<=cut.value).sort((a,b)=>b.fecha.localeCompare(a.fecha));
 function project(){
  const rows=active().map(r=>({block:r.sector,row:r.hilera,plant:r.planta,observedOn:r.fecha,stage:r.fenologia,heightCm:r.altura_cm}));
  dispatchEvent(new CustomEvent('dalbu:plant-stages',{detail:rows}));
 }
 cut.onchange=()=>{project();render()};
 function refresh(){
  const old=cut.value;
  cut.replaceChildren(new Option('Última fecha',''));
  for(const d of [...new Set(items.map(r=>r.fecha))].sort().reverse())cut.add(new Option(plainDate(d),d));
  if(items.some(r=>r.fecha===old))cut.value=old;
  project();render();
 }
 document.querySelector('#volver-visor').onclick=()=>{
  document.querySelector('#ficha').hidden=true;
  document.querySelector('#scene').focus();
 };
 document.querySelector('#planilla').onclick=()=>{
  if(!rights?.ver||!current())return;
  if(dirty()){document.querySelector('#ficha').hidden=false;msg('Terminá o cancelá el borrador.');document.querySelector('#ficha').scrollIntoView();return}
  clearForm();filters.forEach(e=>e.value='');
  sector=Number(document.querySelector('#block').value)||1;
  document.querySelector('#ficha').hidden=false;
  render();document.querySelector('#ficha').scrollIntoView();
 };
 group.onchange=()=>{
  if(+group.value>1){photo.value='';fields[2].value=''}
  controls();
 };
 const msg=s=>{$('estado').textContent=s;};
 const serialized=()=>JSON.stringify([...fields,group,photo,stage].map(e=>e.value));
 const dirty=()=>pending||(!form.hidden&&serialized()!==baseline);
 function coords(){
  const sel=filters.map(e=>e.value===''?null:Number(e.value));
  return {sector,hilera:sel[0],planta:sel[1],valid:filters.every((e,i)=>e.validity.valid&&(sel[i]===null||int(sel[i],1,i?28:7)))};
 }
 function known(q){return q.valid&&int(q.hilera,1,7)&&int(q.planta,1,28);}
 function available(){return !!rights?.ver&&!!start&&loaded&&!pending&&!busyGlobal()&&current();}
 function controls(){
  const open=available();$('nuevo').hidden=!rights?.cargar;$('nuevo').disabled=!open||!known(coords());
  $('fecha-aviso').hidden=!!start;$('actualizar').disabled=pending;
  if(!form.hidden){
   for(const el of fields)el.disabled=!open||!(editing?rights?.editar:rights?.cargar);
   $('extra').disabled=fields[0].disabled;
   fields[2].disabled=photo.disabled=fields[0].disabled||+group.value>1;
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
  const shown=q.valid?active().filter(i=>i.sector===q.sector&&(q.hilera===null||i.hilera===q.hilera)&&(q.planta===null||i.planta===q.planta)):[];
  const positions=new Set(shown.map(r=>r.hilera+'-'+r.planta));
  $('resumen').textContent=loaded?[cut.value?'Hasta '+plainDate(cut.value):'Todas las fechas',positions.size+' posiciones',shown.length+' registros',shown.filter(r=>r.altura_cm!==null).length+' alturas'].join(' · '):'';
  $('csv').disabled=!shown.length;
  $('csv').onclick=()=>{
   if(!rights?.ver||!current()||!loaded||!shown.length)return;
   const cols=['sector','hilera','planta','fecha','estado','fenologia','altura_cm','nota'];
   const cell=v=>{
    let s=String(v??'');
    if(/^\s*[=+@-]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
   };
   const csv=[cols.join(','),...shown.map(r=>cols.map(k=>cell(r[k])).join(','))].join('\r\n');
   const link=document.createElement('a');
   link.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
   link.download='DalbuBacter-B'+q.sector+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  };
  const plot=$('grafica');
  if(plot){
    plot.hidden=!known(q)||!loaded||!shown.length;
    if(!plot.hidden){
      const ordered=shown.filter(r=>r.altura_cm!==null).sort((a,b)=>a.fecha.localeCompare(b.fecha));
      if(!ordered.length){plot.hidden=true}else{const origin=Date.parse(ordered[0].fecha);
      window.DalbuGraficas?.mount(plot,{id:'Dalbubacter',title:'Altura registrada',subtitle:place(q),
        x:'Días desde '+plainDate(ordered[0].fecha),xunit:'d',y:'Altura',yunit:'cm',
        series:[{name:'Altura',values:ordered.map(r=>({x:(Date.parse(r.fecha)-origin)/86400000,y:r.altura_cm}))}]});}
    }
  }
  $('historial-titulo').textContent=known(q)?'Historial · '+place(q):'Planilla · B'+q.sector+(q.hilera!==null&&q.valid?' · Hilera '+q.hilera:'')+(q.planta!==null&&q.valid?' · Planta '+q.planta:'');
  list.replaceChildren();list.hidden=!loaded||!shown.length;$('vacio').hidden=!loaded||!!shown.length;
  $('vacio').textContent=q.valid?'No hay observaciones guardadas para esta ubicación.':'Los números de hilera y planta tienen que estar entre 1 y 7 y entre 1 y 28, respectivamente.';
  for(const r of shown){
   const li=document.createElement('li');const header=document.createElement('strong'), date=document.createElement('time');
   header.textContent=place(r);date.dateTime=r.fecha;date.textContent=plainDate(r.fecha);
   li.append(header,' · ',date);
   const desc=document.createElement('p');desc.textContent=(r.fenologia||'Estadio sin registro')+' · '+visibleStates[r.estado]+(r.altura_cm===null?'':' · '+r.altura_cm+' cm');li.append(desc);
   if(r.nota){const note=document.createElement('p');note.textContent=r.nota;li.append(note);}
   const ops=document.createElement('div');ops.className='actions';
   if(r.foto)ops.append(action('Ver foto',async()=>{
    if(!current()||!rights?.ver||li.querySelector('img'))return;
    try{
     const {data,error}=await client.rpc('dalbu_bacter_imagen',{p_id:r.id});
     if(error||!data)throw Error();
     if(!li.isConnected||!current()||!rights?.ver)return;
     const image=new Image();image.alt=place(r)+' · '+plainDate(r.fecha);
     image.src='data:image/'+(data.startsWith('iVBOR')?'png':'jpeg')+';base64,'+data;
     li.append(image);
    }catch{msg('No se pudo consultar la fotografía.')}
   }));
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
  fields[0].min=start;fields[0].max=today();
  stage.value=entry?.fenologia||'';$('alcance').hidden=!!entry;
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
   let response=await client.rpc('dalbu_bacter_visor');
   const legacy=['PGRST202','42883'].includes(response.error?.code);
   if(legacy&&serial===version&&turn===generation&&current())response=await client.rpc('dalbu_bacter_plantas');
   if(serial!==version||turn!==generation||!current())return;
   if(denied(response.error)){reset();onDenied();return;}
   if(response.error||!Array.isArray(response.data)||!response.data.every(valid))throw Error();
   extended=!legacy;$('extra').hidden=legacy;
   if(loaded&&JSON.stringify(items)===JSON.stringify(response.data))return;
   items=response.data;loaded=true;refresh();
   if(legacy&&items.length>=1000)msg('Se muestran solo las 1000 observaciones más recientes.');
  }catch{
   if(serial===version&&turn===generation){items=[];loaded=false;refresh();msg('No pude comprobar el historial de plantas. Actualizá la planilla para reintentar.');}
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
   cut.value='';clearForm();msg(proc==='dalbu_bacter_archivar'?'Observación archivada.':'Observación guardada.');await load();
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
  if(task.kind==='save'){
   if(task.snapshot!==serialized()||form.hidden||task.edit!==editing||task.extended!==extended||!(editing?rights.editar:rights.cargar))return;
   void mutate(task.proc,task.args);return;
  }
  if(task.kind==='discard'){clearForm();if(task.target)open(task.target.entry,task.target.loc);}
  else if(task.kind==='archive'&&rights.borrar)void mutate('dalbu_bacter_archivar',{p_id:task.target.id,p_revision:task.target.revision});
 };
 form.onsubmit=async e=>{
  e.preventDefault();
  if(!available()||!locationDraft||!(editing?rights.editar:rights.cargar)||!form.reportValidity())return;
  const [fecha,estado,alt,nota]=fields.map(x=>x.value.trim()), altura=alt===''?null:Number(alt);
  if(!ymd.test(fecha)||!Object.hasOwn(visibleStates,estado)||(altura!==null&&(!Number.isFinite(altura)||altura<0||altura>1000))||nota.length>2000){msg('Revisá la fecha, el estado o la altura.');return;}
  const data={p_id:editing?.id??null,p_revision:editing?.revision??null,p_sector:locationDraft.sector,p_hilera:locationDraft.hilera,p_planta:locationDraft.planta,p_fecha:fecha,p_estado:estado,p_altura_cm:altura,p_nota:nota};
  const n=extended&&!editing?Number(group.value):1,file=extended?photo.files[0]:null;
  if(![1,4,28,196].includes(n)||n>1&&(file||altura!==null))return;
  const first=n===1?data.p_planta:n===4?1+4*Math.floor((data.p_planta-1)/4):1;
  const rows=Array.from({length:n},(_,i)=>({...data,fenologia:stage.value||null,p_hilera:n===196?1+Math.floor(i/28):data.p_hilera,p_planta:first+i%28}));
  const snapshot=serialized(),draft=locationDraft;
  let encoded=null;
  if(file){
   if(file.size>2000000||!['image/jpeg','image/png'].includes(file.type)){msg('Usá una imagen JPEG o PNG de hasta 2 MB.');return}
   try{encoded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=reject;reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(file)})}
   catch{msg('No se pudo leer la foto.');return}
  }
  if(!available()||draft!==locationDraft||snapshot!==serialized()||ask)return;
  ask={kind:'save',edit:editing,extended,snapshot,proc:extended?'dalbu_bacter_lote':'dalbu_bacter_guardar',args:extended?{p_filas:rows,p_foto:encoded}:data};
  $('confirmar').returnValue='';
  $('confirmar-titulo').textContent='Revisá '+n+(n===1?' posición':' posiciones');
  const pos=r=>place({sector:r.p_sector,hilera:r.p_hilera,planta:r.p_planta});
  $('confirmar-texto').textContent=[pos(rows[0])+(n>1?' a '+pos(rows.at(-1)):''),plainDate(fecha),visibleStates[estado],stage.value||'Estadio sin registro',altura===null?'Sin nueva altura':altura+' cm',nota,file?.name].filter(Boolean).join('\n');
  $('confirmar-si').textContent='Confirmar y guardar';$('confirmar').showModal();
 };
 return {setAccess(perms,record){
  if(!perms?.ver||!current()){reset();return;}
  const changed=JSON.stringify(rights)!==JSON.stringify(perms)||start!==(record?.fecha??null);
  rights=perms;start=record?.fecha??null;
  if(!form.hidden&&(!start||(editing?!rights.editar:!rights.cargar)))clearForm();
  block.hidden=false;if(changed)render();if(!pending)void load();
 },renderControls:controls,reset,dirty};
}});
})();
