// Visor histórico: reproduce las observaciones originales, sin simular ni imputar valores.
export const etapas=['VE','V1','V2','V3'], grupos=['testigo','baja','alta'];
const labels={testigo:'Testigo',baja:'Dosis baja',alta:'Dosis alta'}, colores={testigo:'#76b8d9',baja:'#eabf62',alta:'#83dd9b'};
export function validarRegistro(r,meta){
 if(!r||r.clave!==meta.clave||r.nombre!==meta.nombre||r.producto!==meta.producto||!(/^[a-f0-9]{64}$/).test(r.sha256)||typeof r.titulo!=='string'||typeof r.alcance!=='string'||typeof r.fuente!=='string'||!Array.isArray(r.eventos)||r.eventos.length!==180)throw Error('Registro de eventos inválido');
 const seen=new Set();
 for(const e of r.eventos){
  if(!etapas.includes(e.estadio)||!grupos.includes(e.grupo)||!Number.isInteger(e.id)||e.id<1||e.id>15||!Number.isFinite(e.hora)||e.hora<0||e.hora>168||![0,1].includes(e.evento)||(e.evento===0&&e.hora!==168))throw Error('Evento inválido');
  const k=[e.estadio,e.grupo,e.id].join('|');if(seen.has(k))throw Error('Identificador duplicado');seen.add(k);
 }
 if(!Array.isArray(r.matrices)||r.matrices.length!==12)throw Error('Matrices inválidas');
 const mg=new Set();
 for(const m of r.matrices){
  const key=m.estadio+'|'+m.grupo;
  if(!etapas.includes(m.estadio)||!grupos.includes(m.grupo)||mg.has(key)||!Number.isInteger(m.n_total)||m.n_total<15||m.n_total>100||m.n_analizado!==15||!Array.isArray(m.rondas)||m.rondas.length<2||m.rondas.length>100||typeof m.fecha_literal!=='string'||typeof m.fuente!=='string'||typeof m.hoja!=='string')throw Error('Matriz inválida');
  let prev=-1;for(const rr of m.rondas){if(!Number.isFinite(rr.hora)||rr.hora<=prev||rr.hora<0||rr.hora>168||!Array.isArray(rr.valores)||rr.valores.length!==m.n_total||rr.valores.some(v=>![0,1,null].includes(v)))throw Error('Ronda inválida');prev=rr.hora;}if(prev!==168)throw Error('Final de ronda inválido');mg.add(key);
 }
 return r;
}
export function resumir(evs,estadio,hora=168){
 const m=Object.fromEntries(grupos.map(g=>{
   const raw=evs.filter(e=>e.estadio===estadio&&e.grupo===g);
   const d=raw.filter(e=>e.evento===1&&e.hora<=hora).length;
   return [g,{n:raw.length,d,p:100*d/raw.length}];
 }));
 for(const g of grupos)m[g].abbott=m.testigo.p===100?null:100*(m[g].p-m.testigo.p)/(100-m.testigo.p);
 return m;
}
const E=(t,s)=>{const x=document.createElement(t);if(s!==undefined)x.textContent=s;return x;};
const pct=n=>n===null?'No calculable':n.toLocaleString('es-AR',{minimumFractionDigits:1,maximumFractionDigits:1})+' %';
function tab(headers,rows){
 const t=E('table'),thead=E('thead'),tr=E('tr');
 headers.forEach(h=>tr.append(E('th',h)));thead.append(tr);t.append(thead);const b=E('tbody');
 rows.forEach(row=>{const r=E('tr');row.forEach(v=>r.append(E('td',String(v))));b.append(r);});t.append(b);return t;
}
function grafico(events,stage,abbott=false){
 const n='http://www.w3.org/2000/svg',svg=document.createElementNS(n,'svg');
 svg.setAttribute('viewBox','0 0 640 320'); svg.setAttribute('role','img');
 svg.setAttribute('aria-label',abbott?'Mortalidad acumulada corregida por Abbott':'Supervivencia por primera detección');
 const put=(tag,attrs,text)=>{let e=document.createElementNS(n,tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,v));if(text!==undefined)e.textContent=text;svg.append(e);return e;};
 const all=events.filter(e=>e.estadio===stage),times=[...new Set([0,168,...all.filter(e=>e.evento===1).map(e=>e.hora)])].sort((a,b)=>a-b);
 const lower=abbott?Math.min(0,...times.flatMap(h=>grupos.map(g=>resumir(events,stage,h)[g].abbott??0))):0;
 const X=h=>58+h/168*550,Y=p=>20+(100-p)/(100-lower)*250;
 for(const p of [...new Set([lower,0,25,50,75,100])]){
  put('line',{x1:58,x2:608,y1:Y(p),y2:Y(p),stroke:'#557064','stroke-width':0.7});
  put('text',{x:48,y:Y(p)+4,'text-anchor':'end','font-size':13,fill:'currentColor'},p.toFixed(0)+'%');
 }
 for(let h=0;h<=168;h+=24){
  put('text',{x:X(h),y:289,'text-anchor':'middle','font-size':13,fill:'currentColor'},h);
 }
 put('text',{x:332,y:311,'text-anchor':'middle','font-size':13,fill:'currentColor'},'Horas desde inicio');
 for(const g of grupos){
  let path='',last=null;
  for(let h of times){const m=resumir(events,stage,h)[g],p=abbott?m.abbott:100-m.p;
   if(p===null){last=null;continue;}
   path+=last===null?' M '+X(h)+' '+Y(p):' H '+X(h)+' V '+Y(p);
   last=p;
  }
  put('path',{d:path,stroke:colores[g],'stroke-width':3,fill:'none','stroke-linejoin':'round'});
 }return svg;
}
export function prepararResultadosEventos(client,{puedeAbrir,estado}){
 let active=null,timer=null,generation=0,checking=null;
 const d=E('dialog');d.id='seed-eventos-dialog';d.className='seed-eventos-dialog';d.setAttribute('aria-labelledby','seed-eventos-titulo');
 document.body.append(d);
 const limpiar=()=>{generation++;clearInterval(timer);timer=null;checking=null;active=null;d.replaceChildren();};
 function cerrar(){limpiar();if(d.open)d.close();}
 d.addEventListener('close',limpiar);window.addEventListener('pagehide',cerrar);
 function card(meta){
  const b=E('button');b.type='button';b.className='seed-trial-card';b.dataset.eventos=meta.clave;
  const name=E('span',meta.nombre),badge=E('span','Histórico · Toma de datos y resultados · Solo lectura'),arrow=E('span','›');
  name.className='seed-trial-name';badge.className='seed-trial-role';arrow.className='seed-trial-arrow';arrow.setAttribute('aria-hidden','true');
  b.append(name,badge,arrow);b.onclick=()=>abrir(meta,b);return b;
 }
 async function listar(producto){
   const {data,error}=await client.rpc('dalbu_seed_eventos_listar');
   if(error||!Array.isArray(data))throw Error('No se pudieron consultar resultados históricos.');
   return data.filter(x=>/^[a-z0-9-]{1,100}$/.test(x.clave||'')&&typeof x.nombre==='string'&&x.cantidad===180&&(!producto||x.producto===producto)).map(card);
 }
 async function verificar(){
  if(!active||!d.open)return false;
  if(checking)return checking;
  const pair=active;
  checking=(async()=>{try{
   const {data,error}=await client.rpc('dalbu_seed_eventos_listar');
   if(active!==pair)return false;
   if(error||!Array.isArray(data)||!data.some(x=>x.clave===pair.clave)){cerrar();estado('Tu cuenta ya no tiene acceso a este registro.');return false;}return true;
  }catch{if(active===pair)cerrar();return false;}finally{if(active===pair)checking=null;}})();return checking;
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active)void verificar();});
 window.addEventListener('online',()=>{if(active)void verificar();});

 async function prepararArchivos(meta,container){
  const nombres={informe:'Descargar informe PDF',presentacion:'Descargar presentación HTML',integrado:'Descargar informe integrado PDF'};
  let res;
  try{res=await client.rpc('dalbu_seed_eventos_artefactos_listar',{p_clave:meta.clave});}catch{return;}
  if(active!==meta||!d.open||res.error||!Array.isArray(res.data))return;
  const seen=new Set(),status=E('p');status.setAttribute('role','status');container.append(status);
  for(const tipo of ['informe','presentacion','integrado']){
   const ar=res.data.find(a=>a.tipo===tipo);
   if(!ar||seen.has(tipo)||ar.clave!==meta.clave||!(/^[a-f0-9]{64}$/).test(ar.sha256))continue;
   const ext=tipo==='presentacion'?'html':'pdf',mime=ext==='html'?'text/html':'application/pdf',bytes=Number(ar.bytes),path=meta.clave+'/'+tipo+'-'+ar.sha256+'.'+ext;
   if(ar.archivo!==path||!Number.isSafeInteger(bytes)||bytes<1||bytes>52428800||typeof ar.nombre!=='string'||ar.nombre.length>240||ar.nombre.includes('/')||ar.nombre.includes(String.fromCharCode(92))||!ar.nombre.endsWith('.'+ext))continue;
   seen.add(tipo);
   const b=E('button',nombres[tipo]);b.type='button';b.dataset.artefacto=tipo;
   b.onclick=async()=>{
    if(b.disabled||active!==meta)return;b.disabled=true;status.textContent='Preparando archivo privado…';
    try{
     if(!await verificar()||active!==meta)return;
     const {data,error}=await client.storage.from('dalbuseed-resultados-artefactos').download(path);
     if(error||!data||typeof data.arrayBuffer!=='function'||data.size!==bytes)throw Error('No disponible o tamaño incorrecto.');
     const buffer=await data.arrayBuffer(),inicio=new TextDecoder().decode(buffer.slice(0,512));
     if(ext==='pdf'?!inicio.startsWith('%PDF-'):!/^\s*(?:<!doctype\s+html|<html\b)/i.test(inicio))throw Error('Formato de archivo inválido.');
     const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))].map(v=>v.toString(16).padStart(2,'0')).join('');
     if(hash!==ar.sha256)throw Error('El archivo no coincide con su SHA-256 registrado.');
     if(!await verificar()||active!==meta)return;
     const uri=URL.createObjectURL(new Blob([buffer],{type:mime})),a=E('a');a.href=uri;a.download=ar.nombre;d.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(uri),30000);status.textContent='Archivo descargado.';
    }catch(e){if(active===meta)status.textContent=e?.message||'No se pudo descargar el archivo.';}
    finally{if(active===meta)b.disabled=false;}
   };
   container.insertBefore(b,status);
  }
 }
 async function abrir(meta,b){
  if(!puedeAbrir()){estado('Guardá primero las lecturas locales que tenés abiertas.');return;}
  const turn=++generation;b.disabled=true;
  try{
   const {data,error}=await client.rpc('dalbu_seed_eventos_leer',{p_clave:meta.clave});
   if(error||turn!==generation||!puedeAbrir())return;
   const r=validarRegistro(data,meta);active=meta;d.replaceChildren();
   const head=E('header'),h=E('h2',r.nombre);h.id='seed-eventos-titulo';const c=E('button','Cerrar ×');c.type='button';c.onclick=cerrar;head.append(h,c);d.append(head);
   const intro=E('p',r.titulo),alcance=E('p',r.alcance),metodo=E('p','El tiempo es la primera detección de muerte registrada, no la hora biológica exacta. Las 180 filas de supervivencia son desenlaces individuales. Las matrices originales conservan los estados y rótulos registrados, incluidas casillas vacías posteriores a una muerte. No se imputaron observaciones.');alcance.className='seed-eventos-aviso';d.append(intro,alcance,metodo);const archivos=E('div');archivos.className='seed-eventos-archivos';d.append(archivos);
   const dl=E('button','Descargar eventos CSV');dl.type='button';dl.onclick=async()=>{if(!await verificar()||active!==meta)return;const csv='Estadio;Tratamiento;ID;Tiempo (h);Evento\r\n'+r.eventos.map(e=>[e.estadio,labels[e.grupo],e.id,e.hora,e.evento].join(';')).join('\r\n');const u=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));const a=E('a');a.href=u;a.download='dalbuseed-eventos-'+r.clave+'.csv';d.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);};
   const rawdl=E('button','Descargar matrices CSV');rawdl.type='button';rawdl.onclick=async()=>{if(!await verificar()||active!==meta)return;const lines=['Estadio;Tratamiento;Fuente;Hoja;Fila;Columna;Rotulo original;Hora;Maceta;Valor literal;Incluida en análisis'];const quote=x=>'"'+String(x??'').replaceAll('"','""')+'"';for(const m of r.matrices)for(const rr of m.rondas)rr.valores.forEach((v,i)=>lines.push([m.estadio,labels[m.grupo],m.fuente,m.hoja,rr.fila,m.col_primera+i,rr.rotulo,rr.hora,i+1,v,i<15?'Sí':'No'].map(quote).join(';')));const uri=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=E('a');a.href=uri;a.download='dalbuseed-matrices-'+r.clave+'.csv';d.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(uri),1000);};
   // The same stage and elapsed round drive all three treatment grids.
   const bar=E('nav'),stageBar=E('nav'),body=E('section');bar.className='seed-eventos-tabs';stageBar.className='seed-eventos-tabs seed-eventos-stages';
   let stage='VE',idx=0,view='toma';
   const source=()=>r.matrices.filter(m=>m.estadio===stage),hours=()=>[...new Set(source().flatMap(m=>m.rondas.map(rr=>rr.hora)))].sort((a,b)=>a-b);
   const at=(m,h)=>m.rondas.find(rr=>rr.hora===h);
   const dateAt=(m,h)=>{const match=m?.fecha_literal.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);if(!match)return null;const year=+match[3]+(match[3].length===2?2000:0);return new Date(Date.UTC(year,+match[2]-1,+match[1]+Math.floor(h/24)));};
   const dateKey=d=>d?d.toISOString().slice(0,10):'';
   const human=d=>d?d.toLocaleDateString('es-AR',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}):'Sin fecha registrada';
   const guard=()=>verificar().then(ok=>ok&&active===meta);
   const makeButton=(label,fn)=>{const b=E('button',label);b.type='button';b.onclick=fn;return b;};
   const stateOf=(m,h,i)=>{const rr=at(m,h),v=rr?.valores[i]??null,previous=m.rondas.some(x=>x.hora<h&&x.valores[i]===0);return {n:i+1,state:v===1?'viva':v===0?'muerta':null,status:v===1?'alive':v===0?'dead':'missing',saved:v!==null,detail:v===1?'Viva registrada':v===0?'Muerta registrada':previous?'Sin medición (muerte registrada antes)':'Sin medición registrada'};};
   const snapshots=(h)=>source().map(m=>{const pots=Array.from({length:m.n_analizado},(_,i)=>stateOf(m,h,i));return {name:labels[m.grupo],group:m.grupo,pots,stats:[['alive','Vivas'],['dead','Muertas'],['missing','Sin medición']].map(([status,label])=>({status,label,value:pots.filter(p=>p.status===status).length})),date:human(dateAt(m,h))+' · '+(at(m,h)?.rotulo??'Sin ronda de esta hora')};});
   const png=(label,producer)=>window.DalbuSeedPNG?.button(label,producer,guard);
   const heading=(h)=>{const sample=source()[0],rr=at(sample,h);return human(dateAt(sample,h))+' · '+h+' h transcurridas · Rótulo: '+(rr?.rotulo??'sin dato');};
   const tabs=[['toma','Toma de datos'],['cal','Calendario'],['planilla','Planilla'],['analisis','Resultados'],['docs','Descargas']];
   const refreshTabs=()=>{bar.replaceChildren(...tabs.map(([id,label])=>{const b=makeButton(label,()=>{view=id;render();});b.dataset.view=id;b.setAttribute('aria-pressed',String(view===id));return b;}));stageBar.replaceChildren(...etapas.map(e=>{const b=makeButton(e,()=>{stage=e;idx=0;render();});b.dataset.stage=e;b.setAttribute('aria-pressed',String(stage===e));return b;}));stageBar.hidden=view==='docs';};
   function stepper(h){const nav=E('div');nav.className='seed-eventos-stepper';const prev=makeButton('‹',()=>{idx--;render();}),next=makeButton('›',()=>{idx++;render();});prev.setAttribute('aria-label','Medición anterior');next.setAttribute('aria-label','Medición siguiente');prev.disabled=idx===0;next.disabled=idx===hours().length-1;const text=E('div'),main=E('strong',heading(h));main.dataset.round=String(h);text.append(main,E('small','Medición '+(idx+1)+' de '+hours().length+' · Fecha por día transcurrido desde inoculación'));nav.append(prev,text,next);return nav;}
   function capture(h){
    const wrap=E('div');wrap.className='seed-comparar seed-eventos-playback';const head=E('div');head.className='seed-comp-head';head.append(E('h3','Los 3 tratamientos · '+stage));
    const download=png('Descargar PNG',(theme)=>DalbuSeedPNG.pots({title:'DalbuSeed · Macetas por medición',subtitle:r.nombre+' · '+stage+' · '+heading(h),groups:snapshots(h),filename:'DalbuSeed-macetas-'+stage+'-'+h+'h.png',historicoLiteral:true},theme));if(download)head.append(download);wrap.append(head);
    const grid=E('div');grid.className='seed-comp-grid';
    for(const g of snapshots(h)){
     const card=E('article');card.className='seed-comp-card';card.dataset.tratamiento=g.group;const sum=E('div');sum.className='seed-comp-summary';for(const stat of g.stats){const span=E('span');span.dataset.status=stat.status;span.append(E('strong',String(stat.value)),E('small',stat.label));sum.append(span);}
     const pots=E('div');pots.className='seed-comp-pots';for(const p of g.pots){const pot=E('span',String(p.n));pot.className='seed-comp-pot';pot.dataset.status=p.status;pot.dataset.maceta=p.n;if(p.state)pot.dataset.state=p.state;if(p.saved)pot.classList.add('pot-done');pot.title=p.detail;pot.setAttribute('aria-label','Maceta '+p.n+' · '+g.name+' · '+p.detail);pots.append(pot);}
     const date=E('small',g.date);date.className='seed-comp-date';card.append(E('h3',g.name),sum,pots,date);grid.append(card);
    }
    const legend=E('div');legend.className='seed-comp-legend';for(const [state,label] of [['viva_planta','Viva registrada'],['muerta','Muerta registrada'],['missing','Sin medición']]){const t=E('span',label);t.dataset.legend=state;legend.append(t);}legend.append(E('span','✓ Observación literal'));wrap.append(grid,legend);
    const extra=source().filter(m=>m.n_total>m.n_analizado);
    for(const m of extra){const details=E('details'),aux=E('div');details.append(E('summary',labels[m.grupo]+' · '+(m.n_total-m.n_analizado)+' macetas auxiliares fuera del análisis'));aux.className='seed-comp-pots';for(let i=m.n_analizado;i<m.n_total;i++){const p=stateOf(m,h,i),pot=E('span',String(p.n));pot.className='seed-comp-pot';pot.dataset.status=p.status;pot.title=p.detail;pot.setAttribute('aria-label','Maceta '+p.n+' · '+p.detail);if(p.state)pot.dataset.state=p.state;if(p.saved)pot.classList.add('pot-done');aux.append(pot);}details.append(aux);wrap.append(details);}
    return wrap;
   }
   function calendar(h){
    const wrap=E('section'),sample=source()[0],daysByKey=new Map();for(const time of hours()){const k=dateKey(dateAt(sample,time));if(!daysByKey.has(k))daysByKey.set(k,[]);daysByKey.get(k).push(time);}
    const grid=E('div');grid.className='seed-eventos-calendar';const selected=dateKey(dateAt(sample,h)),current=dateAt(sample,h);
    const buttons=[],monthLabel=current?current.toLocaleDateString('es-AR',{month:'long',year:'numeric',timeZone:'UTC'}):'Fechas originales';
    const addDay=(key,day)=>{const times=daysByKey.get(key);if(!times){const empty=E('span',String(day??''));empty.className='seed-eventos-cal-empty';grid.append(empty);buttons.push({day:day??''});return;}const b=makeButton(day==null?'Sin fecha':String(day),()=>{idx=hours().indexOf(times[0]);render();});b.setAttribute('aria-pressed',String(selected===key));b.setAttribute('aria-label',(key?human(dateAt(sample,times[0])):'Sin fecha')+' · '+times.length+' mediciones');b.append(E('small',times.length+' med.'));grid.append(b);buttons.push({day:day??'—',selected:selected===key,markers:[stage+' · '+times.length+' mediciones']});};
    if(current){for(const weekday of ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'])grid.append(E('strong',weekday));const year=current.getUTCFullYear(),month=current.getUTCMonth(),first=new Date(Date.UTC(year,month,1)),count=new Date(Date.UTC(year,month+1,0)).getUTCDate();for(let i=0;i<(first.getUTCDay()+6)%7;i++)addDay('',null);for(let d=1;d<=count;d++)addDay(dateKey(new Date(Date.UTC(year,month,d))),d);}else addDay('',null);
    const times=daysByKey.get(selected)||[],detail=E('div');detail.className='seed-eventos-tabs';
    for(const time of times){const btn=makeButton(time+' h · '+(at(sample,time)?.rotulo||''),()=>{idx=hours().indexOf(time);view='toma';render();});detail.append(btn);}
    const down=png('Descargar calendario PNG',(theme,progress)=>{const days=buttons;return DalbuSeedPNG.calendar({title:'DalbuSeed · Calendario de mediciones',subtitle:r.nombre+' · '+stage,month:monthLabel,days,stages:source().map(m=>labels[m.grupo]+' · '+m.fecha_literal),details:times.map(t=>t+' h · '+at(sample,t)?.rotulo),note:'Fecha relativa al día de inoculación; se conserva el rótulo original.',filename:'DalbuSeed-calendario-'+stage+'.png'},theme,progress);});
    wrap.append(E('h3','Calendario · '+stage+' · '+monthLabel),grid,E('h3','Mediciones de la fecha seleccionada'),detail);if(down)wrap.append(down);return wrap;
   }
   function ledger(h){
    const headers=['Tratamiento','Maceta','Valor literal','Estado / observación'],rows=source().flatMap(m=>Array.from({length:m.n_total},(_,i)=>{const p=stateOf(m,h,i);return [labels[m.grupo],p.n+(i>=m.n_analizado?' (aux.)':''),at(m,h)?.valores[i]??'',p.detail];}));
    const wrap=E('section'),down=png('Descargar planilla PNG',(theme,progress)=>DalbuSeedPNG.table({title:'DalbuSeed · Planilla de lecturas originales',subtitle:r.nombre+' · '+stage+' · '+heading(h),headers,rows,filename:'DalbuSeed-planilla-'+stage+'-'+h+'h.png'},theme,progress));if(down)wrap.append(down);wrap.append(tab(headers,rows));return wrap;
   }
   function render(){
    refreshTabs();const h=hours()[idx];body.replaceChildren();
    if(view==='docs'){archivos.hidden=false;body.append(intro,alcance,metodo,dl,rawdl);return;}
    archivos.hidden=true;
    if(view==='toma'||view==='cal'||view==='planilla'){body.append(stepper(h),view==='toma'?capture(h):view==='cal'?calendar(h):ledger(h));if(view==='toma'){const notes=E('details');notes.append(E('summary','Fuente, alcance y protocolo registrado'),E('p',r.alcance),...source().map(m=>E('small',labels[m.grupo]+' · '+m.fecha_literal+' · '+m.fuente+' · '+m.hoja+' · fila '+(at(m,h)?.fila??'sin ronda'))));body.append(notes);}if(view==='toma')body.append(E('small','Los rótulos y valores son literales. Una casilla vacía nunca equivale a una nueva lectura de muerte. Las fechas se presentan por día transcurrido; no se infiere una hora absoluta.'));return;}
    const m=resumir(r.eventos,stage),rows=grupos.map(g=>[labels[g],m[g].n,m[g].d,m[g].n-m[g].d,pct(m[g].p),g==='testigo'?'—':pct(m[g].abbott)]);
    const legend=E('div');legend.className='seed-eventos-leyenda';grupos.forEach(g=>{let l=E('span',labels[g]);l.style.color=colores[g];legend.append(l);});
    body.append(E('h3','Resultados a 168 h'),tab(['Tratamiento','N','Muertes','Censura','Mortalidad','Abbott'],rows),legend,E('h3','Supervivencia por detección'),grafico(r.eventos,stage),E('h3','Mortalidad corregida acumulada'),grafico(r.eventos,stage,true),E('p','Abbott compara cada dosis con su testigo de igual estadio y tiempo. Los negativos se conservan; 100 % de mortalidad del testigo implica no calculable.'),E('h3','Eventos individuales'),tab(['Tratamiento','Maceta','Tiempo (h)','Evento'],r.eventos.filter(e=>e.estadio===stage).map(e=>[labels[e.grupo],e.id,e.hora,e.evento?'Muerte detectada':'Censurado'])));
   }
   intro.remove();alcance.remove();metodo.remove();archivos.remove();d.append(bar,stageBar,body,archivos);render();d.showModal();timer=setInterval(verificar,15000);c.focus();void prepararArchivos(meta,archivos);
  }catch{estado('No se pudo consultar el registro de resultados con esta cuenta.');}
  finally{b.disabled=false;}
 }
 return {listar,cerrar,activo:()=>d.open&&!!active};
}
