(() => {
'use strict';
const m=Espomero,$=id=>document.getElementById(id);
const names={capture:'Toma de datos',ledger:'Planilla',report:'Avance',setup:'Calendario',analisis:'Análisis R'};
const colors={alta:'#e5b5ff',baja:'#ff7eac',testigo:'#ffd2b1'};
let data=m.init(),view='capture',s='VE',p='thiodicarb',g='testigo',h=2,n=1;
const drafts=new Map();
let remoto=null, guardando=false;
async function saveData(next){
 if(remoto){
  if(!Object.values(remoto.rol).some(Boolean))throw Error('Tu acceso es de solo lectura.');
  if(guardando)throw Error('Esperá a que termine el guardado anterior.');
  guardando=true;
  try{await remoto.guardar(next,remoto.revision);}finally{guardando=false;}
  return;
 }
 throw Error('Elegí un ensayo real conectado para guardar.');
}
const E=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;};
const opt=(v,t)=>new Option(t,v);
const button=(t,selected,fn)=>{const b=E('button',t);b.type='button';b.setAttribute('aria-pressed',String(selected));b.addEventListener('click',fn);return b;};
const round=()=>data.plan[s].find(r=>r.h===h);
const context=(nn=n)=>({p,s,h,d:round()?.d,g,n:nn});
const records=()=>Object.values(data.rows);
const faltaVE=()=>!!remoto&&!data.dates.VE;
const inicioPendiente=()=>!remoto?null:faltaVE()?'VE':!data.dates[s]?s:null;
function label(r){const start=data.dates[r.s||s];return 'Día '+r.d+' · +'+r.h+' h'+(start?' · '+m.when(start,r.h):'');}
function choosePot(){const deaths=m.firstDeaths(data.rows),q=context();n=m.remaining(data.rows,q,drafts,deaths)[0]??m.missing(data.rows,q,deaths)[0]??m.activePots(deaths,q)[0]??null;reset();}
function reset(){$('save-status').textContent='';}
function show(v){
 view=v;document.body.dataset.view=v;for(const name of Object.keys(names))$(name).hidden=name!==v;
 document.querySelectorAll('.tabs button[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===v)));
 $('screen-title').textContent=names[v];
 if(v==='ledger')drawTable();else if(v==='report')drawReport();else if(v==='setup')loadConfig();
 if(v==='analisis' && !$('estadio-analisis').dataset.elegido)$('estadio-analisis').value=s;
 analisisR?.update();
}
function render(){
 const etapaPendiente=inicioPendiente(), bloqueada=!!etapaPendiente;
 $('seed-fijar-ve').hidden=!bloqueada;$('seed-panel-carga').hidden=bloqueada;
 document.querySelector('.round-panel').hidden=faltaVE();
 $('seed-ronda-selectores').hidden=bloqueada;
 $('seed-inicio-titulo').textContent='Primero fijá el inicio de '+(etapaPendiente??'este estadio');
 $('seed-ir-a-ve').textContent='Fijar fecha y hora de '+(etapaPendiente??'inicio');
 $('seed-ir-a-ve').hidden=!remoto?.rol.calendario;
 $('seed-fijar-aviso').textContent=remoto?.rol.calendario?'La carga se habilita cuando guardes la fecha y hora de inicio.':'Pedile a quien administra el ensayo que fije la fecha y hora de inicio.';
 const plans=data.plan[s];if(!plans.some(r=>r.h===h))h=plans[0]?.h??null;
 $('stage').replaceChildren(...m.stages.map((id,i)=>button((i+1)+'. '+id,s===id,()=>{if(s!==id){s=id;h=data.plan[s][0]?.h??null;choosePot();render();}})));
 $('product').replaceChildren(...Object.entries(m.products).filter(([id])=>!remoto?.producto||id===remoto.producto).map(([id,name])=>opt(id,name)));$('product').value=p;$('product').disabled=!!remoto?.producto;
 const agenda=DalbuCalendario.resumen(data.dates,data.plan).rounds;
 $('round').replaceChildren(...(agenda.length?agenda.map(r=>opt(r.s+"|"+r.h,r.s+" · "+label(r))):[opt('','Sin rondas configuradas')]));
 if(h!==null)$('round').value=s+"|"+h;$('round').disabled=!agenda.length||bloqueada;
 $('round-hint').hidden=bloqueada;
 $('round-hint').textContent=round()?'Horarios desde la hora de inicio del ensayo.':'Definí los horarios de '+s+' en Calendario.';
 $('no-plan').hidden=bloqueada||!!plans.length;$('progress-box').hidden=bloqueada||!plans.length;
 const sections=Object.keys(m.groups), deaths=m.firstDeaths(data.rows);
 const active=sections.map(id=>m.activePots(deaths,{...context(),g:id}));
 const counts=sections.map(id=>m.remaining(data.rows,{...context(),g:id},drafts,deaths).length);
 const pending=sections.map(id=>m.missing(data.rows,{...context(),g:id},deaths).length);
 const left=counts.reduce((a,b)=>a+b,0), total=active.reduce((sum,pots)=>sum+pots.length,0), notSaved=pending.reduce((a,b)=>a+b,0), done=total-notSaved, retired=45-total;
 const groupIdx=sections.indexOf(g), groupMissing=pending[groupIdx], groupLeft=counts[groupIdx];
 $('round-num').textContent=done+'/'+total+' registradas';$('progress').setAttribute('aria-valuenow',String(done));$('progress').setAttribute('aria-valuemax',String(total||1));$('progress').setAttribute('aria-valuetext',total?done+' de '+total+' registradas':'Sin macetas por seguir');$('progress').firstElementChild.style.width=(total?100*done/total:100)+'%';
 $('left').textContent=sections.map((id,i)=>({alta:'Alta',baja:'Baja',testigo:'Testigo'})[id]+' '+counts[i]).join(' · ')+' sin marcar'+(notSaved>left?' · '+(notSaved-left)+' sin guardar':'')+(retired?' · '+retired+(retired===1?' retirada':' retiradas'):'');
 $('groups').replaceChildren(...sections.map(id=>button(m.groups[id],id===g,()=>{if(g!==id){g=id;choosePot();render();}})));
 const groupPots=active[sections.indexOf(g)];
 if(!groupPots.includes(n))choosePot();
 const pots=groupPots.map(nn=>{
  const q=context(nn),existing=data.rows[m.key(q)];
  const prior=round()?m.previous(data.rows,q):null;
  const draft=!existing?drafts.get(m.key(q))?.state:'';
  const visual=m.potState(existing?.state,draft,prior?.state);
  const b=button(String(nn),nn===n,()=>{if(n!==nn){n=nn;reset();render();}});
  const status=existing?' · guardada: '+m.states[existing.state]:draft?' · sin guardar: '+m.states[draft]:' · pendiente';
  b.setAttribute('aria-label','Maceta '+nn+status+(m.isWeak(prior?.state)?' · lectura anterior: débil':''));
  if(existing)b.classList.add('pot-done');
  if(draft)b.classList.add('pot-draft');
  if(visual)b.dataset.state=m.isWeak(visual)?'debil':visual;
  b.disabled=!plans.length;return b;
 });
 $('pots').replaceChildren(...pots);
 $('no-active').hidden=!round()||groupPots.length>0;
 $('weak-key').hidden=!pots.some(b=>b.dataset.state==='debil');
 const c=context(), existing=n===null?null:data.rows[m.key(c)];
 $('pot-title').textContent=n===null?'Sin macetas en seguimiento':'Maceta '+n;
 const draft=drafts.get(m.key(c)), answer=draft?.state??'';
 $('pot-status').textContent=existing?'Ya registrada':!round()?'Sin ronda':n===null?'':answer?'Marcada · sin guardar':'Pendiente';
 const prior=round()&&n!==null?m.previous(data.rows,c):null;
 const shown=existing??prior, last=$('last');
 const message=existing?'Observación guardada en esta ronda: '+m.states[existing.state]+'.':prior?'Lectura anterior: '+label(prior)+' · '+m.states[prior.state]+'.':'';
 last.hidden=!message;last.textContent=message;last.classList.toggle('recorded',!!existing);
 last.classList.toggle('state-weak',m.isWeak(shown?.state));
 const marked=existing?(m.isDead(existing.state)?'muerta':existing.state):answer;
 document.querySelectorAll('[data-answer]').forEach(b=>{b.disabled=!round()||n===null||!!existing||!!remoto&&!remoto.rol.cargar;b.setAttribute('aria-pressed',String(marked===b.dataset.answer));});
 $('note').disabled=!round()||n===null||!!existing;
 $('note').value=existing?.note??draft?.note??'';
 $('batch-state').textContent=round()&&groupMissing?((groupMissing-groupLeft)+' de '+groupMissing+' seleccionadas · '+(groupLeft?groupLeft+' sin marcar':'revisá y guardá el tratamiento')):'';
 $('save').hidden=!!groupLeft||!groupMissing||!round();
 $('save').disabled=bloqueada||$('save').hidden||!!remoto&&!remoto.rol.cargar;
 $('seed-carga-tabla').disabled=bloqueada||!round()||!remoto?.rol.cargar||!groupMissing;
 if(view==='analisis')analisisR?.update();else if(view==='report')drawReport();
}
$('round').onchange=e=>{const [etapa,hora]=e.target.value.split('|');if(!m.stages.includes(etapa)||!data.dates[etapa]||!data.plan[etapa].some(r=>r.h===Number(hora)))return;s=etapa;h=Number(hora);choosePot();render();};
$('product').onchange=e=>{if(remoto?.producto)return;p=e.target.value;choosePot();render();};
$('seed-carga-tabla').onclick=()=>{
 if($('seed-carga-tabla').disabled||!remoto?.rol.cargar||!round()||inicioPendiente()||guardando)return;
 const q=context(),ensayo=remoto,pendientes=m.missing(data.rows,q),scope=JSON.stringify([q.p,q.s,q.g,q.h,q.d]);
 const rows=pendientes.flatMap(n=>{const v=drafts.get(m.key({...q,n}));return v?[{n,state:v.state,note:v.note}]:[]});
 DalbuCargaTabla.abrir({titulo:m.products[q.p]+' · '+q.s+' · '+label({...round(),s:q.s})+' · '+m.groups[q.g],pendientes,borradores:rows,aplicar(lecturas){
  const ahora=context();
  if(remoto!==ensayo||!remoto?.rol.cargar||guardando||inicioPendiente()||JSON.stringify([ahora.p,ahora.s,ahora.g,ahora.h,ahora.d])!==scope)throw Error('Cambió el ensayo o la ronda. Volvé a abrir la planilla.');
  const actual=m.missing(data.rows,ahora);
  if(JSON.stringify(actual)!==JSON.stringify(pendientes))throw Error('Las macetas pendientes cambiaron. Volvé a abrir la planilla.');
  const validas=DalbuCargaTabla.validar(lecturas,actual,true);
  for(const r of validas)drafts.set(m.key({...ahora,n:r.n}),{state:r.state,note:r.note,at:new Date().toISOString()});
  choosePot();render();setTimeout(()=>{if(!$('save').disabled)$('save').click()},0);
 }});
};
$('notes-open').onclick=()=>$('notes-dialog').showModal();
$('notes-close').onclick=()=>$('notes-dialog').close();
$('user').value=data.user;
$('user').onchange=async()=>{if(remoto)return;try{await saveData({...data,user:$('user').value.trim().slice(0,60)});}catch{$('global').textContent='No se pudo guardar el nombre en este navegador.';}};
$('note').oninput=()=>{
 const q=context(), k=m.key(q);
 if(!round()||n===null||data.rows[k])return;
 const draft=drafts.get(k)??{};
 drafts.set(k,{...draft,note:$('note').value});
};
function marcarEstado(state){
 const q=context(),k=m.key(q);
 if(inicioPendiente()||!state||n===null||!round()||data.rows[k]||m.retired(m.firstDeaths(data.rows),q))return;
 drafts.set(k,{state,note:$('note').value,at:new Date().toISOString()});
 const still=m.remaining(data.rows,q,drafts);
 const next=still.find(x=>x>q.n)??still[0];
 if(next!==undefined)n=next;
 reset();render();
 $('save-status').textContent='Maceta '+q.n+' marcada. '+(next===undefined?'Revisá antes de guardar.':'Sigue la maceta '+next+'.');
}
document.querySelectorAll('[data-answer]').forEach(b=>b.onclick=()=>{
 if(b.disabled||inicioPendiente())return;
 marcarEstado(b.dataset.answer);
});
document.querySelectorAll('.tabs button[data-view]').forEach(b=>b.onclick=()=>show(b.dataset.view));
document.querySelector('[data-jump-setup]').onclick=()=>show('setup');
let confirmKeys=[];
$('save').onclick=()=>{
 if($('save').disabled||!round())return;
 const q=context();
 try{
  const batch=m.makeBatch(data.rows,q,drafts,$('user').value);
  confirmKeys=batch.map(m.key);
  $('batch-question').textContent='¿Estás seguro de guardar '+batch.length+(batch.length===1?' lectura':' lecturas')+' de '+m.groups[g]+'?';
  $('batch-list').replaceChildren(...batch.map(r=>E('li','Maceta '+r.n+': '+m.states[r.state]+(r.note?' · '+r.note:''))));
  $('batch-dialog').showModal();
 }catch(e){$('save-status').textContent=e.message;}
};
$('batch-back').onclick=()=>$('batch-dialog').close();
$('batch-yes').onclick=async()=>{
 if(!$('batch-dialog').open||guardando||!remoto?.rol.cargar)return;
 const q=context();
 try{
  const latest=data, expected=m.missing(latest.rows,q).map(num=>m.key({...q,n:num}));
  if(expected.join('|')!==confirmKeys.join('|')){
   data=latest;$('batch-dialog').close();choosePot();render();
   $('save-status').textContent='Las macetas pendientes cambiaron en otra pestaña. Revisá antes de guardar.';
   return;
  }
  const batch=m.makeBatch(latest.rows,q,drafts,$('user').value);
  const nextRows={...latest.rows};
  for(const row of batch)nextRows[m.key(row)]=row;
  await saveData({...latest,user:remoto?'':batch[0].user,rows:nextRows});
  for(const row of batch)drafts.delete(m.key(row));
  $('batch-dialog').close();render();
  $('save-status').textContent=batch.length+(batch.length===1?' lectura guardada · ':' lecturas guardadas · ')+m.groups[g]+'.';
  window.EspomeroFeedback?.saved();
 }catch(e){$('batch-dialog').close();$('save-status').textContent='No se guardaron las lecturas. '+e.message;}
};
$('batch-edit-help').textContent='Si algo no coincide, volvé y tocá el número de la maceta para corregirlo.';
window.addEventListener('beforeunload',event=>{
 if([...drafts.values()].some(x=>x.state)){event.preventDefault();event.returnValue='';}
});
const seedRConfig={
 scriptUrl:'./Espomero.R?v=survival1',
 getInput:()=>{
  const filas=records().filter(r=>r.p===p&&r.s===$('estadio-analisis').value);
  if(!filas.length)return null;
  return {csv:LemarR.csv(['Principio activo','Estado fenológico','Día','Horas desde inicio','Tratamiento','Maceta','Estado del insecto'],
   filas.map(r=>[m.products[r.p],r.s,r.d,r.h,m.groups[r.g],r.n,m.states[r.state]]))};
 },
 runCode:'analizar_espomero("/tmp/lemar/input.csv","/tmp/lemar/out",usar_calendario=FALSE,supervivencia=FALSE)',
 outputs:[{file:'mortalidad_corregida_abbott.csv',label:'Mortalidad corregida · Abbott por ronda',type:'csv'},
  {file:'mortalidad_corregida_abbott.svg',label:'Gráfico de mortalidad corregida',type:'svg'},
  {file:'resumen_por_ronda.csv',label:'Resumen de mortalidad observada por ronda',type:'csv'},
  {file:'mortalidad_por_producto_y_estadio.pdf',label:'Gráfico de mortalidad observada en PDF',type:'pdf'},
  {file:'revisar_macetas.csv',label:'Lecturas para revisar',type:'csv',open:false},
  {file:'LEEME_resultados.txt',label:'Cómo leer los resultados',type:'txt',open:false}]
};
const seedR=window.LemarR?.mount($('esp-analisis-r'),seedRConfig);
const seedSurvival=window.LemarR?.mountSurvival?.($('esp-analisis-r'),{...seedRConfig,runCode:'analizar_espomero("/tmp/lemar/input.csv","/tmp/lemar/out",usar_calendario=FALSE,supervivencia=TRUE)'});
const analisisR={update(){seedR?.update();seedSurvival?.update();}};
for(const id of m.stages)$('estadio-analisis').append(opt(id,id));
$('estadio-analisis').onchange=()=>{$('estadio-analisis').dataset.elegido='1';analisisR?.update();};
const sorted=list=>list.sort((a,b)=>a.s.localeCompare(b.s)||a.h-b.h||a.p.localeCompare(b.p)||a.g.localeCompare(b.g)||a.n-b.n);
const rowsInView=()=>sorted(records().filter(r=>!$('table-filter').checked||(r.p===p&&r.s===s)));
function tr(values){const row=E('tr');for(const v of values)row.append(E('td',v));return row;}
function drawTable(){
 const list=rowsInView();$('table-count').textContent=list.length+' lecturas'+($('table-filter').checked?' · '+m.products[p]+' · '+s:' · todos los curasemillas');
 $('no-rows').hidden=!!list.length;$('table-wrap').hidden=!list.length;$('csv').disabled=!list.length;
 const acciones=!!remoto&&(remoto.rol.editar||remoto.rol.borrar);
 $('dalbu-table-actions').hidden=!acciones;
 $('rows').replaceChildren(...list.map(r=>{
   const fila=tr([m.products[r.p],r.s,label(r),m.groups[r.g],r.n,m.states[r.state],r.user||'—',new Date(r.at).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires'}),r.note||'—']);
   if(acciones){
    const control=E('td');
    if(remoto.rol.editar)control.append(button('Corregir',false,()=>editarLectura(r)));
    if(remoto.rol.borrar)control.append(button('Borrar',false,()=>borrarLectura(r)));
    fila.append(control);
   }
   return fila;
 }));
}
const editarForm=$('dalbu-correccion-form'), editarDlg=$('dalbu-correccion');
let correccion=null;
function coincide(r){return JSON.stringify(data.rows[m.key(r)])===JSON.stringify(r);}
function editarLectura(r){
 if(!remoto?.rol.editar||!coincide(r))return;
 correccion=r;editarForm.elements.estado.replaceChildren(...Object.entries(m.states).filter(([k])=>k===r.state||!['debil','viva','muerta_planta'].includes(k)).map(([k,v])=>opt(k,v)));
 editarForm.elements.estado.value=r.state;editarForm.elements.nota.value=r.note;
 $('dalbu-correccion-aviso').textContent='';editarDlg.showModal();
}
$('dalbu-correccion-cancelar').onclick=()=>editarDlg.close();
editarForm.onsubmit=async e=>{
 e.preventDefault();const previo=correccion,b=editarForm.querySelector('[type=submit]');
 if(b.disabled)return;
 if(!remoto?.rol.editar||!previo||!coincide(previo)){$('dalbu-correccion-aviso').textContent='La lectura cambió. Volvé a abrirla antes de corregir.';return;}
 b.disabled=true;
 try{
  const cambio=m.makeRow(previo,editarForm.elements.estado.value,previo.user,editarForm.elements.nota.value,previo.at);
  await saveData({...data,rows:{...data.rows,[m.key(previo)]:cambio}});
  editarDlg.close();$('dalbu-tabla-aviso').textContent='Corrección confirmada.';
 }catch(e){$('dalbu-correccion-aviso').textContent=e.message;}
 finally{b.disabled=false;}
};
async function borrarLectura(r){
 if(!remoto?.rol.borrar||!coincide(r))return;
 if(!window.confirm('¿Borrar la lectura de la maceta '+r.n+' ('+r.s+', +'+r.h+' h)?'))return;
 if(!remoto?.rol.borrar||!coincide(r))return;
 try{
  const rows={...data.rows};delete rows[m.key(r)];
  await saveData({...data,rows});$('dalbu-tabla-aviso').textContent='Lectura borrada de la planilla.';
 }catch(e){$('dalbu-tabla-aviso').textContent=e.message;}
}
$('table-filter').onchange=drawTable;
$('csv').onclick=()=>{
 const list=rowsInView();if(!list.length)return;
 const url=URL.createObjectURL(new Blob([m.csv(list)],{type:'text/csv;charset=utf-8'}));
 const link=E('a');link.href=url;link.download='dalbuseed-lecturas.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
function svg(tag,attrs,text){
 const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [a,v] of Object.entries(attrs))node.setAttribute(a,String(v));if(text!=null)node.textContent=text;return node;
}
function drawReport(){
 const raw=records().filter(r=>r.p===p&&r.s===s), deaths=m.firstDeaths(raw);
 const list=raw.filter(r=>!m.retired(deaths,r));
 const groups=Object.keys(m.groups),time=data.plan[s],rounds=list.filter(r=>r.h===h),x1=57,x2=655,y1=22,y2=234,xmax=time.at(-1)?.h||1;
 const fmt=x=>x==null?'—':x.toLocaleString('es-AR',{maximumFractionDigits:1})+' %';
 $('report-title').textContent='Mortalidad observada · '+m.products[p]+' · '+s;
 $('stats').replaceChildren(...groups.map(g=>{
  const a=m.summarize(rounds.filter(r=>r.g===g)),d=E('div');d.className='metric';
  d.append(E('div',m.groups[g]),E('strong',fmt(a.percent)),E('small',a.dead+' muertas / '+a.n+' observadas'+(a.weak?' · '+a.weak+(a.weak===1?' débil':' débiles'):'')));return d;
 }));
 const x=v=>x1+(x2-x1)*v/xmax,y=v=>y2-(y2-y1)*v/100,plot=$('chart');plot.replaceChildren();
 for(const val of [0,25,50,75,100]){plot.append(svg('line',{x1,x2,y1:y(val),y2:y(val),stroke:'#634968'}),svg('text',{x:12,y:y(val)+4,fill:'#ecd5ed','font-size':13},val+'%'));}
 for(const val of [0,...new Set(time.filter((r,i)=>i===time.length-1||[24,48,72,96,120].includes(r.h)).map(r=>r.h))])plot.append(svg('text',{x:x(val),y:258,fill:'#ecd5ed','text-anchor':val===0?'start':val===xmax?'end':'middle','font-size':13},val+' h'));
 for(const g of groups){
  const place=time.map(t=>{const a=m.summarize(list.filter(r=>r.h===t.h&&r.g===g));return a.percent==null?null:[x(t.h),y(a.percent)];});
  for(let i=0;i<place.length;i++){
   const cur=place[i],prev=place[i-1];if(!cur)continue;
   if(prev)plot.append(svg('line',{x1:prev[0],y1:prev[1],x2:cur[0],y2:cur[1],stroke:colors[g],'stroke-width':2.4}));
   plot.append(svg('circle',{cx:cur[0],cy:cur[1],r:4,fill:colors[g]}));
  }
 }
 window.DalbuGraficas?.mount($('report').querySelector('.tools'),{
  id:'DalbuSeed',percent:true,title:'Mortalidad observada',subtitle:m.products[p]+' · '+s,
  palette:'Ciruela',x:'Tiempo desde el inicio',xunit:'h',y:'Mortalidad',yunit:'%',
  series:groups.map(g=>({name:m.groups[g],values:time.map(t=>({
    x:t.h,y:m.summarize(list.filter(r=>r.h===t.h&&r.g===g)).percent??null
  }))}))
 });
 $('legend').replaceChildren(...groups.map(g=>{const k=E('span',m.groups[g]);k.style.setProperty('--ink',colors[g]);return k;}));
 $('chart-note').textContent=list.length?'Se muestran solo rondas observadas. Los huecos sin lecturas no se unen.':'Todavía no hay lecturas en esta selección.';
 const table=E('table'),head=E('thead'),th=E('tr'),body=E('tbody');
 for(const text of ['Ronda',...groups.map(g=>m.groups[g])])th.append(E('th',text));head.append(th);table.append(head,body);
 body.replaceChildren(...time.map(t=>tr([label(t),...groups.map(g=>{const a=m.summarize(list.filter(r=>r.h===t.h&&r.g===g));return a.n?a.dead+'/'+a.n+' · '+fmt(a.percent):m.activePots(deaths,{p,s,g,h:t.h}).length?'Pendiente':'Sin seguimiento';})])));
 $('report-table').replaceChildren(table);
}
for(const id of m.stages)$('config-stage').append(opt(id,id));
let mesCalendario=null,diaElegido="",filtroCalendario="todos";
const formatMes=new Intl.DateTimeFormat('es-AR',{month:'long',year:'numeric',timeZone:'UTC'});
const formatDia=new Intl.DateTimeFormat('es-AR',{dateStyle:'long',timeZone:'UTC'});
function saltarMes(fecha){
 const date=fecha?new Date(fecha.slice(0,10)+'T00:00:00Z'):new Date();
 mesCalendario=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),1));
}
function dibujarCalendario(){
 if(!mesCalendario)saltarMes();
 const grid=$('seed-cal-grid'),inicios=$('seed-inicios'),estado=$('config-stage').value;
 const puede=!!remoto?.rol.calendario&&(!faltaVE()||estado==='VE');
 const agenda=DalbuCalendario.resumen(data.dates,data.plan);
 // Mantener separados el calendario previsto y las lecturas observadas de este producto.
 const counts=new Map();
 for(const row of records())if(row.p===p){
   const key=row.s+'|'+row.h;
   counts.set(key,(counts.get(key)||0)+1);
 }
 for(const r of agenda.rounds)r.lecturas=counts.get(r.s+'|'+r.h)||0;
 const totales=new Map(m.stages.map(k=>[k,agenda.rounds.filter(r=>r.s===k&&r.lecturas>0).length]));
 $('seed-cal-filtros').replaceChildren(...['todos',...m.stages].map(k=>button(k==='todos'?'Todos':k,k===filtroCalendario,()=>{filtroCalendario=k;dibujarCalendario();})));
 $('seed-mes').textContent=formatMes.format(mesCalendario);
 grid.replaceChildren(...['Lu','Ma','Mi','Ju','Vi','Sá','Do'].map(x=>E('span',x)));
 const primero=(mesCalendario.getUTCDay()+6)%7;
 for(let i=0;i<primero;i++)grid.append(E('span'));
 const d=new Date(mesCalendario);
 while(d.getUTCMonth()===mesCalendario.getUTCMonth()){
  const iso=d.toISOString().slice(0,10);
  const marcas=DalbuCalendario.filtrar(agenda.days.get(iso),filtroCalendario);
  const b=button(String(d.getUTCDate()),iso===diaElegido,()=>{diaElegido=iso;actualizarFecha();dibujarCalendario();$('seed-cal-grid').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});});
  b.type='button';b.dataset.dia=iso;
  b.setAttribute('aria-label',formatDia.format(d)+(marcas?.size?' · '+DalbuCalendario.descripcion(marcas):''));
  const leidas=[...(marcas?.values()||[])].flatMap(x=>x.rondas).filter(r=>r.lecturas>0).length;
  if(leidas){
   b.classList.add('con-datos');
   b.setAttribute('aria-label',b.getAttribute('aria-label')+' · '+leidas+' rondas con lecturas');
  }
  b.append(DalbuCalendario.chips(marcas));
  if(marcas?.size)b.classList.add('seed-cal-marca');
  grid.append(b);d.setUTCDate(d.getUTCDate()+1);
 }
 $('seed-dia-detalle').textContent=diaElegido?'Rondas del '+formatDia.format(new Date(diaElegido+'T00:00:00Z')):'Elegí un día para ver sus rondas';
 DalbuCalendario.detalle($('seed-rondas-dia'),DalbuCalendario.filtrar(agenda.days.get(diaElegido),filtroCalendario),r=>{
  if(!data.dates.VE||!data.dates[r.s])return;
  s=r.s;h=r.h;choosePot();show('capture');render();
 });
 $('seed-fin-repeticion').textContent='Fin previsto de la repetición: '+(Number.isFinite(agenda.fin)?DalbuCalendario.label(agenda.fin,true):'cuando estén fijados los cuatro estadios');
 inicios.replaceChildren(...agenda.etapas.map(({s:k,inicio,fin,progreso})=>{
  const b=button(k,k===estado,()=>{$('config-stage').value=k;configRead(true);$('seed-inicios').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});});
  b.type='button';b.dataset.estado=k;b.disabled=faltaVE()&&k!=='VE';
  b.append(E('small','Inicio: '+DalbuCalendario.label(inicio)),E('small','Fin: '+DalbuCalendario.label(fin)));
  const report=E('small',totales.get(k)+'/'+data.plan[k].length+' rondas con datos');
  report.className='seed-progress-text';b.append(report);
  const bar=E('span');bar.className='cal-progreso';bar.dataset.estadio=k;bar.setAttribute('role','progressbar');bar.setAttribute('aria-valuenow',progreso);bar.setAttribute('aria-label','Tiempo previsto de '+k);bar.title=progreso+' % del tiempo previsto';const fill=E('i');fill.style.width=progreso+'%';bar.append(fill);b.append(bar);
  return b;
 }));
}
function moverMes(n){if(!mesCalendario)saltarMes();mesCalendario.setUTCMonth(mesCalendario.getUTCMonth()+n);dibujarCalendario();}
$('seed-mes-prev').onclick=()=>moverMes(-1);
$('seed-mes-next').onclick=()=>moverMes(1);
function actualizarFecha(){
 const etapa=$('config-stage').value;
 const inputs=[$('seed-hora'),$('seed-minutos')];
 const [hora,minuto]=inputs.map(input=>input.value.trim());
 const permite=!!remoto?.rol.calendario&&(!faltaVE()||etapa==='VE');
 const valido=[hora,minuto].every(x=>/^\d{1,2}$/.test(x))&&Number(hora)<24&&Number(minuto)<60;
 const value=diaElegido&&valido?diaElegido+'T'+hora.padStart(2,'0')+':'+minuto.padStart(2,'0'):'';
 $('start-date').value=value;
 $('seed-etiqueta-fecha').textContent=etapa+' · '+(diaElegido?formatDia.format(new Date(diaElegido+'T00:00:00Z')):'Elegí un día en el calendario')+' · hora argentina';
 for(const input of inputs)input.disabled=!permite||!diaElegido;
 $('seed-reloj-abrir').disabled=!permite||!diaElegido;
 $('seed-reloj-abrir').textContent=valido?hora.padStart(2,'0')+':'+minuto.padStart(2,'0')+'  ◷':'Elegir hora  ◷';
 $('save-date').disabled=!permite||!value||value===data.dates[etapa];
 $('seed-seguir-carga').disabled=!data.dates.VE||!data.dates[etapa];
}
$('seed-hora').oninput=$('seed-minutos').oninput=actualizarFecha;
$('seed-seguir-carga').onclick=()=>{
 const etapa=$('config-stage').value;
 if(!data.dates.VE||!data.dates[etapa])return;
 if(s!==etapa){s=etapa;h=data.plan[s][0]?.h??null;choosePot();}
 show('capture');render();
};
function configRead(mover=false){
 const sinPermiso=!!remoto&&!remoto.rol.calendario;
 const id=$('config-stage').value,fecha=data.dates[id];
 $('config-stage').disabled=faltaVE();
 const [date,time]=fecha.split('T'),[hora,minuto]=(time||'').split(':');
 diaElegido=date||'';$('seed-hora').value=hora||'';$('seed-minutos').value=minuto||'';
 $('save-plan').disabled=sinPermiso;
 $('plan').value=m.planText(data.plan[id]);$('copy-plan').disabled=id==='VE'||sinPermiso;
 $('config-status').textContent='';if(mover)saltarMes(fecha);
 actualizarFecha();dibujarCalendario();
}
function loadConfig(){filtroCalendario='todos';$('config-stage').value=inicioPendiente()||s;configRead(true);}
setInterval(()=>{if(view==='setup'&&!document.hidden&&!document.querySelector('dialog[open]')&&mesCalendario)dibujarCalendario();},60000);
$('seed-ir-a-ve').onclick=()=>show('setup');
$('config-stage').onchange=()=>configRead(true);
$('copy-plan').onclick=()=>{$('plan').value=m.planText(data.plan.VE);$('config-status').textContent='Horarios copiados. Guardá el calendario para aplicarlos.';};
$('save-plan').onclick=async()=>{
 try{
  if(remoto&&!remoto.rol.calendario)throw Error('No tenés permiso para cambiar el calendario.');
  const id=$('config-stage').value,plan=m.parsePlan($('plan').value);
  const used=records().filter(r=>r.s===id);
  if(used.some(r=>!plan.some(t=>t.h===r.h&&t.d===r.d)))throw Error('No se puede cambiar o quitar una ronda que ya tiene lecturas.');
  await saveData({...data,plan:{...data.plan,[id]:plan}});
  if(s===id&&!round()){h=plan[0]?.h??null;choosePot();}
  render();dibujarCalendario();$('config-status').textContent=id+': '+plan.length+' rondas guardadas.';
 }catch(e){$('config-status').textContent=e.message;}
};
$('save-date').onclick=async()=>{try{if(remoto&&!remoto.rol.calendario)throw Error('No tenés permiso para cambiar el calendario.');const stage=$('config-stage').value,value=$('start-date').value;if(!value)throw Error('Elegí una fecha y hora válida para iniciar '+stage+'.');await saveData({...data,dates:{...data.dates,[stage]:value}});render();configRead(true);$('config-status').textContent='Fecha de inicio guardada.';}catch(e){$('config-status').textContent=e.message;}};
$('fs').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else throw Error();}catch{$('global').textContent='Este navegador no permitió activar pantalla completa.';}};
document.addEventListener('fullscreenchange',()=>{$('fs').setAttribute('aria-label',document.fullscreenElement?'Salir de pantalla completa':'Pantalla completa');$('fs').querySelector('span').textContent=$('fs').getAttribute('aria-label');});
function estadoRemoto(value){
 if(!value||Array.isArray(value)||typeof value!=='object')throw Error('Formato de ensayo inválido.');
 if(Object.keys(value).length===0)return m.init();
 if(value.protocol2!==true||!value.rows||!value.plan||!value.dates)throw Error('Formato de ensayo inválido.');
 const normalized=m.decode(JSON.stringify(value));
 if(Object.keys(normalized.rows).length!==Object.keys(value.rows).length)throw Error('El ensayo contiene lecturas no reconocidas.');
 return normalized;
}
window.DalbuSeedCaptura={
 validar:estadoRemoto,
 puedeCambiar:()=>!guardando&&![...drafts.values()].some(x=>x.state||x.note),
 conectar(inicial,rol,guardar,producto=null){
  if(remoto||!this.puedeCambiar())throw Error('El registro no se puede cambiar ahora.');
  if(producto!==null&&!Object.hasOwn(m.products,producto))throw Error('Curasemillas no válido.');
  const local={data,p,s,h,g,n};
  remoto={rol,guardar,revision:-1,producto};
  if(producto)p=producto;
  $('user').value='';
  const actualizar=({datos,revision})=>{
   if(!remoto||revision<=remoto.revision)return;
   if(producto&&Object.values(datos.rows).some(r=>r.p!==producto))throw Error('Lecturas fuera de este subensayo.');
   data=datos;remoto.revision=revision;
   if(!round())h=data.plan[s][0]?.h??null;
   if(round()&&(n===null||!m.activePots(m.firstDeaths(data.rows),context()).includes(n)))choosePot();
   render();if(view==='setup')dibujarCalendario();
  };
  actualizar(inicial);
  show('setup');
  return {actualizar,desconectar(){
   remoto=null;drafts.clear();({data,p,s,h,g,n}=local);
   $('user').value=data.user||'';$('note').value='';
   document.querySelectorAll('dialog[open]:not(#tagoseed-equipo)').forEach(d=>d.close());
   choosePot();show('capture');render();
  },revocar(){
   remoto=null;drafts.clear();data=m.init();
   $('user').value='';$('note').value='';
   document.querySelectorAll('dialog[open]:not(#tagoseed-equipo)').forEach(d=>d.close());
   document.body.replaceChildren(Object.assign(document.createElement('p'),{textContent:'Sesión cerrada. Volvé a ingresar en DalbuTrack.'}));
  }};
 }
};
if(!round())h=data.plan[s][0]?.h??null;
if(round())choosePot();
render();
})();
