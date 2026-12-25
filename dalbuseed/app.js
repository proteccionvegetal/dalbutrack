(() => {
'use strict';
const m=Espomero,$=id=>document.getElementById(id);
const names={home:'Inicio',capture:'Toma de datos',ledger:'Planilla',report:'Avance',setup:'Calendario',analisis:'Análisis R'};
const chartPalettes={
 dark:{bg:'#251832',ink:'#f4e6fa',grid:'#715779',colors:{alta:'#e5b5ff',baja:'#ff7eac',testigo:'#ffd2b1'}},
 light:{bg:'#faf5ff',ink:'#382443',grid:'#ded1e9',colors:{alta:'#75449f',baja:'#b63570',testigo:'#ab571d'}}
};
const chartTheme='dark';
document.body.dataset.seedChartTheme='dark';

let rondaAgenda=[],data=m.init(),view='home',s='VE',p='thiodicarb',g='testigo',h=2,n=1;
const drafts=new Map();
let remoto=null, historico=null, guardando=false, compararCarga=false, ledgerPage=0, ledgerStage=null, ledgerRound='todos', ledgerGroup='todos';
async function saveData(next){
 if(historico)throw Error("El registro histórico es de solo lectura.");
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
const faltaVE=()=>!historico&&!!remoto&&!data.dates.VE;
const inicioPendiente=()=>historico||!remoto?null:faltaVE()?'VE':!data.dates[s]?s:null;
function label(r){if(historico)return 'Día '+r.d+' · +'+r.h+' h';const start=data.dates[r.s||s];return 'Día '+r.d+' · +'+r.h+' h'+(start?' · '+m.when(start,r.h):'');}
const formatoFecha=f=>typeof f==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(f)?f.split('-').reverse().join('/'):'Sin fecha de matriz';
function actualizarPaso(bloqueada,done,total){
 const pos=rondaAgenda.findIndex(r=>r.s===s&&r.h===h),r=round();
 $('seed-round-prev').disabled=bloqueada||pos<=0;$('seed-round-next').disabled=bloqueada||pos<0||pos>=rondaAgenda.length-1;
 $('seed-round-title').textContent=r?s+' · Día '+r.d+' · +'+r.h+' h':'Sin ronda configurada';
 let time='';
 if(r&&historico){
  const stamp=id=>fechaGrupo(id), stamps=['testigo','baja','alta'].map(stamp);
  time=(compararCarga||view==='ledger')&&new Set(stamps).size>1?'Fecha y reloj por tratamiento':stamp(g);
 }else if(r&&data.dates[s])time=m.when(data.dates[s],r.h);
 $('seed-round-time').textContent=time;
 const numero=r?data.plan[s].findIndex(x=>x.h===h)+1:0;
 $('seed-round-progress').textContent=r?'Ronda '+numero+'/'+data.plan[s].length+' · '+done+'/'+total+' reg.':'';
 $('seed-ronda-selectores').classList.toggle('seed-product-locked',!!remoto?.producto);
}
function fechaGrupo(id){
 const grupo=historico?.matrices.get(s+'|'+id),i=data.plan[s].findIndex(x=>x.h===h),raw=grupo?.rondas[i];
 return 'Matriz '+formatoFecha(DalbuSeedHistorico.fecha(grupo))+' · Reloj '+(raw?.[2]||'sin dato');
}
const nombreEnsayo=()=>document.getElementById('dalbuseed-actual')?.textContent?.trim()||m.products[p];
function exportGuard(){const ensayo=remoto,registro=historico;return async()=>!!ensayo&&remoto===ensayo&&historico===registro&&(!registro||await registro.autorizar()&&historico===registro);}
function exportPotsSnapshot(){
 const deaths=m.firstDeaths(data.rows),r=round();
 const groups=['testigo','baja','alta'].map(id=>{
  const count={alive:0,dead:0,pending:0,retired:0};
  const pots=m.pots.map(nn=>{const q={...context(nn),g:id},saved=data.rows[m.key(q)],retired=!historico&&!saved&&m.retired(deaths,q);
   const status=saved?(m.isDead(saved.state)?'dead':m.isWeak(saved.state)?'weak':'alive'):retired?'retired':'pending';
   count[status==='weak'?'alive':status]++;return {n:nn,state:saved?(m.isWeak(saved.state)?'debil':m.isDead(saved.state)?'muerta':saved.state):null,status,saved:!!saved};
  });
  return {name:m.groups[id],stats:Object.entries(count).map(([status,value])=>({status,value,label:{alive:'Vivas',dead:'Muertas',pending:'Pendientes',retired:'Retiradas'}[status]})),date:historico?fechaGrupo(id):data.dates[s]?m.when(data.dates[s],r.h):'Sin fecha',pots};
 });
 return {title:'DalbuSeed · Macetas por medición',subtitle:nombreEnsayo()+' · '+m.products[p]+' · '+s+' · Día '+r.d+' · +'+r.h+' h',groups,filename:'DalbuSeed-macetas-'+s+'-'+r.h+'h.png'};
}
function dibujarComparacion(target){
 const r=round(),head=E('div');head.className='seed-comp-head';
 const titles=E('div');titles.append(E('h2','Los 3 tratamientos · '+s),E('small',r?'Lecturas guardadas · '+m.products[p]:'Sin medición configurada'));
 head.append(titles);
 if(r&&(historico||data.dates[s]))head.append(DalbuSeedPNG.button('Descargar PNG',(tema,progress)=>DalbuSeedPNG.pots(exportPotsSnapshot(),tema,progress),exportGuard()));
 target.replaceChildren(head);
 if(!r||(!historico&&!data.dates[s])){target.append(E('p','Sin fecha o medición configurada para este estadio.'));return;}
 const box=E('div');box.className='seed-comp-grid';
 const deaths=m.firstDeaths(data.rows),totales={alive:0,dead:0,pending:0,retired:0};
 for(const id of ['testigo','baja','alta']){
  const card=E('article'),title=E('h3',m.groups[id]),summary=E('p'),grid=E('div');card.className='seed-comp-card';card.dataset.tratamiento=id;grid.className='seed-comp-pots';grid.setAttribute('role','group');grid.setAttribute('aria-label',m.groups[id]+' · Macetas');
  const count={alive:0,dead:0,pending:0,retired:0,weak:0};
  for(const nn of m.pots){
   const q={...context(nn),g:id},saved=data.rows[m.key(q)],retired=!historico&&!saved&&m.retired(deaths,q);
   let key='pending',status='Pendiente (sin guardar)';
   if(saved){key=m.isDead(saved.state)?'dead':m.isWeak(saved.state)?'weak':'alive';status=m.states[saved.state];count[key==='dead'?'dead':'alive']++;if(key==='weak')count.weak++;}
   else if(retired){key='retired';status='Retirada previamente · sin lectura en esta ronda';count.retired++;}
   else count.pending++;
   const pot=button('',false,()=>{g=id;n=nn;reset();compararCarga=false;show('capture');render();});pot.removeAttribute('aria-pressed');pot.className='seed-comp-pot';pot.dataset.status=key;pot.dataset.maceta=nn;pot.textContent=String(nn);if(saved){pot.classList.add('pot-done');pot.dataset.state=m.isWeak(saved.state)?'debil':m.isDead(saved.state)?'muerta':saved.state;}pot.setAttribute('aria-label','Maceta '+nn+' · '+m.groups[id]+' · '+status);pot.title=status;
   // Do not invite a capture on a retired or permission-blocked pot.
   if(!historico&&(retired||!remoto?.rol.cargar&&!saved))pot.disabled=true;
   grid.append(pot);
  }
  summary.className='seed-comp-summary';
  for(const [key,label] of [['alive','Vivas'],['dead','Muertas'],['pending','Pend.'],['retired','Retiradas']]){
   const item=E('span');item.dataset.status=key;item.append(E('strong',String(count[key])),E('small',label));summary.append(item);
   totales[key]+=count[key];
  }
  card.append(title,summary,grid);
  if(historico){const fecha=E('small',fechaGrupo(id));fecha.className='seed-comp-date';card.append(fecha);}
  box.append(card);
 }
 target.append(box);
 const legend=E('div');legend.className='seed-comp-legend';
 for(const [state,label] of [['viva_planta','Viva'],['viva_fuera','Viva fuera'],['debil','Débil'],['muerta','Muerta'],['pending','Pendiente'],['retired','Retirada']]){const item=E('span');item.dataset.legend=state;item.textContent=label;legend.append(item);}
 legend.append(E('span','✓ Guardada'));target.append(legend);
}
function moverRonda(delta){
 const i=rondaAgenda.findIndex(r=>r.s===s&&r.h===h),r=rondaAgenda[i+delta];
 if(i<0||!r)return;
 const select=$('round');if(select.disabled)return;select.value=r.s+'|'+r.h;select.dispatchEvent(new Event('change'));
}
function choosePot(){if(historico){n=1;reset();return;}const deaths=m.firstDeaths(data.rows),q=context();n=m.remaining(data.rows,q,drafts,deaths)[0]??m.missing(data.rows,q,deaths)[0]??m.activePots(deaths,q)[0]??null;reset();}
function reset(){$('save-status').textContent='';}
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let giroPausado=false;
function actualizarGiro(){
 const img=$('seed-home-maceta'),control=$('seed-home-motion'),quiet=motion.matches||giroPausado||view!=='home';
 const src=quiet?'../cidex/media-maceta-vertical.webp':'../cidex/media-maceta-loop.webp?v=3';
 if(img.getAttribute('src')!==src)img.setAttribute('src',src);
 control.hidden=motion.matches;control.textContent=giroPausado?'Reanudar giro':'Pausar giro';control.setAttribute('aria-pressed',String(giroPausado));
}
$('seed-home-motion').onclick=()=>{giroPausado=!giroPausado;actualizarGiro();};
$('seed-home-maceta').addEventListener('error',()=>{giroPausado=true;actualizarGiro();},{once:true});
motion.addEventListener?.('change',actualizarGiro);
function dibujarInicio(){
 const list=remoto?records():[],n=x=>x.toLocaleString('es-AR');
 $('seed-home-readings').textContent=n(list.length);
 $('seed-home-pots').textContent=n(new Set(list.map(r=>[r.p,r.s,r.g,r.n].join('|'))).size);
 $('seed-home-rounds').textContent=n(new Set(list.map(r=>[r.p,r.s,r.h].join('|'))).size);
 $('seed-home-status').textContent=historico?'Histórico · solo lectura':remoto?.rol.cargar?'Ensayo real · registro habilitado':'Ensayo real · consulta';
 $('seed-home-capture-note').textContent=historico?'Consultar datos originales por maceta':remoto?.rol.cargar?'Registrar lecturas por maceta':'Consultar lecturas por maceta';
}
document.querySelectorAll('[data-home-view]').forEach(b=>b.onclick=()=>{if(remoto)show(b.dataset.homeView);});
function show(v){
 view=v;document.body.dataset.view=v;for(const name of Object.keys(names))$(name).hidden=name!==v;
 document.querySelectorAll('.tabs button[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===v)));
 $('screen-title').textContent=names[v];
 actualizarGiro();if(v==='home')dibujarInicio();else if(v==='ledger')drawTable();else if(v==='report')drawReport();else if(v==='setup')loadConfig();
 if(v==='analisis' && !$('estadio-analisis').dataset.elegido)$('estadio-analisis').value=historico&&!matchMedia('(max-width:730px)').matches?'todos':s;
 analisisR?.update();
}
function render(){
 const etapaPendiente=inicioPendiente(), bloqueada=!!etapaPendiente;
 $('seed-captura-col').textContent=historico?'Fecha matriz / reloj literal':'Captura';
 $('seed-tipo-ensayo').textContent=historico?'Histórico · solo lectura':'Ensayo real';
 $('seed-insect-title').textContent=historico?'Estado registrado del insecto':'¿Cómo está el insecto?';
 $('seed-historico-nota').hidden=!historico;$('seed-historico-r-aviso').hidden=!historico;$('seed-historico-nota').textContent=historico?'Registro original · 4.320 lecturas; sin inferir ubicación, fechas ni horarios.':''; $('seed-historico-nota').title=historico?.meta.titulo||'';
 $('seed-historico-report-filters').hidden=false;
 let binario=document.querySelector('[data-answer=viva]');if(historico&&!binario){binario=button('Viva · ubicación no registrada',false,()=>{});binario.dataset.answer='viva';binario.disabled=true;document.querySelector('#capture .states').prepend(binario);}else if(!historico&&binario)binario.remove();
 $('seed-fijar-ve').hidden=!bloqueada;$('seed-panel-carga').hidden=bloqueada||compararCarga;
 $('seed-comparar-carga').hidden=bloqueada||!compararCarga;$('seed-comparar-toggle').hidden=bloqueada;
 $('seed-comparar-toggle').textContent=compararCarga?(historico?'Ver maceta individual':'Volver a cargar'):'Ver los 3 tratamientos';
 $('seed-comparar-toggle').setAttribute('aria-pressed',String(compararCarga));
 document.querySelector('.round-panel').hidden=faltaVE();
 $('seed-ronda-selectores').hidden=bloqueada;
 $('seed-inicio-titulo').textContent='Primero fijá el inicio de '+(etapaPendiente??'este estadio');
 $('seed-ir-a-ve').textContent='Fijar fecha y hora de '+(etapaPendiente??'inicio');
 $('seed-ir-a-ve').hidden=!remoto?.rol.calendario;
 $('seed-fijar-aviso').textContent=remoto?.rol.calendario?'La carga se habilita cuando guardes la fecha y hora de inicio.':'Pedile a quien administra el ensayo que fije la fecha y hora de inicio.';
 const plans=data.plan[s];if(!plans.some(r=>r.h===h))h=plans[0]?.h??null;
 $('stage').replaceChildren(...m.stages.map((id,i)=>button((i+1)+'. '+id,s===id,()=>{if(s!==id){s=id;h=data.plan[s][0]?.h??null;choosePot();render();}})));
 $('product').replaceChildren(...Object.entries(m.products).filter(([id])=>!remoto?.producto||id===remoto.producto).map(([id,name])=>opt(id,name)));$('product').value=p;$('product').disabled=!!remoto?.producto;
 const agenda=historico?m.stages.flatMap(s=>data.plan[s].map(r=>({...r,s}))):DalbuCalendario.resumen(data.dates,data.plan).rounds;
 rondaAgenda=agenda;
 $('round').replaceChildren(...(agenda.length?agenda.map(r=>opt(r.s+"|"+r.h,r.s+" · "+label(r))):[opt('','Sin rondas configuradas')]));
 if(h!==null)$('round').value=s+"|"+h;$('round').disabled=!agenda.length||bloqueada;
 $('round-hint').hidden=bloqueada;
 $('round-hint').textContent=historico?'24 rondas registradas por estadio · eje relativo; el reloj literal se muestra en la maceta.':round()?'Horarios desde la hora de inicio del ensayo.':'Definí los horarios de '+s+' en Calendario.';
 $('no-plan').hidden=bloqueada||!!plans.length;$('progress-box').hidden=bloqueada||!plans.length;
 const sections=Object.keys(m.groups), deaths=m.firstDeaths(data.rows);
 const active=sections.map(id=>historico?m.pots:m.activePots(deaths,{...context(),g:id}));
 const counts=sections.map(id=>historico?0:m.remaining(data.rows,{...context(),g:id},drafts,deaths).length);
 const pending=sections.map(id=>historico?0:m.missing(data.rows,{...context(),g:id},deaths).length);
 const left=counts.reduce((a,b)=>a+b,0), total=active.reduce((sum,pots)=>sum+pots.length,0), notSaved=pending.reduce((a,b)=>a+b,0), done=total-notSaved, retired=45-total;
 const groupIdx=sections.indexOf(g), groupMissing=pending[groupIdx], groupLeft=counts[groupIdx];
 $('round-num').textContent=done+'/'+total+' registradas';$('progress').setAttribute('aria-valuenow',String(done));$('progress').setAttribute('aria-valuemax',String(total||1));$('progress').setAttribute('aria-valuetext',total?done+' de '+total+' registradas':'Sin macetas por seguir');$('progress').firstElementChild.style.width=(total?100*done/total:100)+'%';
 actualizarPaso(bloqueada,done,total);
 if(compararCarga&&!bloqueada)dibujarComparacion($('seed-comparar-carga'));else $('seed-comparar-carga').replaceChildren();

 $('left').textContent=historico?'Lecturas completas · sin retirar macetas de las rondas históricas':sections.map((id,i)=>({alta:'Alta',baja:'Baja',testigo:'Testigo'})[id]+' '+counts[i]).join(' · ')+' sin marcar'+(notSaved>left?' · '+(notSaved-left)+' sin guardar':'')+(retired?' · '+retired+(retired===1?' retirada':' retiradas'):'');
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
 const message=historico&&existing?'Estado original: '+m.states[existing.state]+' · '+DalbuSeedHistorico.captura(existing)+' · '+DalbuSeedHistorico.nota(existing):existing?'Observación guardada en esta ronda: '+m.states[existing.state]+'.':prior?'Lectura anterior: '+label(prior)+' · '+m.states[prior.state]+'.':'';
 last.hidden=!message;last.textContent=message;last.classList.toggle('recorded',!!existing);
 last.classList.toggle('state-weak',m.isWeak(shown?.state));
 const marked=existing?(m.isDead(existing.state)?'muerta':existing.state):answer;
 document.querySelectorAll('[data-answer]').forEach(b=>{b.disabled=!!historico||!round()||n===null||!!existing||!!remoto&&!remoto.rol.cargar;b.setAttribute('aria-pressed',String(marked===b.dataset.answer));});
 $('note').disabled=!!historico||!round()||n===null||!!existing;
 $('note').value=existing?.note??draft?.note??'';
 $('batch-state').textContent=round()&&groupMissing?((groupMissing-groupLeft)+' de '+groupMissing+' seleccionadas · '+(groupLeft?groupLeft+' sin marcar':'revisá y guardá el tratamiento')):'';
 $('save').hidden=!!historico||!!groupLeft||!groupMissing||!round();
 $('save').disabled=bloqueada||$('save').hidden||!!remoto&&!remoto.rol.cargar;
 $('seed-carga-tabla').disabled=bloqueada||!round()||!remoto?.rol.cargar||!groupMissing;
 if(view==='home')dibujarInicio();else if(view==='analisis')analisisR?.update();else if(view==='report')drawReport();else if(view==='ledger')drawTable();
}
$('round').onchange=e=>{const [etapa,hora]=e.target.value.split('|');if(!m.stages.includes(etapa)||(!historico&&!data.dates[etapa])||!data.plan[etapa].some(r=>r.h===Number(hora)))return;const anterior=s;s=etapa;h=Number(hora);if(historico&&anterior===s&&m.pots.includes(n))reset();else choosePot();render();};
$('seed-round-prev').onclick=()=>moverRonda(-1);$('seed-round-next').onclick=()=>moverRonda(1);

$('seed-comparar-toggle').onclick=()=>{compararCarga=!compararCarga;render();};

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
 scriptUrl:'./Espomero.R?v=movil3',
 getInput:()=>{
  const etapa=$('estadio-analisis').value;
  const filas=records().filter(r=>r.p===p&&(r.s===etapa||historico&&etapa==='todos'));
  if(!filas.length)return null;
  return {csv:LemarR.csv(['Principio activo','Estado fenológico','Día','Horas desde inicio','Tratamiento','Maceta','Estado del insecto',...(historico?['Tipo de registro']:[])],
   filas.map(r=>[m.products[r.p],r.s,r.d,r.h,m.groups[r.g],r.n,m.states[r.state],...(historico?['historico']:[])]))};
 },
 runCode:'analizar_espomero("/tmp/lemar/input.csv","/tmp/lemar/out",usar_calendario=FALSE,supervivencia=FALSE,vistas_app=TRUE)',
 outputs:[{file:'mortalidad_corregida_abbott.svg',label:'Gráfico de mortalidad corregida (Abbott)',type:'svg'},
  {file:'mortalidad_corregida_abbott.csv',label:'Mortalidad corregida · Abbott por ronda',type:'csv',open:false},
  {file:'resumen_por_ronda.csv',label:'Resumen de mortalidad observada por ronda',type:'csv',open:false},
  {file:'mortalidad_por_producto_y_estadio.pdf',label:'Gráfico de mortalidad observada en PDF',type:'pdf',open:false},
  {file:'revisar_macetas.csv',label:'Lecturas para revisar',type:'csv',open:false},
  {file:'LEEME_resultados.txt',label:'Cómo leer los resultados',type:'txt',open:false}]
};
let seedR,seedSurvival,rPanel='abbott';
function elegirPanelR(panel,resetScroll=true){
 rPanel=panel;
 $('seed-r-abbott').setAttribute('aria-pressed',String(panel==='abbott'));$('seed-r-supervivencia').setAttribute('aria-pressed',String(panel==='supervivencia'));
 const a=$('seed-r-panel-abbott'),b=$('seed-r-panel-supervivencia');
 if(a)a.hidden=panel!=='abbott';if(b)b.hidden=panel!=='supervivencia';
 $('titulo-abbott').textContent=panel==='abbott'?'Mortalidad corregida por Abbott':'Supervivencia y gráficos científicos';
 if(resetScroll)document.querySelector('body > main').scrollTop=0;
 seedR?.update();seedSurvival?.update();
}
function montarR(){
 const selector=$('estadio-analisis');selector.querySelector('option[value=todos]')?.remove();if(historico)selector.prepend(opt('todos','Todos los estadios'));delete selector.dataset.elegido;selector.value=historico&&!matchMedia('(max-width:730px)').matches?'todos':s;
 seedR?.dispose?.();seedSurvival?.dispose?.();$('esp-analisis-r').replaceChildren();
 const a=E('section'),b=E('section');a.id='seed-r-panel-abbott';b.id='seed-r-panel-supervivencia';b.hidden=true;$('esp-analisis-r').append(a,b);
 const config={...seedRConfig,historical:!!historico,seedLayout:true,retainHidden:true,authorizeExport:exportGuard,exportTitle:nombreEnsayo};
 seedR=window.LemarR?.mount(a,config);
 seedSurvival=window.LemarR?.mountSurvival?.(b,{...config,auto:true,runCode:'analizar_espomero("/tmp/lemar/input.csv","/tmp/lemar/out",usar_calendario=FALSE,supervivencia=TRUE,vistas_app=TRUE)'});
 elegirPanelR('abbott',false);
}
montarR();
const analisisR={update(){seedR?.update();seedSurvival?.update();}};
$('seed-r-abbott').onclick=()=>elegirPanelR('abbott');$('seed-r-supervivencia').onclick=()=>elegirPanelR('supervivencia');
for(const id of m.stages)$('estadio-analisis').append(opt(id,id));
$('estadio-analisis').onchange=()=>{$('estadio-analisis').dataset.elegido='1';analisisR?.update();};
const sorted=list=>list.sort((a,b)=>a.s.localeCompare(b.s)||a.h-b.h||a.p.localeCompare(b.p)||['testigo','baja','alta'].indexOf(a.g)-['testigo','baja','alta'].indexOf(b.g)||a.n-b.n);
const ledgerScope=()=>[ledgerStage==='todos'?'Todos los estadios':ledgerStage||s,ledgerRound==='todos'?'Todas las mediciones':'+'+ledgerRound+' h',ledgerGroup==='todos'?'Todos los tratamientos':m.groups[ledgerGroup]].join(' · ');
const rowsInView=()=>sorted(records().filter(r=>(ledgerStage==='todos'||r.p===p&&r.s===(ledgerStage||s))&&(ledgerRound==='todos'||r.h===Number(ledgerRound))&&(ledgerGroup==='todos'||r.g===ledgerGroup)));
function resetPlanilla(){ledgerStage=null;ledgerRound='todos';ledgerGroup='todos';ledgerPage=0;}
function filtrosPlanilla(){
 if(ledgerStage===null)ledgerStage=s;
 $('seed-historico-ledger-stage').value=ledgerStage;$('seed-ledger-treatment').value=ledgerGroup;
 const plan=ledgerStage==='todos'?[]:data.plan[ledgerStage]||[],select=$('seed-ledger-round');
 if(ledgerRound!=='todos'&&!plan.some(r=>String(r.h)===ledgerRound))ledgerRound='todos';
 select.replaceChildren(opt('todos','Todas las mediciones'),...plan.map(r=>opt(String(r.h),label({...r,s:ledgerStage}))));select.value=ledgerRound;
 // El selector habilita todas las mediciones del estadio sin alterar la ronda de captura.
 select.disabled=ledgerStage==='todos'||!plan.length;
 const pos=plan.findIndex(r=>String(r.h)===ledgerRound);
 $('seed-ledger-prev').disabled=pos<0;$('seed-ledger-next').disabled=!plan.length||pos===plan.length-1;
}
function moverMedicionPlanilla(delta){
 const plan=ledgerStage==='todos'?[]:data.plan[ledgerStage]||[],pos=plan.findIndex(r=>String(r.h)===ledgerRound);
 if(delta<0&&pos===0){ledgerRound='todos';ledgerPage=0;drawTable();return;}
 const next=plan[pos+delta];if(!next)return;ledgerRound=String(next.h);ledgerPage=0;drawTable();
}
function tr(values){const row=E('tr');for(const v of values)row.append(E('td',v));return row;}
$('seed-historico-ledger-stage').append(opt('todos','Todos los estadios'));$('seed-ledger-treatment').append(opt('todos','Todos los tratamientos'),...['testigo','baja','alta'].map(id=>opt(id,m.groups[id])));
for(const id of m.stages){$('seed-historico-ledger-stage').append(opt(id,id));$('seed-historico-report-stage').append(opt(id,id));}
function elegirEstadioHistorico(id){if(!m.stages.includes(id))return;s=id;h=data.plan[s][0]?.h??null;choosePot();render();}
$('seed-historico-ledger-stage').onchange=e=>{if(e.target.value!=='todos'&&!m.stages.includes(e.target.value))return;ledgerStage=e.target.value;ledgerRound='todos';ledgerPage=0;drawTable();};
$('seed-ledger-treatment').onchange=e=>{if(e.target.value!=='todos'&&!Object.hasOwn(m.groups,e.target.value))return;ledgerGroup=e.target.value;ledgerPage=0;drawTable();};
$('seed-ledger-round').onchange=e=>{ledgerRound=e.target.value;ledgerPage=0;drawTable();};
$('seed-ledger-prev').onclick=()=>moverMedicionPlanilla(-1);$('seed-ledger-next').onclick=()=>moverMedicionPlanilla(1);
$('seed-historico-report-stage').onchange=e=>elegirEstadioHistorico(e.target.value);
$('seed-historico-report-round').onchange=e=>{const hora=Number(e.target.value);if(!data.plan[s].some(r=>r.h===hora))return;h=hora;render();};
function moverRondaAvance(delta){
 const rondas=data.plan[s],i=rondas.findIndex(r=>r.h===h),r=rondas[i+delta];
 if(i<0||!r||!historico&&!data.dates[s])return;h=r.h;render();
}
$('seed-report-prev').onclick=()=>moverRondaAvance(-1);$('seed-report-next').onclick=()=>moverRondaAvance(1);
const ledgerHeaders=['Tratamiento','Maceta','Insecto','Estadio','Ronda','Curasemillas','Registró','Captura','Observación'];
function valoresLectura(r){return [m.groups[r.g],r.n,m.states[r.state],r.s,label(r),m.products[r.p],r.user||'—',historico?DalbuSeedHistorico.captura(r):new Date(r.at).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires'}),historico?DalbuSeedHistorico.nota(r):r.note||'—'];}
function drawTable(){
 filtrosPlanilla();
 const list=rowsInView();$('table-count').textContent=list.length+' lecturas · '+ledgerScope();
 $('no-rows').hidden=!!list.length;$('table-wrap').hidden=!list.length;$('csv').disabled=!list.length;$('seed-planilla-png').disabled=!list.length;
 const pageSize=100,pages=Math.max(1,Math.ceil(list.length/pageSize));ledgerPage=Math.max(0,Math.min(ledgerPage,pages-1));
 $('seed-ledger-pager').hidden=pages<=1;$('seed-ledger-page-prev').disabled=ledgerPage===0;$('seed-ledger-page-next').disabled=ledgerPage>=pages-1;
 $('seed-ledger-page-info').textContent=list.length?'Lecturas '+(ledgerPage*pageSize+1)+'–'+Math.min((ledgerPage+1)*pageSize,list.length)+' de '+list.length+' · Página '+(ledgerPage+1)+'/'+pages:'Sin lecturas';
 const acciones=!historico&&!!remoto&&(remoto.rol.editar||remoto.rol.borrar);
 $('dalbu-table-actions').hidden=!acciones;
 $('rows').replaceChildren(...list.slice(ledgerPage*pageSize,(ledgerPage+1)*pageSize).map(r=>{
   const fila=tr(valoresLectura(r));fila.children[2].dataset.ledgerState=m.isDead(r.state)?'dead':m.isWeak(r.state)?'weak':'alive';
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

$('seed-ledger-page-prev').onclick=()=>{ledgerPage--;drawTable();};$('seed-ledger-page-next').onclick=()=>{ledgerPage++;drawTable();};
$('seed-planilla-png').onclick=()=>{
 const full=ledgerStage==='todos'&&ledgerRound==='todos'&&ledgerGroup==='todos',rows=rowsInView().map(valoresLectura),scope=ledgerScope();
 const notice=rows.length>30?'Se exportarán las '+rows.length+' filas '+(full?'de TODO el ensayo':'del filtro seleccionado')+' en páginas PNG dentro de un ZIP. '+(rows.length>=2000?'Puede superar 100 MB y tardar. Elegí un estadio o medición para un archivo más pequeño, o descargá CSV.':rows.length>=500?'Puede pesar decenas de MB. Para un archivo menor, elegí una medición o CSV.':'Se incluyen todas las filas de esta selección.'):'Se exportarán las '+rows.length+' filas de esta selección.';
 return DalbuSeedPNG.choose((tema,progress)=>DalbuSeedPNG.table({title:'DalbuSeed · Planilla de lecturas',subtitle:nombreEnsayo()+' · '+scope,headers:ledgerHeaders,rows,filename:'DalbuSeed-planilla.png'},tema,progress),exportGuard(),notice);
};
$('seed-avance-png').onclick=()=>DalbuSeedPNG.choose((tema,progress)=>{const table=$('report-table').querySelector('table');return DalbuSeedPNG.table({title:$('report-title').textContent+' · Tabla',subtitle:nombreEnsayo(),headers:[...table.tHead.rows[0].cells].map(c=>c.textContent),rows:[...table.tBodies[0].rows].map(r=>[...r.cells].map(c=>c.textContent)),filename:'DalbuSeed-avance-tabla.png'},tema,progress);},exportGuard());

$('csv').onclick=async()=>{
 const actual=historico;if(actual&&(!await actual.autorizar()||historico!==actual))return;
 const list=rowsInView();if(!list.length)return;
 const url=URL.createObjectURL(new Blob([historico?DalbuSeedHistorico.csv(list):m.csv(list)],{type:'text/csv;charset=utf-8'}));
 const link=E('a');link.href=url;link.download=historico?'dalbuseed-historico-rep'+historico.meta.repeticion+'.csv':'dalbuseed-lecturas.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
function svg(tag,attrs,text){
 const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [a,v] of Object.entries(attrs))node.setAttribute(a,String(v));if(text!=null)node.textContent=text;return node;
}
function drawReport(){
 $('seed-historico-report-stage').value=s;$('seed-historico-report-round').replaceChildren(...data.plan[s].map(r=>opt(r.h,label(r))));$('seed-historico-report-round').value=h;
 const indice=data.plan[s].findIndex(r=>r.h===h),r=data.plan[s][indice];
 $('seed-report-prev').disabled=(!historico&&!data.dates[s])||indice<=0;$('seed-report-next').disabled=(!historico&&!data.dates[s])||indice<0||indice===data.plan[s].length-1;
 $('seed-report-round-label').textContent=r?'Día '+r.d+' · +'+r.h+' h':'Sin ronda';
 $('seed-report-round-date').textContent=r?(historico?'Ronda '+(indice+1)+'/'+data.plan[s].length+' · tiempo relativo':(data.dates[s]?m.when(data.dates[s],r.h):'Sin fecha fijada')):'';
 const raw=records().filter(r=>r.p===p&&r.s===s), deaths=m.firstDeaths(raw);
 const list=historico?raw:raw.filter(r=>!m.retired(deaths,r));
 const tema=chartPalettes[chartTheme],colors=tema.colors;
 const mobile=matchMedia('(max-width:730px)').matches,groups=Object.keys(m.groups),time=data.plan[s],rounds=list.filter(r=>r.h===h),x1=mobile?43:57,x2=mobile?323:655,y1=mobile?15:22,y2=mobile?195:234,xmax=time.at(-1)?.h||1;
 const fmt=x=>x==null?'—':x.toLocaleString('es-AR',{maximumFractionDigits:1})+' %';
 $('report-title').textContent='Mortalidad observada · '+m.products[p]+' · '+s;
 $('stats').replaceChildren(...groups.map(g=>{
  const a=m.summarize(rounds.filter(r=>r.g===g)),d=E('div');d.className='metric';
  d.append(E('div',m.groups[g]),E('strong',fmt(a.percent)),E('small',a.dead+' muertas / '+a.n+' observadas'+(a.weak?' · '+a.weak+(a.weak===1?' débil':' débiles'):'')));return d;
 }));
 const x=v=>x1+(x2-x1)*v/xmax,y=v=>y2-(y2-y1)*v/100,plot=$('chart');plot.setAttribute('viewBox',mobile?'0 0 338 228':'0 0 680 285');plot.style.background=tema.bg;plot.replaceChildren();
 for(const val of [0,25,50,75,100]){plot.append(svg('line',{x1,x2,y1:y(val),y2:y(val),stroke:tema.grid}),svg('text',{x:mobile?4:12,y:y(val)+4,fill:tema.ink,'font-size':mobile?11:13},val+'%'));}
 for(const val of [0,...new Set(time.filter((r,i)=>i===time.length-1||(mobile?[24,48,96]:[24,48,72,96,120]).includes(r.h)).map(r=>r.h))])plot.append(svg('text',{x:x(val),y:mobile?217:258,fill:tema.ink,'text-anchor':val===0?'start':val===xmax?'end':'middle','font-size':mobile?11:13},val+' h'));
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
  palette:'Ciruela',theme:{bg:tema.bg,ink:tema.ink,colors:Object.fromEntries(groups.map(k=>[m.groups[k],colors[k]]))},x:'Tiempo desde el inicio',xunit:'h',y:'Mortalidad',yunit:'%',
  series:groups.map(g=>({name:m.groups[g],values:time.map(t=>({
    x:t.h,y:m.summarize(list.filter(r=>r.h===t.h&&r.g===g)).percent??null
  }))}))
 });
 $('legend').replaceChildren(...groups.map(g=>{const k=E('span',m.groups[g]);k.style.setProperty('--ink',colors[g]);return k;}));
 $('chart-note').textContent=historico?'Estado observado en cada ronda (15 macetas por grupo). Muertes repetidas y reversiones se muestran tal como fueron registradas; no se fuerza una curva acumulativa.':list.length?'Se muestran solo rondas observadas. Los huecos sin lecturas no se unen.':'Todavía no hay lecturas en esta selección.';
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
function dibujarHistorico(){
 if(!mesCalendario)saltarMes();
 const grid=$('seed-cal-grid'),inicios=$('seed-inicios'),estado=$('config-stage').value;
 const matrices=[...historico.matrices.values()],days=new Map();
 for(const q of matrices){
  const fecha=DalbuSeedHistorico.fecha(q);if(!fecha)continue;
  if(!days.has(fecha))days.set(fecha,new Map());const day=days.get(fecha);
  if(!day.has(q.estadio))day.set(q.estadio,{s:q.estadio,inicio:true,fin:false,rondas:[],activo:false,transcurrido:false});
 }
 $('seed-cal-leyenda').textContent='I fecha de matriz documentada · no se infieren fechas de cada ronda';
 $('seed-cal-filtros').replaceChildren(...['todos',...m.stages].map(k=>button(k==='todos'?'Todos':k,k===filtroCalendario,()=>{filtroCalendario=k;dibujarHistorico();})));
 $('seed-mes').textContent=formatMes.format(mesCalendario);
 grid.replaceChildren(...['Lu','Ma','Mi','Ju','Vi','Sá','Do'].map(x=>E('span',x)));
 for(let i=0;i<(mesCalendario.getUTCDay()+6)%7;i++)grid.append(E('span'));
 const d=new Date(mesCalendario);
 while(d.getUTCMonth()===mesCalendario.getUTCMonth()){
  const iso=d.toISOString().slice(0,10),marcas=DalbuCalendario.filtrar(days.get(iso),filtroCalendario);
  const b=button(String(d.getUTCDate()),iso===diaElegido,()=>{diaElegido=iso;dibujarHistorico();});b.dataset.dia=iso;
  b.setAttribute('aria-label',formatDia.format(d)+(marcas?.size?' · fecha de matriz documentada':''));
  if(marcas?.size)b.classList.add('seed-cal-marca','con-datos');b.append(DalbuCalendario.chips(marcas));grid.append(b);d.setUTCDate(d.getUTCDate()+1);
 }
 $('seed-dia-detalle').textContent=diaElegido?'Matrices fechadas el '+formatDia.format(new Date(diaElegido+'T00:00:00Z')):'Elegí una fecha documentada';
 const filas=matrices.filter(q=>DalbuSeedHistorico.fecha(q)===diaElegido&&(filtroCalendario==='todos'||q.estadio===filtroCalendario));
 $('seed-rondas-dia').replaceChildren(...(filas.length?filas.map(q=>{const li=E('li');li.dataset.estadio=q.estadio;li.append(button(q.estadio+' · '+q.tratamiento+' · 24 rondas',false,()=>{s=q.estadio;g=['testigo','baja','alta'][q.tratamiento_id-1];h=data.plan[s][0].h;choosePot();show('capture');render();}));return li;}):[E('li','Sin matrices fechadas en este día.')]));
 $('seed-fin-repeticion').textContent='Ensayo histórico completo · 96 rondas en 4 estadios · 4.320 observaciones. Fin calendario no inferido.';
 inicios.replaceChildren(...m.stages.map(k=>{
  const ms=matrices.filter(q=>q.estadio===k),fechas=[...new Set(ms.map(q=>DalbuSeedHistorico.fecha(q)).filter(Boolean))];
  const b=button(k,k===estado,()=>{$('config-stage').value=k;configRead(true);});b.dataset.estado=k;
  b.append(E('small','Fecha matriz: '+(fechas.join(' · ')||'Sin fecha')),E('small',ms.some(q=>!DalbuSeedHistorico.fecha(q))?'Una matriz sin fecha documentada':'3 matrices fechadas'),E('small','24/24 rondas con datos'));
  const bar=E('span');bar.className='cal-progreso';bar.dataset.estadio=k;bar.setAttribute('role','progressbar');bar.setAttribute('aria-valuenow','100');bar.setAttribute('aria-label','Rondas registradas '+k);const fill=E('i');fill.style.width='100%';bar.append(fill);b.append(bar);return b;
 }));
 $('seed-etiqueta-fecha').textContent=historico.meta.titulo+' · Fecha de matriz priorizada; consultar reloj original en Toma de datos.';
 $('seed-seguir-carga').disabled=false;$('seed-seguir-carga').textContent='Ver toma de datos';
}
function dibujarCalendario(){
 if(historico){dibujarHistorico();return;}
 $('seed-cal-leyenda').textContent='I inicio · F fin previsto · ● con datos · barra de tiempo';
 $('seed-seguir-carga').textContent='Ir a carga';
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
$('seed-cal-png').onclick=()=>DalbuSeedPNG.choose((tema,progress)=>{
 const days=[...$('seed-cal-grid').children].slice(7).map(b=>({day:b.dataset.dia?Number(b.dataset.dia.slice(-2)):'',markers:[...b.querySelectorAll('.cal-etapa')].map(c=>c.textContent),selected:b.getAttribute('aria-pressed')==='true',hasData:b.classList.contains('con-datos')}));
 while(days.length%7)days.push({day:'',markers:[]});
 return DalbuSeedPNG.calendar({title:'DalbuSeed · Calendario',subtitle:nombreEnsayo()+' · '+(filtroCalendario==='todos'?'Todos los estadios':filtroCalendario),month:$('seed-mes').textContent,days,stages:[...$('seed-inicios').children].map(b=>[...b.childNodes].filter(n=>n.nodeType===3||n.tagName==='SMALL').map(n=>n.textContent.trim()).filter(Boolean).concat(b.querySelector('[role=progressbar]')?[b.querySelector('[role=progressbar]').getAttribute('aria-valuenow')+' % del tiempo previsto']:[]).join(' · ')),detailTitle:$('seed-dia-detalle').textContent,details:[...$('seed-rondas-dia').children].map(n=>n.textContent.trim()),note:$('seed-cal-leyenda').textContent+' · '+$('seed-fin-repeticion').textContent,filename:'DalbuSeed-calendario.png'},tema,progress);
},exportGuard());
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
 if(!historico&&(!data.dates.VE||!data.dates[etapa]))return;
 if(s!==etapa){s=etapa;h=data.plan[s][0]?.h??null;choosePot();}
 show('capture');render();
};
function configRead(mover=false){
 if(historico){
  const id=$('config-stage').value,known=[...historico.matrices.values()].find(q=>q.estadio===id&&DalbuSeedHistorico.fecha(q));
  diaElegido=known?DalbuSeedHistorico.fecha(known):'';if(mover)saltarMes(diaElegido);
  $('config-status').textContent='Solo lectura: no se modifica el calendario original.';$('seed-hora').value='';$('seed-minutos').value='';$('start-date').value='';$('config-stage').disabled=false;$('save-date').disabled=$('save-plan').disabled=$('copy-plan').disabled=$('seed-reloj-abrir').disabled=true;
  dibujarHistorico();return;
 }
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
 exportGuard,
 esHistorico:()=>!!historico||document.body.dataset.seedHistoricoPendiente==='si',
 conectarHistorico(raw,rep,autorizar){
  if(remoto||historico||!this.puedeCambiar())throw Error('El registro no se puede cambiar ahora.');
  const proyectado=DalbuSeedHistorico.proyectar(raw,rep),local={data,p,s,h,g,n};
  compararCarga=true;resetPlanilla();historico={...proyectado,autorizar};data=proyectado.data;p='thiodicarb';s='VE';g='testigo';h=data.plan.VE[0].h;n=1;
  remoto={rol:{cargar:false,editar:false,borrar:false,calendario:false},producto:p,guardar:()=>{throw Error('Solo lectura');},revision:0};
  document.body.dataset.seedHistorico='si';montarR();$('user').value='';show('home');render();
  function limpiar(revocado){
   historico=null;remoto=null;compararCarga=false;resetPlanilla();$('seed-comparar-carga').replaceChildren();delete document.body.dataset.seedHistorico;drafts.clear();
   document.querySelectorAll('dialog[open]:not(#tagoseed-equipo)').forEach(d=>d.close());
   $('rows').replaceChildren();$('seed-inicios').replaceChildren();$('seed-rondas-dia').replaceChildren();$('seed-cal-grid').replaceChildren();$('seed-etiqueta-fecha').textContent='';$('seed-fin-repeticion').textContent='';$('seed-dia-detalle').textContent='';$('stats').replaceChildren();$('chart').replaceChildren();$('report-table').replaceChildren();$('legend').replaceChildren();$('report .plot-edit')?.remove();
   ({data,p,s,h,g,n}=local);if(revocado)data=m.init();
   montarR();$('user').value='';$('note').value='';choosePot();show('home');render();
   if(revocado)document.body.replaceChildren(E('p','Sesión cerrada o permiso histórico revocado.'));
  }
  return {actualizar(){},desconectar:()=>limpiar(false),revocar:()=>limpiar(true)};
 },
 puedeCambiar:()=>!guardando&&![...drafts.values()].some(x=>x.state||x.note),
 conectar(inicial,rol,guardar,producto=null){
  if(remoto||historico||!this.puedeCambiar())throw Error('El registro no se puede cambiar ahora.');
  if(producto!==null&&!Object.hasOwn(m.products,producto))throw Error('Curasemillas no válido.');
  const local={data,p,s,h,g,n};
  compararCarga=false;resetPlanilla();remoto={rol,guardar,revision:-1,producto};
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
  show('home');
  return {actualizar,desconectar(){
   remoto=null;compararCarga=false;resetPlanilla();$('seed-comparar-carga').replaceChildren();$('rows').replaceChildren();drafts.clear();({data,p,s,h,g,n}=local);
   $('user').value=data.user||'';$('note').value='';
   document.querySelectorAll('dialog[open]:not(#tagoseed-equipo)').forEach(d=>d.close());
   choosePot();show('home');render();
  },revocar(){
   remoto=null;drafts.clear();data=m.init();seedR?.dispose?.();seedSurvival?.dispose?.();
   $('user').value='';$('note').value='';
   document.querySelectorAll('dialog[open]:not(#tagoseed-equipo)').forEach(d=>d.close());
   document.body.replaceChildren(Object.assign(document.createElement('p'),{textContent:'Sesión cerrada. Volvé a ingresar en DalbuTrack.'}));
  }};
 }
};
if(!round())h=data.plan[s][0]?.h??null;
if(round())choosePot();
show('home');render();
})();
