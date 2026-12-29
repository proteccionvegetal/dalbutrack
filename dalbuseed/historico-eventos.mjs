// Visor histórico de eventos derivados de la planilla Kaplan-Meier. No simula lecturas.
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
  const name=E('span',meta.nombre),badge=E('span','Histórico · Resultados · Solo lectura'),arrow=E('span','›');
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
   const filtros=E('div'),s=E('select'),sl=E('label','Estadio: ');s.dataset.noPicker='';etapas.forEach(e=>{const o=E('option',e);o.value=e;s.append(o);});sl.append(s);
   const dl=E('button','Descargar eventos CSV');dl.type='button';dl.onclick=async()=>{if(!await verificar()||active!==meta)return;const csv='Estadio;Tratamiento;ID;Tiempo (h);Evento\r\n'+r.eventos.map(e=>[e.estadio,labels[e.grupo],e.id,e.hora,e.evento].join(';')).join('\r\n');const u=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));const a=E('a');a.href=u;a.download='dalbuseed-eventos-'+r.clave+'.csv';d.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);};
   const rawdl=E('button','Descargar matrices CSV');rawdl.type='button';rawdl.onclick=async()=>{if(!await verificar()||active!==meta)return;const lines=['Estadio;Tratamiento;Fuente;Hoja;Fila;Columna;Rotulo original;Hora;Maceta;Valor literal;Incluida en análisis'];const quote=x=>'"'+String(x??'').replaceAll('"','""')+'"';for(const m of r.matrices)for(const rr of m.rondas)rr.valores.forEach((v,i)=>lines.push([m.estadio,labels[m.grupo],m.fuente,m.hoja,rr.fila,m.col_primera+i,rr.rotulo,rr.hora,i+1,v,i<15?'Sí':'No'].map(quote).join(';')));const uri=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=E('a');a.href=uri;a.download='dalbuseed-matrices-'+r.clave+'.csv';d.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(uri),1000);};
   filtros.append(sl,dl,rawdl);d.append(filtros);const body=E('section');d.append(body);
   const matrixView=(stage)=>{
     const wrap=E('section');wrap.className='seed-eventos-matriz';wrap.append(E('h3','Lecturas originales por maceta'));
     const sel=E('select'),rsel=E('select'),prev=E('button','‹'),next=E('button','›'),filter=E('div'),summary=E('p'),potGrid=E('div');potGrid.className='seed-eventos-macetas';
     sel.dataset.noPicker='';rsel.dataset.noPicker='';grupos.forEach(g=>{const o=E('option',labels[g]);o.value=g;sel.append(o);});sel.setAttribute('aria-label','Tratamiento de lecturas');rsel.setAttribute('aria-label','Ronda registrada');prev.type=next.type='button';filter.append(sel,prev,rsel,next);wrap.append(filter,summary,potGrid);
     const matrix=()=>r.matrices.find(m=>m.estadio===stage&&m.grupo===sel.value);
     function draw(){const m=matrix(),idx=Number(rsel.value),rr=m.rondas[idx];prev.disabled=idx<=0;next.disabled=idx>=m.rondas.length-1;summary.textContent=m.fecha_literal+' · '+m.fuente+' · '+m.hoja+' · fila '+rr.fila+' · '+m.n_total+' macetas registradas; '+m.n_analizado+' incluidas en análisis.';potGrid.replaceChildren(...rr.valores.map((v,i)=>{const card=E('div'),pot=E('span',String(i+1)),caption=E('small',v===null?'Vacío original':v===0?'Muerta':'Viva');pot.className='seed-eventos-pot';pot.dataset.estado=v===null?'vacio':v===0?'muerta':'viva';card.append(pot,caption);if(i>=15)card.append(E('small','Auxiliar'));return card;}));}
     function rounds(){rsel.replaceChildren(...matrix().rondas.map((rr,i)=>{const o=E('option',rr.hora+' h · '+rr.rotulo);o.value=i;return o;}));draw();}
     sel.onchange=rounds;rsel.onchange=draw;prev.onclick=()=>{rsel.selectedIndex--;draw();};next.onclick=()=>{rsel.selectedIndex++;draw();};rounds();return wrap;
   };
   const render=()=>{
    let stage=s.value,m=resumir(r.eventos,stage),rows=grupos.map(g=>[labels[g],m[g].n,m[g].d,m[g].n-m[g].d,pct(m[g].p),g==='testigo'?'—':pct(m[g].abbott)]);
    const legend=E('div');legend.className='seed-eventos-leyenda';grupos.forEach(g=>{let l=E('span',labels[g]);l.style.color=colores[g];legend.append(l);});
    const info=E('p','Abbott compara cada dosis con su testigo de igual estadio y tiempo. Los negativos se conservan; 100 % de mortalidad del testigo implica no calculable.');
    body.replaceChildren(E('h3','Resultados a 168 h'),tab(['Tratamiento','N','Muertes','Censura','Mortalidad','Abbott'],rows),legend,E('h3','Supervivencia por detección'),grafico(r.eventos,stage),E('h3','Mortalidad corregida acumulada'),grafico(r.eventos,stage,true),info,matrixView(stage),E('h3','Eventos individuales'),tab(['Tratamiento','Maceta','Tiempo (h)','Evento'],r.eventos.filter(e=>e.estadio===stage).map(e=>[labels[e.grupo],e.id,e.hora,e.evento?'Muerte detectada':'Censurado'])));
   };s.onchange=render;render();d.append(E('small','Fuente: '+r.fuente+' · SHA256 '+r.sha256));d.showModal();timer=setInterval(verificar,15000);c.focus();void prepararArchivos(meta,archivos);
  }catch{estado('No se pudo consultar el registro de resultados con esta cuenta.');}
  finally{b.disabled=false;}
 }
 return {listar,cerrar,activo:()=>d.open&&!!active};
}
