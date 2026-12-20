(() => {
'use strict';
if(parent===window)return;
const stats=window.dalbuAssessmentStats;
const $=(s,el=document)=>el.querySelector(s);
const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
const add=(el,...children)=>el.append(...children);
const send=(type,props={})=>parent.postMessage({app:'dalbu-field',type,...props},location.origin);
const statusNames={symptoms:'Con síntomas',clear:'Sin síntomas',not_assessable:'No evaluable'};
const categoryNames={plaga:'Otra plaga',enfermedad:'Otra enfermedad',dano:'Daño / estrés',inusual:'Hallazgo inusual',otra:'Otra observación'};
const matNames={H1:'Híbrido 1',H2:'Híbrido 2',H3:'Híbrido 3',H4:'Híbrido 4',H5:'Híbrido 5',T:'Testigo',unassigned:'Sin asignar'};
const format=n=>n===null?'—':new Intl.NumberFormat('es-AR',{maximumFractionDigits:1}).format(n)+' %';
const all=[];for(let block=1;block<=4;block++)for(let row_no=1;row_no<=7;row_no++)for(let plant=1;plant<=28;plant++)all.push({block,row_no,plant});
let mode='readonly',rows=new Map(),findings=[],materials=new Map(),section='assessment',selected=null,latestSelected=null,busy=false,hasSnapshot=false;
let nextReq=0,historyReq=0,saveReq=0,timer,savedNext=false;
const posText=p=>'B'+p.block+' · H'+p.row_no+' · P'+p.plant;
const matOf=p=>materials.get([p.block,p.row_no,Math.ceil(p.plant/4)].join('/'))||'unassigned';
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'}).format(new Date());
const open=make('button','Monitoreo');open.type='button';open.className='field-button';
$('#record-buttons').append(open);
const dialog=make('dialog');dialog.className='field-panel';dialog.setAttribute('aria-labelledby','field-title');
dialog.innerHTML=`<header><h2 id="field-title">Monitoreo de Infectivas</h2><button id="field-close" type="button">Cerrar</button></header>
<div class="field-tabs"><button type="button" data-mode="assessment" aria-pressed="true">Evaluación final</button><button type="button" data-mode="finding" aria-pressed="false">Hallazgos</button></div>
<div class="field-bar"><label>Bloque<select id="field-block"><option value="0">Todos</option></select></label><label>Hilera<select id="field-row"><option value="0">Todas</option></select></label><label>Material<select id="field-material"><option value="">Todos</option></select></label><label id="field-map-filter-label">Mostrar en el mapa<select id="field-map-filter"><option value="all">Todas</option><option value="pending">Solo pendientes</option><option value="symptoms">Solo con síntomas</option><option value="not_assessable">No evaluables</option></select></label></div>
<p id="field-live" role="status"></p><div class="field-cards" id="field-cards"></div>
<div id="field-breakdown"></div>
<p class="field-hint" id="field-legend"></p><div class="field-rows" id="field-map" aria-label="Mapa de posiciones"></div>
<form id="field-form" class="field-form" hidden><h3 id="field-position" tabindex="-1"></h3>
<div class="field-form-grid"><label>Fecha observada<input id="field-date" type="date" required min="2000-01-01" max="2100-12-31"></label>
<label data-assessment>Estadio de evaluación final<select id="field-phenology"><option value="NO_REGISTRADO">Sin registrar</option><option>R1</option><option>R2</option><option>R3</option><option>R4</option><option>R5</option><option>R6</option></select></label>
<p data-assessment class="field-hint">Para Semilla, VE y V1–VT usá Cargar estado o Carga grupal en el croquis. Esta ficha corresponde a la evaluación final (R1–R6).</p>
<label data-assessment>Evaluación<select id="field-status"><option value="">Elegí una opción</option></select></label>
<label data-severity hidden>Severidad (% de tejido afectado)<input id="field-severity" type="number" min="0.1" max="100" step="0.1" placeholder="Sin medir"></label>
<label data-finding hidden>Categoría<select id="field-category"></select></label>
<label data-finding hidden>Nombre o detalle breve<input id="field-label" maxlength="100" placeholder="Si no se sabe, dejalo abierto"></label>
</div><label>Nota <textarea id="field-notes" maxlength="1200"></textarea></label><label>Foto (opcional)<input id="field-photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
<div class="field-actions"><button class="field-primary" type="submit">Guardar</button><button id="field-next" type="submit">Guardar y pasar a la siguiente</button><span id="field-save-status" role="status"></span></div>
</form><section class="field-history" id="field-history" aria-live="polite"></section>`;
document.body.append(dialog);
const get=id=>$('#field-'+id,dialog);
const opt=(s,v,t)=>{const o=make('option',t);o.value=v;s.add(o);};
for(let i=1;i<=4;i++)opt(get('block'),i,'Bloque '+i);
for(let i=1;i<=7;i++)opt(get('row'),i,'Hilera '+i);
for(const [k,v] of Object.entries(matNames))opt(get('material'),k,v);
for(const [k,v] of Object.entries(statusNames))opt(get('status'),k,v);
for(const [k,v] of Object.entries(categoryNames))opt(get('category'),k,v);
function visible(p){
 const b=Number(get('block').value),r=Number(get('row').value),m=get('material').value;
 return (!b||b===p.block)&&(!r||r===p.row_no)&&(!m||m===matOf(p));
}
function mapVisible(p){const pick=get('map-filter').value;return section==='finding'||pick==='all'||(rows.get(stats.key(p))?.status||'pending')===pick;}
function card(caption,value){const c=make('div');c.className='field-card';add(c,make('span',caption),make('strong',value));return c;}
function breakdown(inventory){
 const area=get('breakdown');area.replaceChildren();if(section!=='assessment'||!hasSnapshot)return;
 const groups=new Map();
 for(const p of inventory){const mat=matOf(p),k=p.block+'/'+mat;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(p);}
 const details=make('details');add(details,make('summary','Ver resultados por bloque y material'));
 const wrap=make('div');wrap.className='field-table-wrap';const t=make('table'),head=make('tr');
 for(const x of ['Bloque','Material','Evaluadas','Incidencia','Severidad media','n severidad','Pendientes','No evaluables'])add(head,make('th',x));
 const th=make('thead'),tb=make('tbody');add(th,head);add(t,th,tb);add(wrap,t);add(details,wrap);add(area,details);
 for(const group of groups.values()){
  const a=stats.summary(group,rows),p=group[0],tr=make('tr');
  for(const x of ['B'+p.block,matNames[matOf(p)],a.assessed,format(a.incidence),format(a.meanSeverity),a.nSeverity,a.pending,a.unavailable])add(tr,make('td',x));add(tb,tr);
 }
}
function render(){
 if(!dialog.open)return;
 const inventory=all.filter(visible),a=stats.summary(inventory,rows);
 const counts=new Map();
 for(const f of findings)if(visible(f)){const k=stats.key(f);counts.set(k,(counts.get(k)||0)+Number(f.n||1));}
 const cards=get('cards');cards.replaceChildren();
 if(hasSnapshot&&section==='assessment'){
  add(cards,card('Incidencia visual',format(a.incidence)),card('Con síntomas / evaluadas',a.symptomatic+' / '+a.assessed),
   card('Severidad media (n = '+a.nSeverity+')',format(a.meanSeverity)),card('Pendientes',a.pending),card('No evaluables',a.unavailable));
  get('legend').textContent='Gris: pendiente · verde: sin síntomas · amarillo/rojo: síntomas · violeta: no evaluable. La severidad media incluye 0 % para las plantas sin síntomas; excluye '+a.missingSeverity+' evaluadas sin estimación. Una foto no confirma el diagnóstico.';
 }else if(hasSnapshot){
  add(cards,card('Hallazgos registrados',[...counts.values()].reduce((x,y)=>x+y,0)),card('Posiciones con hallazgos',counts.size));
  for(const [k,label] of Object.entries(categoryNames)){
   const n=findings.filter(f=>visible(f)&&f.category===k).reduce((x,f)=>x+Number(f.n||1),0);if(n)add(cards,card(label,n));
  }
  get('legend').textContent='Elegí una posición para agregar o ver hallazgos. Las fotos y notas no cambian la incidencia de la evaluación final.';
 }else get('legend').textContent='';
 const table=get('map');table.replaceChildren();let row;
 get('map-filter-label').hidden=section!=='assessment';
 for(const p of inventory.filter(mapVisible)){
  const key=stats.key(p),r=rows.get(key),n=counts.get(key)||0;
  if(!row||row.dataset.row!==p.block+'/'+p.row_no){
   row=make('div');row.className='field-row';row.dataset.row=p.block+'/'+p.row_no;
   add(row,make('b','B'+p.block+' H'+p.row_no));add(table,row);
  }
  const b=make('button',String(p.plant));b.type='button';
  b.dataset.tone=!hasSnapshot?'':section==='finding'?(n?'symptoms':''):(r?.severity_pct>=50?'high':r?.status||'');
  b.setAttribute('aria-current',String(selected&&stats.key(selected)===key||false));
  b.title=posText(p)+' · '+(section==='finding'?n+' hallazgos':hasSnapshot?statusNames[r?.status]||'Pendiente':'Sin datos cargados');b.setAttribute('aria-label',b.title);
  b.addEventListener('click',()=>select(p));add(row,b);
 }
 if(!table.childElementCount)add(table,make('p','No hay posiciones con esos filtros.'));
 breakdown(inventory);
}
function fields(){
 for(const el of dialog.querySelectorAll('[data-assessment]'))el.hidden=section!=='assessment';
 for(const el of dialog.querySelectorAll('[data-finding]'))el.hidden=section!=='finding';
 $('[data-severity]',dialog).hidden=section!=='assessment'||get('status').value!=='symptoms';
 get('status').required=section==='assessment';
 get('next').hidden=section!=='assessment';
}
function loadHistory(){if(selected){get('history').replaceChildren(make('p','Cargando historial…'));historyReq=++nextReq;send('history',{p:selected,req:historyReq});}}
function select(p){
 if(busy)return;
 selected=p;get('form').reset();get('date').value=today();get('position').textContent=posText(p);get('save-status').textContent='';
 get('form').hidden=mode==='readonly';fields();loadHistory();render();get('position').focus();
}
function show(){
 if(!dialog.open)dialog.showModal();
 get('live').textContent=mode==='demo'?'Demostración: los cambios son temporales.':mode==='readonly'?'Entrá con tu perfil para cargar o consultar datos.':'Consultando registros…';
 render();send('refresh');
 if(latestSelected){get('block').value=String(latestSelected.block);select(latestSelected);}
}
open.addEventListener('click',show);get('close').onclick=()=>{if(!busy)dialog.close();};
dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
window.addEventListener('dalbu:plant-selected',e=>{const {block,row,plant}=e.detail;latestSelected=plant>0?{block,row_no:row,plant}:null;});
for(const x of ['block','row','material','map-filter'])get(x).onchange=render;
for(const b of dialog.querySelectorAll('[data-mode]'))b.onclick=()=>{
 if(busy)return;section=b.dataset.mode;
 for(const x of dialog.querySelectorAll('[data-mode]'))x.setAttribute('aria-pressed',String(x===b));
 fields();if(selected)select(selected);else render();
};
get('status').onchange=fields;
async function convert(file){
 if(!/^(image\/jpeg|image\/png|image\/webp)$/.test(file.type)||file.size>15*1024*1024)throw Error('Elegí una foto JPG, PNG o WebP de hasta 15 MB.');
 const bmp=await createImageBitmap(file);
 try{for(const lim of [1040,800,620,460]){
  const scale=Math.min(1,lim/Math.max(bmp.width,bmp.height)),c=make('canvas');
  c.width=Math.max(1,Math.round(bmp.width*scale));c.height=Math.max(1,Math.round(bmp.height*scale));
  const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bmp,0,0,c.width,c.height);
  const data=c.toDataURL('image/jpeg',.76);
  if(data.length<=320000)return data;
 }}finally{bmp.close();}
 throw Error('No pude preparar la foto.');
}
function saving(value){busy=value;for(const b of get('form').querySelectorAll('button'))b.disabled=value;}
get('form').onsubmit=async e=>{
 e.preventDefault();if(!selected||busy||mode==='readonly')return;
 saving(true);savedNext=e.submitter===get('next');get('save-status').textContent='Guardando…';
 const record={kind:section,observed_on:get('date').value,notes:get('notes').value.trim()};
 if(section==='assessment'){
  record.phenology=get('phenology').value;record.status=get('status').value;
  const v=get('severity').value;record.severity_pct=record.status==='symptoms'&&v!==''?Number(v):null;
 }else{record.category=get('category').value;record.label=get('label').value.trim();}
 try{
  const file=get('photo').files[0];record.photo_data=file?await convert(file):null;
  if(section==='finding'&&!record.notes&&!record.label&&!record.photo_data)throw Error('Agregá una nota, un nombre o una foto.');
  saveReq=++nextReq;send('save',{p:selected,req:saveReq,record});
  clearTimeout(timer);timer=setTimeout(()=>{saving(false);get('save-status').textContent='No llegó confirmación. Revisá el historial antes de volver a guardar.';loadHistory();},20000);
 }catch(err){saving(false);get('save-status').textContent=err.message||'No se pudo preparar el registro.';}
};
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==parent||e.data?.app!=='dalbu-field')return;
 const d=e.data;
 if(d.type==='mode'){mode=d.mode;return;}
 if(d.type==='snapshot'){
  hasSnapshot=true;rows=stats.latest(d.rows||[]);findings=d.findings||[];
  materials=new Map((d.materials||[]).filter(x=>matNames[x.material]).map(x=>[[x.block,x.row_no,x.group_no].join('/'),x.material]));
  get('live').textContent=mode==='demo'?'Demostración: los cambios son temporales.':'Datos actualizados · '+new Date().toLocaleTimeString('es-AR');render();return;
 }
 if(d.type==='read-error'){get('live').textContent=hasSnapshot?'No se pudo actualizar. Se muestran los últimos datos recibidos.':'Todavía no se pudieron cargar los datos.';return;}
 if(d.req===historyReq&&(d.type==='history'||d.type==='history-error')){
  const h=get('history');h.replaceChildren();
  if(d.type==='history-error'||!d.rows.length){add(h,make('p',d.type==='history-error'?'No se pudo cargar el historial.':'Sin registros de monitoreo en esta posición.'));return;}
  for(const r of d.rows){
   const row=make('article');add(row,make('strong',r.observed_on+' · '+(r.kind==='assessment'?(statusNames[r.status]||'Evaluación')+(r.phenology&&r.phenology!=='NO_REGISTRADO'?' · '+r.phenology:'')+(r.severity_pct!=null?' · '+format(r.severity_pct):''):(categoryNames[r.category]||'Hallazgo')+(r.label?' · '+r.label:''))));
   if(r.notes)add(row,make('p',r.notes));
   if(typeof r.photo_data==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(r.photo_data)){const img=make('img');img.alt='Foto del registro';img.loading='lazy';img.src=r.photo_data;add(row,img);}
   add(h,row);
  }
 }
 if(d.req===saveReq&&(d.type==='saved'||d.type==='save-error')){
  clearTimeout(timer);saving(false);
  if(d.type==='save-error'){get('save-status').textContent='No se pudo guardar. No se modificó el formulario.';return;}
  const selectedIndex=all.findIndex(p=>stats.key(p)===stats.key(selected));
  const next=all.slice(selectedIndex+1).find(p=>visible(p)&&mapVisible(p));
  if(savedNext&&next){const date=get('date').value;select(next);get('date').value=date;}
  else{get('photo').value='';loadHistory();}
  get('save-status').textContent='Registro guardado.';
 }
});
send('ready');
})();
