import {datosEjemplo} from './ejemplo-datos.mjs?v=1';
const m=globalThis.Espomero, $=id=>document.getElementById(id);
const {plan,salida,csv}=datosEjemplo(m);
const etiqueta=x=>'Día '+x.d+' · +' + x.h + ' h';
let pagina=0;
const porPagina=()=>innerHeight<360?3:innerHeight<530?5:8;
const artefactos=(globalThis.fetch('./ejemplo-resultados.json?v=1').then(r=>{if(!r.ok)throw Error();return r.json()}));
void artefactos.catch(()=>{});
const botonesR=[...document.querySelectorAll('[data-resultado]')];
let serieR='abbott', revisionR=0, imagenUrl;
function descargar(texto,nombreArchivo,tipo='text/csv;charset=utf-8'){
 const url=URL.createObjectURL(new Blob([texto],{type:tipo})),a=document.createElement('a');
 a.href=url;a.download=nombreArchivo;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
async function pintarR(){
 if($('r').hidden)return;
 const rev=++revisionR,estadio=$('estadio').value;
 $('r-estado').textContent='Abriendo resultados del ejemplo…';
 for(const b of botonesR)b.setAttribute('aria-pressed',String(b.dataset.resultado===serieR));
 try{
  const d=(await artefactos)[estadio];
  if(rev!==revisionR||$('r').hidden)return;
  $('r-estado').textContent='Resultados precalculados en R con datos ficticios.';
  $('r-grafica').hidden=serieR!=='grafica';$('r-tabla').hidden=serieR==='grafica';
  if(imagenUrl){URL.revokeObjectURL(imagenUrl);imagenUrl=undefined}
  if(serieR==='grafica'){
   imagenUrl=URL.createObjectURL(new Blob([d.svg],{type:'image/svg+xml'}));$('r-imagen').src=imagenUrl;
  }else{
   const corr=serieR==='abbott';
   $('r-cabeza').replaceChildren(...(corr?['Ronda','Grupo','Abbott %']:['Ronda','Grupo','Observada %']).map(x=>celda(x,'th')));
   $('r-cuerpo').replaceChildren(...(corr?d.abbott:d.observada).map(r=>{
    const tr=document.createElement('tr');tr.append(...[r[0]+' h',r[1],r[2]||'No calculable'].map(x=>celda(x)));return tr;
   }));
  }
  $('r-descargar').disabled=false;$('r-descargar').onclick=()=>serieR==='grafica'?
   descargar(d.svg,'DalbuSeed-SIMULADO-'+estadio+'-Abbott.svg','image/svg+xml'):
   descargar('\uFEFF'+(serieR==='abbott'?d.csvAbbott:d.csvObservada),'DalbuSeed-SIMULADO-'+estadio+'-'+serieR+'.csv');
 }catch{if(rev===revisionR)$('r-estado').textContent='No se pudieron abrir los resultados. Probá volver a abrir el ejemplo.';}
}
for(const b of botonesR)b.onclick=()=>{serieR=b.dataset.resultado;void pintarR()};
function celda(x,tag='td'){const el=document.createElement(tag);if(tag==='th')el.scope='col';el.textContent=x;return el;}

const inicios={VE:'2027-01-06T08:00',V1:'2027-01-11T08:00',V2:'2027-01-18T08:00',V3:'2027-01-25T08:00'};
const fecha=iso=>new Date(iso+':00Z'), sumar=(d,h)=>new Date(d.valueOf()+h*3600000);
const isoDia=d=>d.toISOString().slice(0,10);
const fechaHora=new Intl.DateTimeFormat('es-AR',{timeZone:'UTC',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const fechaLarga=new Intl.DateTimeFormat('es-AR',{timeZone:'UTC',dateStyle:'long'});
const mesFmt=new Intl.DateTimeFormat('es-AR',{timeZone:'UTC',year:'numeric',month:'long'});
let diaSeleccionado=null,mesVisible=null,filtroCalendario="todos";
const inicio=()=>fecha(inicios[$('estadio').value]);
const porDia=(d,ronda)=>isoDia(sumar(d,ronda.h));
function verFecha(){
 const e=$('estadio').value,base=inicio(),mes=mesVisible??new Date(Date.UTC(base.getUTCFullYear(),base.getUTCMonth(),1));
 $('mes-nombre').textContent=mesFmt.format(mes);
 const baseDia=isoDia(base),selected=diaSeleccionado??baseDia;
 const agenda=DalbuCalendario.resumen(inicios,plan,fecha(selected+"T23:59").valueOf()),grupos=agenda.days;
 $('ejemplo-cal-filtros').replaceChildren(...['todos',...m.stages].map(k=>{const b=document.createElement('button');b.type='button';b.textContent=k==='todos'?'Todos':k;b.setAttribute('aria-pressed',String(k===filtroCalendario));b.onclick=()=>{filtroCalendario=k;verFecha()};return b;}));
 const lunes=(mes.getUTCDay()+6)%7, total=new Date(Date.UTC(mes.getUTCFullYear(),mes.getUTCMonth()+1,0)).getUTCDate();
 const dias=[];
 for(let i=0;i<Math.ceil((lunes+total)/7)*7;i++){
  const d=new Date(Date.UTC(mes.getUTCFullYear(),mes.getUTCMonth(),i-lunes+1)),id=isoDia(d),b=document.createElement('button');
  b.type='button';b.textContent=String(d.getUTCDate());b.disabled=d.getUTCMonth()!==mes.getUTCMonth();
  const marcas=DalbuCalendario.filtrar(grupos.get(id),filtroCalendario);
  b.setAttribute('aria-pressed',String(id===selected));b.setAttribute('aria-label',fechaLarga.format(d)+(marcas?.size?', '+DalbuCalendario.descripcion(marcas):''));
  b.dataset.rondas=String(!!marcas?.size);b.dataset.inicio=String(id===baseDia);b.dataset.fecha=id;b.append(DalbuCalendario.chips(marcas));
  b.onclick=()=>{diaSeleccionado=id;verFecha();$('mes-dias').querySelector('[data-fecha="'+id+'"]').focus({preventScroll:true})};dias.push(b);
 }
 $('mes-dias').replaceChildren(...dias);
 $('inicio-visual').textContent='Inicio simulado '+e+': '+fechaHora.format(base)+' (hora argentina).';
 $('fecha-rondas').textContent=fechaLarga.format(fecha(selected+'T00:00'));
 DalbuCalendario.detalle($('rondas'),DalbuCalendario.filtrar(grupos.get(selected),filtroCalendario),r=>{
  $('estadio').value=r.s;rearmar();$('ronda').value=r.s+'|'+r.h;pagina=0;pintarTabla();document.querySelector('[data-vista=tabla]').click();
 });
 $('ejemplo-fechas').replaceChildren(...agenda.etapas.map(x=>{const d=document.createElement('div');d.dataset.estadio=x.s;d.textContent=x.s+' · '+DalbuCalendario.label(x.inicio)+' → '+DalbuCalendario.label(x.fin);const bar=document.createElement('span');bar.className='cal-progreso';bar.dataset.estadio=x.s;bar.setAttribute('aria-label',x.progreso+' % del tiempo previsto');const fill=document.createElement('i');fill.style.width=x.progreso+'%';bar.append(fill);d.append(bar);return d;}));
 $('ejemplo-fin').textContent='Fin previsto de la repetición: '+DalbuCalendario.label(agenda.fin,true);
 $('fecha-elegida').value=selected;
}
function li(text){const node=document.createElement('li');node.textContent=text;return node;}
for(const [id,dir] of [['mes-anterior',-1],['mes-siguiente',1]])$(id).onclick=()=>{
 const x=mesVisible??inicio();mesVisible=new Date(Date.UTC(x.getUTCFullYear(),x.getUTCMonth()+dir,1));verFecha();
};
$('inicio-form').onsubmit=e=>{
 e.preventDefault();const d=$('fecha-elegida').value,h=$('hora-elegida').value;
 if(!/^202[6-9]-\d{2}-\d{2}$/.test(d)||!/^\d{2}:\d{2}$/.test(h))return;
 inicios[$('estadio').value]=d+'T'+h;
 $('inicio-aviso').textContent='Inicio cambiado solo en el ejemplo. Las rondas se movieron con la fecha.';
 rearmar();
};
function fila(x){const tr=document.createElement('tr');for(const valor of [x.etiqueta,x.n,x.estado]){const td=document.createElement('td');td.textContent=valor;tr.append(td)}return tr;}
let grupoMacetas='testigo';
function pintarMacetas(rows){
 const groups=['testigo','baja','alta'];const list=$('ejemplo-grupos');
 list.replaceChildren(...groups.map(g=>{const b=document.createElement('button');b.type='button';b.textContent=m.groups[g];b.setAttribute('aria-pressed',String(g===grupoMacetas));b.onclick=()=>{grupoMacetas=g;pintarMacetas(rows)};return b}));
 const sample=rows.filter(x=>x.etiqueta===m.groups[grupoMacetas]),pots=$('ejemplo-macetas');
 pots.replaceChildren(...Array.from({length:15},(_,i)=>{const n=i+1,r=sample.find(x=>Number(x.n)===n),b=document.createElement('button');b.type='button';b.textContent=n;b.dataset.estado=r?(r.estado.startsWith('Muerta')?'muerta':r.estado.toLowerCase().includes('débil')?'debil':r.estado.includes('fuera')?'fuera':'viva'):'retirada';b.setAttribute('aria-label','Maceta '+n+': '+(r?.estado||'Sin lectura en esta ronda'));b.onclick=()=>$('ejemplo-maceta-estado').textContent=b.getAttribute('aria-label');return b}));
 $('ejemplo-maceta-estado').textContent='Tocá una maceta para ver su estado en la ronda.';
}
function pintarTabla(){
 const [etapa,hora]=$('ronda').value.split('|');const rows=salida.filter(x=>x.estadio===etapa&&x.h===Number(hora));
 pintarMacetas(rows);
 const limite=porPagina(), total=Math.max(1,Math.ceil(rows.length/limite));
 pagina=Math.max(0,Math.min(pagina,total-1));
 $('registros').replaceChildren(...rows.slice(pagina*limite,(pagina+1)*limite).map(fila));
 $('resumen').textContent=(pagina+1)+' / '+total+' · '+rows.length+' lecturas';
 const x=plan[etapa]?.find(r=>r.h===Number(hora));
 $('ronda-fecha').textContent=x?'Ronda simulada '+etapa+': '+fechaHora.format(sumar(fecha(inicios[etapa]),x.h)):'';
 $('anterior').disabled=pagina===0;$('siguiente').disabled=pagina+1===total;
}
function rearmar(){
 const rondas=plan[$('estadio').value],base=inicio();
 $('ronda').replaceChildren(...DalbuCalendario.resumen(inicios,plan).rounds.map(x=>new Option(x.s+' · '+etiqueta(x)+' · '+fechaHora.format(x.t),x.s+'|'+x.h)));
 $('ronda').value=$('estadio').value+'|'+rondas[0].h;
 diaSeleccionado=isoDia(base);mesVisible=null;$('hora-elegida').value=base.toISOString().slice(11,16);
 const [hh,mm]=$('hora-elegida').value.split(':');$('seed-hora').value=hh;$('seed-minutos').value=mm;horaVisible();
 document.querySelectorAll('#ejemplo-estadios button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.estadio===$('estadio').value)));
 verFecha();pagina=0;pintarTabla();void pintarR();
}
for(const b of document.querySelectorAll('[data-vista]'))b.addEventListener('click',()=>{
 const vista=b.dataset.vista;
 for(const id of ['plan','tabla','r','fuentes'])$(id).hidden=id!==vista;
 for(const otro of document.querySelectorAll('[data-vista]'))otro.setAttribute('aria-pressed',String(otro===b));
 void pintarR();
});
function horaVisible(){$('hora-elegida').value=$('seed-hora').value+':'+$('seed-minutos').value;$('seed-reloj-abrir').textContent=$('hora-elegida').value+' ◷';}
$('seed-hora').oninput=horaVisible;
for(const s of m.stages){const b=document.createElement('button');b.type='button';b.dataset.estadio=s;b.textContent=s;b.onclick=()=>{$('estadio').value=s;rearmar()};$('ejemplo-estadios').append(b);}
$('estadio').onchange=rearmar;$('ronda').onchange=()=>{const val=$('ronda').value,etapa=val.split('|')[0];if(m.stages.includes(etapa)&&$('estadio').value!==etapa){$('estadio').value=etapa;rearmar();$('ronda').value=val;}pagina=0;pintarTabla();};
$('anterior').onclick=()=>{pagina--;pintarTabla();};$('siguiente').onclick=()=>{pagina++;pintarTabla();};
window.addEventListener('resize',pintarTabla);
$('csv').onclick=()=>{const url=URL.createObjectURL(new Blob(['\uFEFF'+csv(salida)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='DalbuSeed-EJEMPLO-SIMULADO.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)};
rearmar();
