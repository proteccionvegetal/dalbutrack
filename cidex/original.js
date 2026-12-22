// Controles originales, fd589d9. Sin la conexión ni el almacenamiento anteriores.
const potCounts=window.MambrinPotCounts;
const roundReview=window.MambrinRoundReview;
let originalCaptureAt=null;
const $=id=>document.getElementById(id), bytxt={alive:'Vivo',dead:'Muerto',missing:'No encontrado',on:'En planta',off:'Fuera',unknown:'No anotada'};
const blank=()=>Array.from({length:5},()=>({s:'',p:''}));
let tableReturn='start', profileReturn='start';
const desktopAnalysis=matchMedia('(min-width:960px) and (hover:hover) and (pointer:fine)');
let roster=[], observer='', pendingEdit=null, pendingArchive=null, canArchive=false, db={t:[],r:[]}, corrupt=false, treatment='',pot=0,bugs=blank(),potDraft=potCounts.empty(),captureMode='count',editing='',view='start',step=0,current=0,session=null;
const tell=s=>{$('msg').textContent=s};
const el=(tag,txt)=>{const x=document.createElement(tag);if(txt!=null)x.textContent=txt;return x};
const btn=(txt,fn,pressed)=>{const b=el('button',txt);b.type='button';if(pressed!=null)b.setAttribute('aria-pressed',String(pressed));b.addEventListener('click',fn);return b};
const uid=()=>crypto.randomUUID();
const name=id=>db.t.find(t=>t.id===id)?.name||'Sin nombre';
const displayName=id=>db.t.find(t=>t.id===id)?.label||name(id);
const activeTreatments=()=>orderedTreatments().filter(t=>!t.archived);
const isControlTreatment=t=>/^testigo\b/i.test(t.name.trim());
function orderedTreatments(){
 const control=db.t.find(isControlTreatment);
 return control?[control,...db.t.filter(t=>t!==control)]:db.t;
}
function treatmentLabel(id){
 const n=orderedTreatments().findIndex(t=>t.id===id);
 return n<0?displayName(id):(n+1)+'. '+displayName(id);
}

const keyOf=(t,p,m)=>[t,p,m].join('|');
const slot=x=>x.day==null?'M'+x.m:'D'+x.day+'@'+x.hour;
const krecord=x=>keyOf(x.t,x.p,slot(x));
const teamClient=uid();
let teamStart='',teamHasStatus=false,teamConnections=null,teamDialogEpoch=-1,teamExpectedStart='',teamLegacy=false;
const validISO=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>='1900-01-01'&&s<='9997-01-01'&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
function shiftObservationDate(start,day){
 if(!validISO(start)||!Number.isInteger(Number(day))||Number(day)<1||Number(day)>999)return '';
 const date=new Date(start+'T00:00:00Z');
 date.setUTCDate(date.getUTCDate()+Number(day)-1);
 return date.toISOString().slice(0,10);
}
function observationDate(day){return shiftObservationDate(teamStart,day)}
const localObsDate=iso=>iso?iso.slice(8,10)+'/'+iso.slice(5,7)+'/'+iso.slice(0,4):'';
const calendarDayLabel=day=>'Día '+day+(observationDate(day)?' · '+localObsDate(observationDate(day)):'');
function paintCaptureCalendar(){
 const day=Number($('day').value),iso=observationDate(day);
 $('capture-calendar').textContent=iso?'Fecha de observación: '+localObsDate(iso):'Fecha de observación todavía no configurada para esta repetición.';
}
const momentText=x=>x.day==null?time(x.m)+' (transcurrido)':calendarDayLabel(x.day)+' · '+x.hour;
const done=x=>!!x.s&&(x.s==='missing'||!!x.p);
let potReservation=null,potPending=false,potBusy=new Set(),potSyncing=false,potTransport='unknown';
async function advanceAfterSave(row,own,localOnly=false,photoStatus=''){
 const sameRound=()=>own===epoch&&view==='entry'&&step===2&&treatment===row.t&&session&&slot(session)===slot(row);
 let unavailable=false;
 // Seguir en orden; si hay un hueco anterior, volver a él antes de dar la ronda por cerrada.
 for(let i=1;i<5;i++){
  if(!sameRound())return;
  const next=(row.p+i-1)%5+1;
  if(localForPot({...row,p:next})||knownReadings().some(r=>krecord(r)===keyOf(row.t,next,slot(row))))continue;
  const result=await pickPot(next,true);
  if(result==='opened'){
   tell((localOnly?'Pendiente en este dispositivo. Sin confirmar.':'Lectura guardada.')+photoStatus+' Ahora: maceta '+next+'.');
   $('insects').querySelector('[data-count-field="alive"]')?.focus({preventScroll:true});
   return;
  }
  if(result==='error'||result==='cancelled')return;
  if(result==='busy')unavailable=true;
 }
 if(sameRound()&&localOnly)tell('Pendiente en este dispositivo. Sin confirmar. Revisá el avance de la ronda.');
 else if(sameRound())tell((unavailable?'Lectura guardada. Las macetas pendientes están en carga.':'Lectura guardada. Revisá el avance y los pendientes de la ronda.')+photoStatus);
}
const draft=()=>editing||fotoCidex.data||fotoCidex.loading||potDraft.alive!==null||$('nota').value.trim()||$('obs-extra').value;
const captureHasReading=()=>view==='entry'&&!!(editing||(session&&treatment&&pot)||draft());
function clearDraft(){clearObs();originalCaptureAt=null;dropReservation();editing='';bugs=blank();potDraft=potCounts.empty();captureMode='count';current=0;$('nota').value='';$('nota').maxLength=potCounts.noteLimit;paintBugs()}
function validRound(r){return Number.isInteger(r.day)&&r.day>=1&&r.day<=999&&/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(r.hour)}
function paintRoundProgress(){
 const label=$('round-pending-label'),summary=$('round-pending-summary'),list=$('round-pending-list');
 const at=roundCandidate();
 const setText=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
 if(!at||!db.t.length){
  setText(summary,'Elegí el día y la hora para ver qué falta');
  setText(label,'El avance se calcula con las lecturas guardadas de esa ronda.');
  list.replaceChildren();return;
 }
 const report=roundSnapshot(at);
 const unfinished=report.total-report.saved;
 const pending=report.groups.filter(x=>x.pending.length||x.missing.length||x.conflicts.length);
 setText(summary,unfinished?(unfinished===1?'Falta ':'Faltan ')+unfinished+' de '+report.total+' macetas · '+pending.length+(pending.length===1?' tratamiento pendiente':' tratamientos pendientes'):report.conflicts?'Ronda guardada · '+report.conflicts+(report.conflicts===1?' conflicto para revisar':' conflictos para revisar'):'Ronda completa · '+report.saved+' de '+report.total+' macetas');
 setText(label,momentText(at)+' · '+report.saved+' guardadas · '+report.pending+' por sincronizar · '+report.missing+' sin cargar'+(report.conflicts?' · '+report.conflicts+(report.conflicts===1?' conflicto para revisar':' conflictos para revisar'):''));
 list.replaceChildren(...pending.map(x=>{
  const li=el('li');li.append(el('strong',treatmentLabel(x.id)),el('small',roundGroupText(x)));return li;
 }));
 if($('round-review').open)paintRoundReview();
}
function roundCandidate(){
 const at={day:Number($('day').value),hour:$('hour').value};
 return step===0?(validRound(at)?at:null):session;
}
function roundSnapshot(at){
 const queued=at.day==null?[]:window.mambrinPendingForRound?.(at.day,at.hour)||[];
 return roundReview.review(activeTreatments(),knownReadings(),queued,r=>slot(r)===slot(at));
}
function roundGroupText(x){
 return [x.missing.length?'Sin cargar: maceta'+(x.missing.length>1?'s ':' ')+x.missing.join(', '):'',
  x.pending.length?'Por sincronizar: '+x.pending.join(', '):'',
  x.conflicts.length?'Revisar conflicto: '+x.conflicts.join(', '):''].filter(Boolean).join(' · ');
}
let calendarRoundKey='';
function calendarRounds(){
 const known=new Map(db.r.filter(validRound).map(r=>[slot(r),{day:r.day,hour:r.hour}]));
 const at=roundCandidate();if(at&&!known.has(slot(at)))known.set(slot(at),at);
 return [...known.values()].sort((a,b)=>a.day-b.day||a.hour.localeCompare(b.hour));
}
function calendarStatus(report){
 if(report.total>0&&report.saved===report.total&&!report.pending&&!report.conflicts)return ['complete','Completa'];
 return report.saved||report.pending||report.conflicts?['partial','A medias']:['empty','Sin empezar'];
}
function openCalendarPots(at,id){
 if(view!=='entry'||busy||potPending||editing||!db.t.some(t=>t.id===id))return;
 if((!session||slot(session)!==slot(at)||treatment!==id)&&draft()){
  if(!window.confirm('¿Descartar la captura actual para ir a las macetas pendientes?'))return;
  clearDraft();
 }
 $('day').value=String(at.day);$('hour').value=at.hour;days();
 // Usar la validación existente sin reservar ninguna maceta.
 chooseTime();
 if(step!==1||!session||slot(session)!==slot(at))return;
 select(id,0,2);
 if(step!==2||treatment!==id)return;
 $('round-calendar').close();
 $('pots').querySelector('button:not(:disabled)')?.focus({preventScroll:true});
}
function paintCalendar(focus=false){
 const dialog=$('round-calendar');if(!dialog.open)return;
 const rounds=calendarRounds(), help=$('round-calendar-help');
 help.textContent='Rondas con lecturas y el horario elegido. No hay un cronograma compartido de horas; para ver una ronda nueva, elegí el día y la hora.';
 if(!rounds.length)help.textContent+=' Elegí un día y una hora y volvé a abrir el calendario.';
 const at=rounds.find(r=>slot(r)===calendarRoundKey), selected=at?roundSnapshot(at):null;
 $('round-calendar-list').replaceChildren(...rounds.map(r=>{
  const report=slot(r)===calendarRoundKey&&selected?selected:roundSnapshot(r), status=calendarStatus(report);
  const b=btn(momentText(r),()=>{calendarRoundKey=slot(r);paintCalendar(true)},slot(r)===calendarRoundKey);
  b.dataset.roundStatus=status[0];b.append(el('small',status[1]+' · '+report.saved+'/'+report.total+' guardadas'));return b;
 }));
 $('round-calendar-detail').hidden=!at;
 if(!at)return;
 $('round-calendar-detail-title').textContent=momentText(at);
 $('round-calendar-counts').textContent=selected.saved+' guardadas · '+selected.pending+' por sincronizar · '+selected.missing+' sin cargar'+(selected.conflicts?' · '+selected.conflicts+' para revisar':'');
 $('round-calendar-pots').replaceChildren(...selected.groups.filter(g=>g.missing.length||g.pending.length||g.conflicts.length).map(g=>{
  const b=btn(treatmentLabel(g.id),()=>openCalendarPots(at,g.id));
  b.disabled=!g.missing.length;
  b.append(el('small',roundGroupText(g)));return b;
 }));
 if(focus)$('round-calendar-detail-title').focus({preventScroll:true});
}
$('round-calendar-open').addEventListener('click',()=>{
 const at=roundCandidate();calendarRoundKey=at?slot(at):'';
 $('round-calendar').showModal();paintCalendar();
});
$('round-calendar-close').addEventListener('click',()=>$('round-calendar').close());
function paintRoundReview(){
 const at=roundCandidate();
 $('round-review-when').textContent=at?momentText(at):'Sin una ronda seleccionada.';
 const report=at?roundSnapshot(at):null;
 const unresolved=!!report&&(report.total!==report.saved||report.conflicts>0);
 const counts=report?report.saved+' de '+report.total+' guardadas · '+report.pending+' por sincronizar · '+report.missing+' sin cargar'+(report.conflicts?' · '+report.conflicts+(report.conflicts===1?' conflicto para revisar':' conflictos para revisar'):''):'Elegí el día y la hora para revisar el avance.';
 $('round-review-counts').textContent=counts;
 $('round-review-missing').replaceChildren(...(report?.groups||[]).filter(x=>roundGroupText(x)).map(x=>el('li',treatmentLabel(x.id)+' · '+roundGroupText(x))));
 $('round-review-finish').textContent=unresolved?'Salir y dejar pendientes':'Salir de la toma';
 $('round-review-status').textContent=(campoSession?'Guardadas según la copia del '+new Date(campoSession.at).toLocaleString('es-AR')+'. Los borradores quedan en este dispositivo.':'Guardadas según la última tabla recibida; los borradores son de este dispositivo y perfil.')+' Salir no bloquea la ronda ni borra lecturas.';
}
function stage(n){step=n;$('round-pending').open=false;paintRoundProgress();
 for(let k=0;k<4;k++){$('p'+k).hidden=n!==k;const b=$('s'+k);b.setAttribute('aria-pressed',String(n===k));if(n===k)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');b.disabled=(k===1&&!session)||(k===2&&(!session||!treatment))||(k===3&&(!session||!treatment||!pot))}
 $('savebar').hidden=n!==3;syncCaptureLock();if(n===3)paintHistory();$('capture-context-text').textContent=[treatment?treatmentLabel(treatment):'',pot?'Maceta '+pot:''].filter(Boolean).join(' · ')||(session?'Ronda seleccionada':'Nueva ronda');
}
function chooseTime(){if(potPending||busy)return;const d=$('day').value,h=$('hour').value;
 if(!/^[0-9]{1,3}$/.test(d)||Number(d)<1||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(h)){tell('Elegí un día y una hora válidos.');return}
 const next={day:Number(d),hour:h};if(editing)return;if(!session||slot(next)!==slot(session)){if(draft()&&!window.confirm('¿Descartar la lectura sin guardar para cambiar de horario?'))return;clearDraft();potBusy.clear();session=next;treatment='';pot=0;}
 tell('');paintChoices();stage(1);
}
function days(){
 const v=$('day').value;
 $('days').replaceChildren(...[1,2,3,4,5].map(n=>{
  const b=btn('Día '+n,()=>{$('day').value=n;days();$('hour').focus({preventScroll:true});},String(v)===String(n));
  b.setAttribute('aria-label',calendarDayLabel(n));if(observationDate(n)){b.title=localObsDate(observationDate(n));const date=el('small',b.title);date.className='day-date';b.append(date);}return b;
 }));
 paintCaptureCalendar();paintRoundProgress();
}
function advance(from){const i=bugs.findIndex((b,n)=>n>from&&!done(b)), any=bugs.findIndex(b=>!done(b));current=i>=0?i:(any>=0?any:from);paintBugs();if(any<0)$('save').focus({preventScroll:true});else $('progress').children[current]?.focus({preventScroll:true})}

const time=m=>m===0?'0 h':(m>=60?Math.floor(m/60)+' h':'')+(m%60?(m>=60?' ':'')+m%60+' min':'');
function count(v){return {alive:v.filter(x=>x.s==='alive').length,dead:v.filter(x=>x.s==='dead').length,missing:v.filter(x=>x.s==='missing').length,on:v.filter(x=>x.p==='on').length,off:v.filter(x=>x.p==='off').length,unknown:v.filter(x=>x.p==='unknown'&&!(x.aggregate===true&&x.s==='dead')).length}}
function updateCounts(){
 obsWarning();
 const c=captureMode==='count'?potCounts.totals(potDraft):count(bugs);
 const lines=c?[c.alive+' vivos',c.dead+' muertos',c.missing+' no encontrados']:['Completá el conteo'];
 $('counts').replaceChildren(...lines.map(x=>el('span',x)));
}
function select(t,p,n){if(potPending||busy)return;if((t!==treatment||p!==pot)&&draft()){if(!window.confirm('¿Descartar la lectura sin guardar para cambiar la selección?'))return;clearDraft()}
 if(t!==treatment||p!==pot){dropReservation();potBusy.clear();}
 treatment=t;pot=p;paintChoices();paintBugs();tell('');stage(n);
}
function paintChoices(){
 paintRoundProgress();
 $('treatments').replaceChildren(...activeTreatments().map(t=>btn(treatmentLabel(t.id),()=>select(t.id,t.id===treatment?pot:0,2),treatment===t.id)));
 paintPots();
 const f=$('filter').value;const o=(value,text)=>{const a=el('option',text);a.value=value;return a};$('filter').replaceChildren(o('','Todos'),...orderedTreatments().map(t=>o(t.id,treatmentLabel(t.id))));$('filter').value=f;
}
function paintPots(){
 $('pot-claim-explain').hidden=!potBusy.size;
 $('pots').replaceChildren(...[1,2,3,4,5].map(n=>{
  const saved=session&&knownReadings().some(r=>krecord(r)===keyOf(treatment,n,slot(session)));
  const local=session&&localForPot({t:treatment,p:n,...session});
  const reserved=!saved&&!local&&potBusy.has(n);
  const b=btn(n+(saved?' ✓':local?' ·':''),
   ()=>void pickPot(n),pot===n);
  b.disabled=!!(saved||local||reserved||potPending);
  if(local){const status=el('small',local.state==='draft'?'Borrador':'Pendiente');status.className='pot-claim-caption';b.append(status);}
  if(saved){b.classList.add('is-recorded');b.title='Lectura guardada. Solo se puede modificar desde Tabla.';}
  if(reserved){b.classList.add('is-claimed');b.title='Otra persona está cargando esta maceta en esta ronda.';const status=el('small','En carga');status.className='pot-claim-caption';b.append(status);}
  b.setAttribute('aria-label','Maceta '+n+(saved?', lectura guardada y bloqueada en captura':local?', borrador local pendiente de revisión o sincronización':reserved?', en carga por otra persona':''));return b;
 }));
}
$('pot-release').addEventListener('click',()=>{
 if(view!=='entry'||busy||potPending||!pot)return;
 if(draft()&&!window.confirm('¿Descartar lo ingresado y liberar la maceta?'))return;
 clearDraft();pot=0;paintPots();stage(2);tell('Maceta liberada.');
});
function paintPotCounts(focus,notice=''){
 const cap=potCounts.limits(potDraft),rows=[];
 for(const [field,label,style] of [['alive','Vivos','alive'],['on','En planta','on'],['missing','No encontrados','missing']]){
  const row=el('div');row.className='pot-count-row';row.setAttribute('role','group');row.setAttribute('aria-label',label);
  const title=el('strong',label);title.setAttribute('aria-hidden','true');row.append(title);
  const choices=el('div');choices.className='choices pot-count-choices';
  for(let n=0;n<=potCounts.SIZE;n++){
   const b=btn(String(n),()=>{
    const before=potDraft;
    potDraft=potCounts.select(before,field,n);
    if(potDraft===before)return;
    const reset=[before.on!==null&&potDraft.on===null?'En planta':'',before.missing!==null&&potDraft.missing===null?'No encontrados':''].filter(Boolean);
    paintPotCounts([field,n],reset.length?'Volvé a marcar '+reset.join(' y ')+'.':'');
   },potDraft[field]===n);
   b.disabled=n>cap[field];
   b.dataset.countField=field;b.dataset.countValue=String(n);b.dataset.v=style;
   b.setAttribute('aria-label',label+': '+n);choices.append(b);
  }
  row.append(choices);rows.push(row);
 }
 const c=potCounts.totals(potDraft);
 const info=el('p',notice||(c?c.off+' fuera de la planta · '+c.dead+' muertos por descarte':
  potDraft.alive===null?'Elegí cuántos están vivos.':'Marcá cuántos vivos están en la planta.'));
 info.className='muted pot-count-note';info.setAttribute('role','status');rows.push(info);
 $('insects').replaceChildren(...rows);
 if(focus)$('insects').querySelector('[data-count-field="'+focus[0]+'"][data-count-value="'+focus[1]+'"]')?.focus({preventScroll:true});
 updateCounts();
}
function paintBugs(){
 const isCount=captureMode==='count';
 $('progress').hidden=isCount;
 $('insects').classList.toggle('pot-count-picker',isCount);
 $('capture-insects-title').textContent=isCount?'4. Conteo de la maceta':'4. Insectos';
 if(isCount){$('progress').replaceChildren();paintPotCounts();return}
}
const visibleRows=()=>db.r.filter(r=>(!$('filter').value||r.t===$('filter').value)&&(!$('round-filter').value||slot(r)===$('round-filter').value)).sort((a,b)=>(a.day??0)-(b.day??0)||(a.hour??'').localeCompare(b.hour??'')||(a.m??0)-(b.m??0)||treatmentLabel(a.t).localeCompare(treatmentLabel(b.t),'es',{numeric:true})||a.p-b.p);
const one=x=>bytxt[x.s]+(x.p?' · '+bytxt[x.p]:'');
function rounds(){const s=$('round-filter'),selected=s.value;const option=(v,t)=>{const o=el('option',t);o.value=v;return o};const m=new Map(db.r.map(r=>[slot(r),r]));const sorted=[...m].sort(([,a],[,b])=>(a.day??0)-(b.day??0)||(a.hour??'').localeCompare(b.hour??'')||(a.m??0)-(b.m??0));s.replaceChildren(option('','Todas las rondas'),...sorted.map(([k,r])=>option(k,momentText(r))));s.value=m.has(selected)?selected:''}
function pill(txt,k){const e=el('span',txt);e.className='statpill '+k;return e}
function earlierRows(rows,t,p,at){
 if(!t||!p||!at)return [];
 const clock=x=>String(x.hour||'');
 const order=(a,b)=>at.day!=null?(a.day-b.day||clock(a).localeCompare(clock(b))):(a.m-b.m);
 return rows.filter(r=>r.t===t&&r.p===p&&(at.day!=null?r.day!=null&&!!r.hour:r.day==null&&Number.isFinite(r.m))&&order(r,at)<0).sort((a,b)=>order(b,a));
}
let histKey='';
const isRealCapture=true;
const obs=window.MambrinObservation;

function obsInfo(r){const a=roundReview.decodeReason(r);return {...a,...obs.decode(a.note)};}
function extrasText(n){return n+(n===1?' insecto extra':' insectos extra')+' (fuera del conteo del ensayo)';}
function historyRow(r){
 const c=count(r.b),a=el('article');a.className='pr-row';const title=el('p',momentText(r)+' · '+authorLabel(r));title.className='pr-title';
 const numbers=el('div');numbers.className='ledger-badges';numbers.append(...totalsPills(c));
 const loc=el('p',c.on+' en planta · '+c.off+' fuera'+(c.unknown?' · '+c.unknown+' sin ubicación':''));loc.className='pr-loc';a.append(title,capturedWhen(r),numbers,loc);
 const info=obsInfo(r);if(info.extra)a.append(el('p',extrasText(info.extra)));
 if(info.note){const note=el('p','Nota: '+info.note);note.className='pr-note';a.append(note)}
 return a;
}
function paintHistory(){
 const host=$('previous'),latest=$('prev-latest'),more=$('prev-more'),tail=$('prev-rows');host.hidden=!treatment||!pot||!session;if(host.hidden)return;
 if(campoSession){
  latest.replaceChildren(el('p','Las lecturas anteriores se consultan al volver a entrar con internet.'));tail.replaceChildren();more.hidden=true;return;
 }
 obsWarning();
 const prev=earlierRows(db.r,treatment,pot,session),k=keyOf(treatment,pot,slot(session));
 if(histKey!==k){more.open=false;histKey=k;}
 if(!prev.length){const none=el('p','Todavía no hay lecturas anteriores para esta maceta.');none.className='muted';latest.replaceChildren(none);tail.replaceChildren();more.hidden=true;return;}
 latest.replaceChildren(historyRow(prev[0]));
 more.hidden=prev.length<2;$('prev-toggle').textContent='Ver historial · '+prev.length+' lecturas';tail.replaceChildren(...prev.slice(1).map(historyRow));
}
function fsLabel(b,on){const label=on?'Salir de pantalla completa':'Pantalla completa';b.title=label;b.setAttribute('aria-label',label);b.setAttribute('aria-pressed',String(on));}

function totalsPills(c){return [pill(c.alive+' vivos','alive'),pill(c.dead+' muertos','dead'),pill(c.missing+' no encontrados','missing')]}
function readingActions(r,withView=true){
 const bar=el('div');bar.className='row-actions';
 const edit=btn('Modificar',()=>{if(draft()&&!window.confirm('¿Descartar la captura sin guardar para editar esta lectura?'))return;clearDraft();const d=$('reading-detail');if(d.open)d.close();closeSheet();openRecord(r)});
 const del=btn('Archivar',()=>{const d=$('reading-detail');if(d.open)d.close();void archiveReading(r)});del.className='archive';
 if(withView)bar.append(btn('Ver ficha',()=>showReading(r)));
 if(rights.editar)bar.append(edit);if(canArchive)bar.append(del);return bar;
}
function showReading(r){
 const c=count(r.b),b=$('reading-body'),d=$('reading-detail');$('reading-title').textContent=treatmentLabel(r.t)+' · Maceta '+r.p;
 const when=el('p','Ronda prevista: '+momentText(r));when.className='muted';const totals=el('div');totals.className='ledger-badges';totals.append(...totalsPills(c));
 const list=potCounts.isAggregate(r.b)?el('p','Conteo por maceta, sin identificación individual.'):el('ul');
 if(!potCounts.isAggregate(r.b))r.b.forEach((x,j)=>list.append(el('li','Insecto '+(j+1)+': '+one(x))));
 const loc=el('p','En planta: '+c.on+' · Fuera: '+c.off+' · Ubicación no anotada: '+c.unknown);
 const audit=obsInfo(r);
 const stamp=el('p','Registró: '+authorLabel(r)+(r.edited_by?' · Última edición: '+r.edited_by:''));stamp.className='muted';b.replaceChildren(when,capturedWhen(r),totals,loc,list,stamp);
 if(roundReview.decodeReason(r).capturedAt!=null)b.append(el('p','Hora de Argentina, tomada del reloj del dispositivo al guardar.'));if(audit.reason)b.append(el('p','Motivo de la última corrección: '+audit.reason));
 if(audit.note){const note=el('p',audit.note);note.className='note-text';b.append(el('h3','Nota'),note)}
 if(audit.extra)b.append(el('p',extrasText(audit.extra)));
 fotoCidex.detail(b,r);b.append(readingActions(r,false));d.showModal();
}

function summarizeMamStats(rows){
 const valid=rows.flatMap(r=>{
  const k=String(r.hour??'').match(/^(\d{1,2}):(\d{2})$/);
  const minute=r.day==null
    ? (r.m==null||r.m===''?NaN:Number(r.m))
    : (k&&Number.isInteger(Number(r.day))&&Number(r.day)>0&&+k[1]<24&&+k[2]<60
      ? (Number(r.day)-1)*1440+60*+k[1]+ +k[2] : NaN);
  return Number.isFinite(minute)&&minute>=0?[{r,minute,scale:r.day==null?'elapsed':'clock',c:count(r.b)}]:[];
 });
 const scale=valid.some(x=>x.scale==='clock')?'clock':'elapsed';
 const chosen=valid.filter(x=>x.scale===scale);
 const rounds=[...new Map(chosen.map(x=>[x.minute,momentText(x.r)])).entries()].sort((a,b)=>a[0]-b[0]);
 const origin=rounds[0]?.[0]??0, groups=new Map();
 const data=chosen.map(({r,minute,c})=>({id:r.t,label:displayName(r.t),pot:r.p,minute,hr:(minute-origin)/60,alive:c.alive,dead:c.dead,missing:c.missing}));
 for(const p of data){
  const key=JSON.stringify([p.id,p.minute]);
  if(!groups.has(key))groups.set(key,{id:p.id,label:p.label,minute:p.minute,hr:p.hr,pots:new Set(),alive:0,dead:0,missing:0});
  const g=groups.get(key);g.pots.add(p.pot);g.alive+=p.alive;g.dead+=p.dead;g.missing+=p.missing;
 }
 const summary=[...groups.values()].sort((a,b)=>a.minute-b.minute||a.label.localeCompare(b.label,'es')).map(g=>{
  const seen=g.alive+g.dead;return {...g,pots:g.pots.size,seen,pct:seen===0?null:100*g.dead/seen};
 });
 const labels=new Map(orderedTreatments().map(t=>[t.id,treatmentLabel(t.id)]));
 for(const g of summary)if(!labels.has(g.id))labels.set(g.id,g.label);
 const controlId=orderedTreatments().find(isControlTreatment)?.id??null;
 return {rounds,summary,labels,controlId,data,excluded:rows.length-chosen.length,scale};
}
const statsPalette=['#e5edf0','#c7f273','#82d7ff','#f9bd69','#e8a2dd','#85e9ca','#fc9990','#d5b3fc'];
const statsFmt=new Intl.NumberFormat('es-AR',{maximumFractionDigits:2});
function statsPoint(g,when,label){
 if(!g)return label+' · '+when+' · Sin lectura';
 const rate=g.pct===null?'mortalidad no calculable':statsFmt.format(g.pct)+'% entre encontrados';
 return label+' · '+when+' · '+g.pots+'/5 macetas · '+g.dead+' muertos confirmados · '+g.alive+' vivos · '+g.missing+' no encontrados · '+rate;
}
function setStatsOptions(select,options,fallback){
 const last=select.selectedIndex>=0?select.value:null;
 // Don't reset an open dropdown during background refresh if its options are unchanged.
 if(options.length!==select.options.length||options.some(([v,l],i)=>select.options[i].value!==String(v)||select.options[i].text!==l)){
  select.replaceChildren(...options.map(([value,label])=>{const option=el('option',label);option.value=String(value);return option}));
 }
 select.value=options.some(([v])=>String(v)===last)?last:String(fallback??'');
}
function paintStatsComparison(o){
 const options=[...o.labels].filter(([id])=>id!==o.controlId);
 const picked=$('stats-treatment'),r=$('stats-round');
 const first=options.find(([id])=>o.summary.some(g=>g.id===id))?.[0]??'';
 setStatsOptions(picked,[['','Todos los tratamientos'],...options],first);
 setStatsOptions(r,o.rounds,o.rounds.at(-1)?.[0]);
 const showId=id=>!picked.value||id===picked.value||id===o.controlId;
 const labels=new Map([...o.labels].filter(([id])=>showId(id)));
 const minute=Number(r.value),when=o.rounds.find(([t])=>t===minute)?.[1]??'';
 const groups=o.summary.filter(g=>g.minute===minute);
 const byId=new Map(groups.map(g=>[g.id,g]));
 const detail=$('stats-round-detail');
 detail.replaceChildren(...[...labels].map(([id,label])=>el('li',statsPoint(byId.get(id),when,label))));
 if(o.controlId==null)detail.prepend(el('li','Este ensayo no tiene un Testigo identificado.'));
 makeStatsPlot({...o,labels});
}
function makeStatsPlot(o){
 const svgNS='http://www.w3.org/2000/svg', svg=document.createElementNS(svgNS,'svg');
 const add=(tag,props,value,parent=svg)=>{const node=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(props))node.setAttribute(k,String(v));if(value!=null)node.textContent=value;parent.append(node);return node;};
 svg.setAttribute('viewBox','0 0 560 270');svg.setAttribute('role','img');
 svg.setAttribute('aria-label','Curvas de mortalidad observada por insecticida. Los valores también están disponibles en la tabla.');
 const range=o.rounds.at(-1)[0]-o.rounds[0][0], first=o.rounds[0][0];
 const xx=t=>range?61+(t-first)/range*469:295;
 const yy=y=>217-y*1.86;
 [0,25,50,75,100].forEach(i=>{add('line',{x1:61,x2:530,y1:yy(i),y2:yy(i),stroke:'#405645','stroke-dasharray':i===50?'5 4':'none'});add('text',{x:51,y:yy(i)+4,fill:'#d2dfd2','text-anchor':'end','font-size':13},i+'%');});
 const stride=Math.max(1,Math.ceil(o.rounds.length/5));
 o.rounds.forEach(([t],i)=>{
  if(i%stride!==0&&i!==o.rounds.length-1)return;
  if(i!==o.rounds.length-1&&range&&(o.rounds.at(-1)[0]-t)/range*469<36)return;
  add('text',{x:xx(t),y:237,fill:'#d2dfd2','text-anchor':'middle','font-size':12},statsFmt.format((t-first)/60)+' h');
 });
 add('text',{x:295,y:260,fill:'#d2dfd2','font-size':12,'text-anchor':'middle'},'Horas desde la primera ronda registrada');
 const legend=el('ul');legend.className='mstats-key';
 [...o.labels].forEach(([id,label],i)=>{
  const vals=new Map(o.summary.filter(g=>g.id===id&&g.pct!==null).map(g=>[g.minute,g]));
  const isControl=id===o.controlId, color=isControl?'#e5edf0':statsPalette[1+i%(statsPalette.length-1)];
  let previous=null;
  for(const [t,when] of o.rounds){
   const g=vals.get(t);
   if(g){
    if(previous)add('line',{x1:xx(previous.minute),x2:xx(t),y1:yy(previous.pct),y2:yy(g.pct),stroke:color,'stroke-width':2.1,...(isControl?{'stroke-dasharray':'7 4'}:{})});
    const q=add('circle',{cx:xx(t),cy:yy(g.pct),r:4,fill:color,stroke:'#151d16','stroke-width':1});
    add('title',{},statsPoint(g,when,label),q);
   }
   previous=g??null;
  }
  const item=el('li'), swatch=el('i');swatch.style.backgroundColor=color;item.append(swatch,document.createTextNode(label+(isControl?' (línea punteada)':'')+(!vals.size?' · sin puntos':'')));legend.append(item);
 });
 const caption=el('figcaption','Mortalidad entre encontrados = muertos confirmados ÷ (vivos + muertos). Los no encontrados se informan aparte. Las rondas sin lecturas o sin insectos encontrados quedan sin punto; no equivalen a 0%.');caption.className='muted';
 $('stats-plot').replaceChildren(svg,legend,caption);
 window.DalbuGraficas?.mount($('stats-plot'),{
  id:'DalbuCidex',percent:true,title:'Mortalidad observada',subtitle:'Macetas registradas · DalbuCidex',
  x:'Tiempo desde la primera ronda',xunit:'h',y:'Mortalidad',yunit:'%',
  series:[...o.labels].map(([id,name])=>{
    const byTime=new Map(o.summary.filter(g=>g.id===id).map(g=>[g.minute,g.pct]));
    return {name,values:o.rounds.map(([minute])=>({x:(minute-first)/60,y:byTime.get(minute)??null}))};
  })
 });
}
function paintMamStats(){
 updateMamR();
 const o=summarizeMamStats(db.r), has=o.summary.length>0;
 $('stats-content').hidden=!has;$('stats-empty').textContent=has?'':'Todavía no hay lecturas con un momento válido.';
 $('stats-guide').textContent=(selectedRun?selectedLabel()+' · Repetición '+selectedRun+'. ':'')+'Incluye todas las rondas y tratamientos de esta tabla, no los filtros de Lecturas.'+
  (o.excluded?' '+o.excluded+' lectura(s) sin horario comparable no entran en el gráfico.':'');
 $('stats-csv').disabled=!has;
 $('stats-thesis-xlsx').disabled=$('stats-thesis-html').disabled=!window.MambrinThesisReport||!has;
 if(!has)return;
 paintStatsComparison(o);
 const labelByTime=new Map(o.rounds);
 $('stats-speed').replaceChildren(...[...o.labels].map(([id,label])=>{
  const first=o.summary.find(g=>g.id===id&&g.pots===5&&g.seen+g.missing===25&&g.dead>=13);
  const any=o.summary.some(g=>g.id===id&&g.pots===5&&g.seen+g.missing===25);
  return el('li',label+': '+(first?labelByTime.get(first.minute)+' · '+first.dead+'/25 confirmados ('+statsFmt.format(first.hr)+' h desde la primera ronda general)':any?'No alcanzado en las rondas completas.':'Sin rondas completas todavía.'));
 }));
 $('stats-by-round').replaceChildren(...o.summary.map(g=>{
  const tr=el('tr');
  [g.label,labelByTime.get(g.minute),g.pots+'/5',g.alive,g.dead,g.missing,g.pct===null?'Sin encontrados':statsFmt.format(g.pct)+'% ('+g.dead+'/'+g.seen+')'].forEach(v=>tr.append(el('td',v)));
  return tr;
 }));
}
for(const id of ['stats-treatment','stats-round']){
 $(id).addEventListener('change',()=>{const o=summarizeMamStats(db.r);if(o.summary.length)paintStatsComparison(o)});
}
let ledgerStatsSelected=false, ledgerAbbottSelected=false;
function syncLedgerPanels(){
 const combined=desktopAnalysis.matches&&!sheetOn();
 $('mam-stats').hidden=ledgerAbbottSelected||(!combined&&!ledgerStatsSelected);
 $('mam-readings').hidden=ledgerAbbottSelected||(!combined&&ledgerStatsSelected);
 $('mam-abbott').hidden=!ledgerAbbottSelected;
 updateMamR();
}
function mamStatTab(showStats){
 ledgerStatsSelected=showStats===true;
 ledgerAbbottSelected=showStats==='abbott';
 $('tab-stats').setAttribute('aria-pressed',String(ledgerStatsSelected));
 $('tab-readings').setAttribute('aria-pressed',String(!ledgerStatsSelected&&!ledgerAbbottSelected));
 $('tab-abbott').setAttribute('aria-pressed',String(ledgerAbbottSelected));
 syncLedgerPanels();
 if(!$('mam-stats').hidden&&view==='saved')paintMamStats();
}
function syncDeskLanding(mode){
 const inline=desktopAnalysis.matches&&mode==='saved';
 $('start').parentElement.classList.toggle('desk-inline-workspace',inline);
 $('start').hidden=mode!=='start'&&!inline;
}
desktopAnalysis.addEventListener?.('change',()=>{
 syncDeskLanding(view);syncLedgerPanels();
 if(view==='saved'&&!$('mam-stats').hidden)paintMamStats();
});
function downloadThesis(html){
 const api=window.MambrinThesisReport;if(!api)return;
 const data=api.snapshot(summarizeMamStats(db.r),[]);
 if(data.rows.length<2)return;
 const filename='mambrincidex-resumen-tesis'+scopeSuffix();
 try{
  if(html){
   const scope=selectedRun?selectedLabel()+' · Repetición '+selectedRun:'Ensayo de insecticidas';
   download([api.report(data,{scope,simulated:false,created:'Exportado el '+new Date().toLocaleString('es-AR')})],filename+'.html','text/html;charset=utf-8');
  }else{
   const parts=workbookParts(data.rows);
   parts['xl/workbook.xml']=parts['xl/workbook.xml'].replace('name="Lecturas"', 'name="Resumen"');
   download(zipParts(parts),filename+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
 }catch{tell('No se pudo generar el resumen. La planilla de lecturas sigue disponible.');}
}
function downloadMamStatsCsv(){
 const o=summarizeMamStats(db.r);if(!o.data.length)return;
 const out=[['Tratamiento','Unidad','Maceta','Ronda','Horas_desde_primera','Vivos','Muertos','No_encontrados','Encontrados','Mortalidad_pct']];
 const lookup=new Map(o.rounds);
 for(const p of o.data){
  const seen=p.alive+p.dead;
  out.push([p.label,p.id+'-'+p.pot,p.pot,lookup.get(p.minute),p.hr,p.alive,p.dead,p.missing,seen,seen?100*p.dead/seen:'']);
 }
 download(['\ufeff'+out.map(r=>r.map(csvCell).join(';')).join('\r\n')],'mambrincidex-tagolab.csv','text/csv;charset=utf-8');
}

const mamStatsR="# MambrinCidex / TagoLab — Mortalidad por tratamiento y ronda\n# Dentro de TagoLab, importá el CSV y ejecutá este código en el editor R.\n# En R de escritorio, poné mambrincidex-tagolab.csv en la carpeta de trabajo.\nd <- if (exists(\"datos\", inherits = FALSE)) as.data.frame(datos) else\n  read.csv2(\"mambrincidex-tagolab.csv\", dec = \".\", fileEncoding = \"UTF-8-BOM\", check.names = FALSE)\nreq <- c(\"Tratamiento\",\"Unidad\",\"Ronda\",\"Horas_desde_primera\",\"Vivos\",\"Muertos\",\"No_encontrados\")\nstopifnot(all(req %in% names(d)), nrow(d) > 0L)\nfor (col in req[4:7]) d[[col]] <- as.numeric(as.character(d[[col]]))\nstopifnot(!anyNA(d[req]), all(as.matrix(d[req[5:7]]) >= 0),\n          !anyDuplicated(d[c(\"Unidad\", \"Ronda\")]))\nkeys <- c(\"Tratamiento\",\"Ronda\",\"Horas_desde_primera\")\nm <- aggregate(d[req[5:7]], d[keys], sum)\nu <- aggregate(list(Macetas = d$Unidad), d[keys], function(x) length(unique(x)))\nm <- merge(m, u, by = keys)\nm$Encontrados <- m$Vivos + m$Muertos\nm$Mortalidad_pct <- ifelse(m$Encontrados > 0, 100 * m$Muertos/m$Encontrados, NA_real_)\nm <- m[order(m$Horas_desde_primera, m$Tratamiento), ]\nprint(m, row.names = FALSE)\ncat(\"\\nPrimera ronda con al menos 13/25 muertes confirmadas y cinco macetas (descriptivo):\\n\")\nfor (tr in unique(as.character(m$Tratamiento))) {\n  x <- m[m$Tratamiento == tr & m$Macetas == 5 &\n         m$Encontrados + m$No_encontrados == 25 & m$Muertos >= 13, ]\n  cat(tr, \": \", if (nrow(x)) as.character(x$Ronda[1]) else \"no alcanzada o sin datos completos\", \"\\n\", sep=\"\")\n}\ncat(\"\\nLos no encontrados no son muertos. Cada maceta es la unidad experimental, con observaciones repetidas.\\n\")\n# El eje usa tiempo desde la primera ronda registrada, no desde la aplicación.\ngroups <- unique(as.character(m$Tratamiento))\nts <- sort(unique(m$Horas_desde_primera))\ncols <- hcl.colors(length(groups), \"Dark 3\")\nplot(range(ts) + if (length(ts)==1L) c(-0.5,0.5) else c(0,0), c(0,100),\n     type=\"n\", xlab=\"Horas desde la primera ronda\", ylab=\"Mortalidad observada (%)\",\n     main=\"MambrinCidex: mortalidad por insecticida\")\nabline(h=50, lty=3, col=\"grey60\")\nfor (i in seq_along(groups)) {\n  g <- m[m$Tratamiento==groups[i], ]\n  lines(ts, g$Mortalidad_pct[match(ts, g$Horas_desde_primera)],\n        type=\"o\", col=cols[i], pch=19, lwd=2)\n}\nlegend(\"topleft\", legend=groups, col=cols, lty=1, pch=19, bty=\"n\")\n";
function paintRows(){if(campoSession)return;rounds();if(!$("mam-stats").hidden)paintMamStats();else if(!$("mam-abbott").hidden)updateMamR();const total=db.r;$('score-readings').textContent=total.length;$('score-pots').textContent=new Set(total.map(r=>r.t+'|'+r.p)).size;$('score-rounds').textContent=new Set(total.map(slot)).size;const rows=visibleRows();$('n').textContent=db.r.length?'('+db.r.length+')':'';$('empty').textContent=rows.length?rows.length+(rows.length===1?' lectura en vista.':' lecturas en vista.')+' Totales por lectura.':(db.r.length?'No hay lecturas con estos filtros.':'Todavía no hay lecturas guardadas.');$('csv').disabled=!rows.length;$('xlsx').disabled=!rows.length;
 $('ledger-table').hidden=!rows.length;$('ledger-cards').hidden=!rows.length;
 $('rows').replaceChildren(...rows.map(r=>{const c=count(r.b),tr=el('tr');[momentText(r),treatmentLabel(r.t),r.p,authorLabel(r),c.alive,c.dead,c.missing,c.on,c.off].forEach((v,i)=>{const td=el('td',v);if(i===0)td.append(capturedWhen(r));if([4,5,6].includes(i))td.className=['alive-n','dead-n','missing-n'][i-4];tr.append(td)});const td=el('td');td.append(readingActions(r));tr.append(td);return tr}));
 $('ledger-cards').replaceChildren(...rows.map(r=>{const c=count(r.b);const a=el('article');a.className='ledger-card';const dt=el('p',momentText(r));dt.className='muted';const badges=el('div');badges.className='ledger-badges';badges.append(...totalsPills(c));const loc=el('p','Registró: '+authorLabel(r)+' · En planta: '+c.on+' · Fuera: '+c.off+(c.unknown?' · Sin ubicación: '+c.unknown:''));loc.className='muted';a.append(dt,capturedWhen(r),el('h3',treatmentLabel(r.t)+' · Maceta '+r.p),badges,loc,el("p",obsInfo(r).note),readingActions(r));return a}));
}
function csvCell(x){let s=String(x??'');if(/^[\s]*[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
function exportData(){
 const cols=[...(selectedRun?['Ensayo','Repeticion']:[]),'Tratamiento','Maceta','Dia','Fecha_observacion','Hora','Tiempo_transcurrido_min_legado','Registró','Última_edición_por','Motivo_última_edición','Vivos','Muertos','No_encontrados','En_planta','Fuera','Ubic_no_anotada',...[1,2,3,4,5].flatMap(j=>['Insecto_'+j+'_Estado','Insecto_'+j+'_Ubicacion']),'Fecha_UTC','Nota','Fecha_hora_captura_UTC','Fecha_hora_captura_Argentina','Insectos_extra_no_incluidos'];
 return [cols,...visibleRows().map(r=>{const c=count(r.b),audit=obsInfo(r);return [...(selectedRun?[selectedLabel(),selectedRun]:[]),displayName(r.t),r.p,r.day??'',observationDate(r.day),r.hour??'',r.m??'',r.observer??'',r.edited_by??'',roundReview.decodeReason(r).reason,c.alive,c.dead,c.missing,c.on,c.off,c.unknown,...r.b.flatMap(b=>potCounts.isAggregate(r.b)?['','']:[bytxt[b.s],bytxt[b.p]||'']),r.date,audit.note,roundReview.captureISO(audit.capturedAt),audit.capturedAt==null?'':roundReview.captureLabel(audit.capturedAt),audit.extra??'']})];
}
function download(content,filename,type){const a=el('a');const url=URL.createObjectURL(new Blob(content,{type}));a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000)}
function exportCsv(){const data=exportData();if(data.length<=1)return;download(['\ufeff'+data.map(r=>r.map(csvCell).join(';')).join('\r\n')],'mambrincidex-lecturas'+scopeSuffix()+'.csv','text/csv;charset=utf-8')}
const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udfff]/gu,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function xlCol(n){let c='';for(;n>0;n=Math.floor((n-1)/26))c=String.fromCharCode(65+(n-1)%26)+c;return c}
const xlMain='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const xlRel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
function workbookParts(rows){
 const content='http://schemas.openxmlformats.org/package/2006/content-types',pkgRel='http://schemas.openxmlformats.org/package/2006/relationships';
 const celldata=rows.map((row,j)=>'<row r="'+(j+1)+'">'+row.map((v,i)=>{
  const ref=xlCol(i+1)+(j+1),base='<c r="'+ref+'"'+(j===0?' s="1"':'');
  if(typeof v==='number'&&Number.isFinite(v))return base+'><v>'+v+'</v></c>';
  if(v===''||v==null)return '';return base+' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
 }).join('')+'</row>').join('');
 const end=xlCol(rows[0].length)+rows.length;
 return {
 '[Content_Types].xml':'<Types xmlns="'+content+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
 '_rels/.rels':'<Relationships xmlns="'+pkgRel+'"><Relationship Id="rId1" Type="'+xlRel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 'xl/workbook.xml':'<workbook xmlns="'+xlMain+'" xmlns:r="'+xlRel+'"><sheets><sheet name="Lecturas" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<Relationships xmlns="'+pkgRel+'"><Relationship Id="rId1" Type="'+xlRel+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+xlRel+'/styles" Target="styles.xml"/></Relationships>',
 'xl/styles.xml':'<styleSheet xmlns="'+xlMain+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF205B45"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
 'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+xlMain+'"><dimension ref="A1:'+end+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>'+rows[0].map((n,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+Math.min(36,Math.max(n.length+4,i===0?25:i===rows[0].length-1?34:12))+'" customWidth="1"/>').join('')+'</cols><sheetData>'+celldata+'</sheetData><autoFilter ref="A1:'+end+'"/></worksheet>'
 };
}
// ZIP sin compresión: estructura OOXML compatible con Excel, sin dependencias externas.
const crcTable=Uint32Array.from({length:256},(_,c)=>{for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);return c>>>0});
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0}
function zipParts(files){
 const enc=new TextEncoder(), chunks=[], central=[];let off=0, size=0, n=0;
 for(const [path,xmlText] of Object.entries(files)){
  const nameBytes=enc.encode(path),data=enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+xmlText),len=data.length,crc=crc32(data);
  const l=new Uint8Array(30),v=new DataView(l.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,len,true);v.setUint32(22,len,true);v.setUint16(26,nameBytes.length,true);
  const c=new Uint8Array(46),w=new DataView(c.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint16(14,33,true);w.setUint32(16,crc,true);w.setUint32(20,len,true);w.setUint32(24,len,true);w.setUint16(28,nameBytes.length,true);w.setUint32(42,off,true);
  chunks.push(l,nameBytes,data);central.push(c,nameBytes);off+=l.length+nameBytes.length+len;size+=c.length+nameBytes.length;n++;
 }
 const e=new Uint8Array(22),v=new DataView(e.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,n,true);v.setUint16(10,n,true);v.setUint32(12,size,true);v.setUint32(16,off,true);
 return [...chunks,...central,e];
}
function exportXlsx(){const data=exportData();if(data.length<=1)return;try{download(zipParts(workbookParts(data)),'mambrincidex-lecturas'+scopeSuffix()+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}catch(err){tell('No se pudo generar el Excel. El CSV sigue disponible.')}}
 function sheetOn(){return document.fullscreenElement===$('saved')||$('saved').classList.contains('sheet-wide')}
 function syncSheet(){
  const on=sheetOn(), b=$('sheet-fs'), opening=on&&b.getAttribute('aria-pressed')!=='true';
  fsLabel(b,on);
  $('real-sheet-hint').hidden=on;
  // El panel normal de PC muestra ambas vistas; al ampliar la planilla, priorizar las lecturas.
  if(opening&&desktopAnalysis.matches)mamStatTab(false);
  else syncLedgerPanels();
 }
 function closeSheet(){const s=$('saved');s.classList.remove('sheet-wide');if(document.fullscreenElement===s)document.exitFullscreen().catch(()=>{});syncSheet()}
 $('sheet-fs').addEventListener('click',async()=>{const s=$('saved');if(sheetOn()){closeSheet();return}try{if(viewport()?.isFull(window)||document.fullscreenElement&&document.fullscreenElement!==s){s.classList.add('sheet-wide')}else if(s.requestFullscreen)await s.requestFullscreen();else s.classList.add('sheet-wide')}catch(e){s.classList.add('sheet-wide')}syncSheet()});
 document.addEventListener('fullscreenchange',syncSheet);
 $('tab-readings').addEventListener('click',()=>mamStatTab(false));
 $('tab-stats').addEventListener('click',()=>mamStatTab(true));
 $('tab-abbott').addEventListener('click',()=>mamStatTab('abbott'));
 $('stats-csv').addEventListener('click',downloadMamStatsCsv);
 $('stats-thesis-xlsx').addEventListener('click',()=>downloadThesis(false));
 $('stats-thesis-html').addEventListener('click',()=>downloadThesis(true));
 $('close-reading').addEventListener('click',()=>$('reading-detail').close());$('round-filter').addEventListener('change',paintRows);
 const take=()=>{tell('');pendingEdit=null;pendingArchive=null;show('entry')};const table=()=>{tell('');pendingEdit=null;pendingArchive=null;show('saved')};$('capture').addEventListener('click',take);$('start-data').addEventListener('click',take);$('ledger').addEventListener('click',table);$('start-table').addEventListener('click',table);
 $('capture-finish').addEventListener('click',()=>{
  if(view!=='entry'||busy||captureHasReading())return;
  paintRoundReview();$('round-review').showModal();
 });
 $('round-review-back').addEventListener('click',()=>$('round-review').close());
 $('round-review-finish').addEventListener('click',()=>{
  if(view!=='entry'||busy||captureHasReading())return;
  $('round-review').close();tell('');show('start');$('start').scrollTop=0;$('start-data').focus({preventScroll:true});
 });
 $('desk-new-reading').addEventListener('click',()=>{take();if(view==='entry')$('s0').focus();});
 $('desk-start-stats').addEventListener('click',()=>{table();if(view==='saved'){mamStatTab(true);(desktopAnalysis.matches?$('desk-stats-heading'):$('tab-stats')).focus();}});
 $('desk-export-plot').addEventListener('click',()=>{
  const rendered=$('stats-plot').querySelector('svg');if(!rendered||$('stats-content').hidden)return;
  const svg=rendered.cloneNode(true);const box=rendered.viewBox.baseVal;
  const svgNode=(tag,attrs,text)=>{const node=document.createElementNS(svg.namespaceURI,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));if(text)node.textContent=text;return node};
  const items=[...$('stats-plot').querySelectorAll('.mstats-key li')];
  svg.append(svgNode('desc',{},$('stats-plot').querySelector('figcaption').textContent));
  let y=box.height+12;
  for(const item of items){
   const color=item.querySelector('i')?.style.backgroundColor||'#ddd';
   const lines=item.textContent.match(/.{1,65}(?:\s|$)|.{1,65}/gu)||[];
   svg.append(svgNode('circle',{cx:63,cy:y-4,r:3.5,fill:color}));
   for(const line of lines){svg.append(svgNode('text',{x:76,y,'font-size':12,fill:'#d2dfd2'},line.trim()));y+=17;}
  }
  const height=y+7;
  svg.setAttribute('viewBox','0 0 '+box.width+' '+height);
  svg.setAttribute('width',box.width);svg.setAttribute('height',height);svg.setAttribute('font-family','system-ui, sans-serif');
  svg.prepend(svgNode('rect',{width:'100%',height:'100%',fill:'#121c15'}));
  download([new XMLSerializer().serializeToString(svg)],'mambrincidex-mortalidad'+scopeSuffix()+'.svg','image/svg+xml;charset=utf-8');
 });
 $('next').addEventListener('click',chooseTime);$('day').addEventListener('input',days);$('hour').addEventListener('input',paintRoundProgress);
 for(let k=0;k<4;k++)$('s'+k).addEventListener('click',()=>{stage(k);tell('')});
