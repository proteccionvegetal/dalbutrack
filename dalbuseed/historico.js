(()=>{
'use strict';
const $=id=>document.getElementById(id),horas=[.5,2,4,6,8,10,12,14,16,18,20,22,24,30,36,42,48,54,60,66,96,120,144,168],fases=['VE','V1','V2','V3'];
let client=null,data=null,turno=0;
function limpiar(m){++turno;data=null;$('contenido').hidden=true;$('estado').textContent=m;for(const id of ['nombre','titulo','totales','metadatos','resumen','unidades','cabecera','filas','rep','estadio','tratamiento','ronda'])$(id).replaceChildren();}
try{client=parent!==window?parent.dalbuSesionParaModulo?.(window):null;}catch{}
$('volver').onclick=()=>{try{parent.dalbuCambiarHistoricoSeed?.(window,false);}catch{}};
const opciones=(el,values)=>el.replaceChildren(...values.map(([v,t])=>new Option(t,v)));
const valido=d=>d&&typeof d.nombre==='string'&&typeof d.titulo==='string'&&Array.isArray(d.matrices)&&d.matrices.length===12&&new Set(d.matrices.map(m=>[m.estadio,m.tratamiento_id].join('/'))).size===12&&d.matrices.every(m=>fases.includes(m.estadio)&&[1,2,3].includes(m.tratamiento_id)&&typeof m.tratamiento==='string'&&Array.isArray(m.rondas)&&m.rondas.length===24&&m.rondas.every((r,i)=>Array.isArray(r)&&r.length===7&&r[0]===m.fila_cabecera+i+1&&typeof r[6]==='string'&&/^[01]{15}$/.test(r[6])));
const grupo=()=>data?.matrices.find(m=>m.estadio===$('estadio').value&&m.tratamiento_id===Number($('tratamiento').value));
const elem=(tag,text,cl)=>{let e=document.createElement(tag);e.textContent=text;if(cl)e.className=cl;return e;};
function render(){
 const g=grupo();if(!g)return;const i=Number($('ronda').value),r=g.rondas[i],bits=r[6],vivos=bits.split('1').length-1;
 $('metadatos').textContent='Fecha matriz: '+(g.fecha_matriz?.slice(0,10)||'Sin fecha documentada')+' · Fecha cabecera (original): '+(g.fecha_cabecera?.slice(0,10)||'No informada')+' · Inicio registrado: '+(g.hora_inicio||'No informado')+' · Reloj: '+(r[2]||'No informado')+' · Día literal: '+(r[1]||'—')+' · Tiempo original: '+(r[3]||'—')+'; '+horas[i]+' h relativas.';
 $('resumen').textContent='Ronda '+(i+1)+' / 24 · Vivas '+vivos+' · Muertas '+(15-vivos)+' · Mortalidad observada '+((15-vivos)*100/15).toFixed(1)+'%';
 const reversiones=i>0?[...bits].map((b,k)=>b==='1'&&g.rondas[i-1][6][k]==='0'?k+1:null).filter(Boolean):[];if(reversiones.length)$('resumen').textContent+=' · Registro de vuelta a viva: unidad '+reversiones.join(', ')+' (sin recodificar)';
 $('unidades').replaceChildren(...[...bits].map((b,k)=>{const e=elem('div','',b==='1'?'viva':'muerta');e.append(elem('strong',String(k+1)),elem('small',b==='1'?'Viva':'Muerta'));return e;}));
 $('anterior').disabled=i===0;$('siguiente').disabled=i===23;
 const tr=document.createElement('tr');['Ronda','Horas relativas','Día original','Reloj','Tiempo original',...Array.from({length:15},(_,k)=>String(k+1))].forEach(x=>tr.append(elem('th',x)));$('cabecera').replaceChildren(tr);
 $('filas').replaceChildren(...g.rondas.map((row,j)=>{const t=document.createElement('tr');if(i===j)t.className='actual';[j+1,horas[j],row[1]||'—',row[2]||'—',row[3]||'—'].forEach(x=>t.append(elem('th',x)));[...row[6]].forEach(b=>{const td=elem('td',b,b==='1'?'viva':'muerta');td.setAttribute('aria-label',b==='1'?'Viva':'Muerta');t.append(td);});return t;}));
}
function tratamientos(){const prev=$('tratamiento').value;opciones($('tratamiento'),data.matrices.filter(m=>m.estadio===$('estadio').value).map(m=>[m.tratamiento_id,m.tratamiento]));if([...$('tratamiento').options].some(o=>o.value===prev))$('tratamiento').value=prev;render();}
async function leer(rep){const t=++turno;$('contenido').hidden=true;data=null;const {data:d,error}=await client.rpc('dalbu_seed_historico_leer',{p_repeticion:Number(rep)});if(t!==turno)return;if(error||!valido(d)){limpiar('El registro no está disponible o no tenés permiso.');return;}
 data=d;$('nombre').textContent=d.nombre;$('titulo').textContent=d.titulo;$('totales').textContent='180 unidades · 4 estadios · 3 tratamientos · 24 rondas · 4.320 registros';
 opciones($('estadio'),fases.map(x=>[x,x]));opciones($('ronda'),horas.map((h,i)=>[i,(i+1)+' · '+h+' h']));tratamientos();$('estado').textContent='Acceso de administrador · Registro inmutable';$('contenido').hidden=false;}
async function inicio(){if(!client){limpiar('Ingresá como administrador desde DalbuTrack.');return;}const t=++turno;const {data:list,error}=await client.rpc('dalbu_seed_historico_listar');if(t!==turno)return;if(error||!Array.isArray(list)||!list.length){limpiar('No hay registros históricos disponibles para esta cuenta.');return;}opciones($('rep'),list.map(x=>[x.repeticion,'Repetición '+x.repeticion]));await leer($('rep').value);}
$('rep').onchange=()=>leer($('rep').value);$('estadio').onchange=tratamientos;$('tratamiento').onchange=$('ronda').onchange=render;
$('anterior').onclick=()=>{$('ronda').selectedIndex--;render();};$('siguiente').onclick=()=>{$('ronda').selectedIndex++;render();};
$('exportar').onclick=async()=>{const t=turno;if(!data||!client)return;const {error}=await client.rpc('dalbu_seed_historico_listar');if(t!==turno||error||!data){limpiar('El permiso de consulta ya no está disponible.');return;}
 const rows=[['repeticion','estadio','tratamiento_id','tratamiento','unidad','ronda','horas_relativas','fecha_matriz','fecha_cabecera','hora_inicio','dia_original','reloj_original','tiempo_original','tipo_original','serial_original','estado_original','fila','columna']];
 for(const g of data.matrices)g.rondas.forEach((r,i)=>[...r[6]].forEach((b,k)=>rows.push([data.repeticion,g.estadio,g.tratamiento_id,g.tratamiento,k+1,i+1,horas[i],g.fecha_matriz,g.fecha_cabecera,g.hora_inicio,r[1],r[2],r[3],r[4],r[5],b,r[0],g.col_primera+k])));
 const csv=rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='dalbuseed-historico-rep'+data.repeticion+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);};
async function revalidar(){if(!data||!client)return;const t=turno;try{const {data:list,error}=await client.rpc('dalbu_seed_historico_listar');if(t===turno&&(error||!Array.isArray(list)||!list.some(x=>x.repeticion===data?.repeticion)))limpiar('El permiso de consulta ya no está disponible.');}catch{if(t===turno)limpiar('No se pudo verificar el acceso.');}}
if(client){setInterval(revalidar,15000);window.addEventListener('online',revalidar);document.addEventListener('visibilitychange',()=>{if(!document.hidden)revalidar();});client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')limpiar('Sesión cerrada');});window.addEventListener('pagehide',()=>limpiar('Consulta cerrada'));}
inicio().catch(()=>limpiar('No se pudo verificar el acceso.'));
})();
