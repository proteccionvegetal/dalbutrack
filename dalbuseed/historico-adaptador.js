/* Proyección de solo lectura para el registro histórico. Nunca pasa por la
   normalización de ensayos vivos ni por las RPC de guardado. */
globalThis.DalbuSeedHistorico=(()=>{
 'use strict';
 const horas=[.5,2,4,6,8,10,12,14,16,18,20,22,24,30,36,42,48,54,60,66,96,120,144,168];
 const grupos=['testigo','baja','alta'],etapas=['VE','V1','V2','V3'];
 const texto=x=>x===null||typeof x==='string';
 function proyectar(raw,esperada){
  if(!raw||raw.repeticion!==esperada||typeof raw.nombre!=='string'||typeof raw.titulo!=='string'||typeof raw.fuente!=='string'||!(/^[0-9a-f]{64}$/).test(raw.sha256)||!Array.isArray(raw.matrices)||raw.matrices.length!==12)throw Error('Registro histórico inválido.');
  const data=Espomero.init(),matrices=new Map();
  data.dates={VE:'',V1:'',V2:'',V3:''};
  data.plan=Object.fromEntries(etapas.map(s=>[s,[]]));
  for(const m of raw.matrices){
   const g=grupos[m.tratamiento_id-1],s=m.estadio,key=s+'|'+g;
   if(!g||!etapas.includes(s)||matrices.has(key)||typeof m.tratamiento!=='string'||typeof m.hoja!=='string'||!Number.isInteger(m.fila_cabecera)||!Number.isInteger(m.col_primera)||![m.fecha_cabecera,m.fecha_matriz,m.hora_inicio].every(texto)||!Array.isArray(m.rondas)||m.rondas.length!==24)throw Error('Matriz histórica inválida.');
   let dia=null;
   matrices.set(key,m);
   m.rondas.forEach((r,i)=>{
    if(!Array.isArray(r)||r.length!==7||r[0]!==m.fila_cabecera+i+1||!r.slice(1,6).every(texto)||typeof r[6]!=='string'||!/^[01]{15}$/.test(r[6]))throw Error('Ronda histórica inválida.');
    const literal=r[1]?.match(/(?:D[ií]a)\s*(\d+)/i);
    if(literal)dia=Number(literal[1]);
    if(!Number.isInteger(dia)||dia<1||dia>30)throw Error('Día no documentado.');
    const h=horas[i],prev=data.plan[s][i];
    if(prev&&prev.d!==dia)throw Error('Días discordantes entre matrices.');
    data.plan[s][i]={d:dia,h};
    [...r[6]].forEach((value,j)=>{
     const reversal=i>0&&m.rondas.slice(0,i).some(prior=>prior[6][j]==='0')&&value==='1';
     const row={p:'thiodicarb',s,g,h,d:dia,n:j+1,state:value==='1'?'viva':'muerta',at:null,user:'',note:reversal?'Registro vivo después de muerte observada; se conserva sin recodificar.':'',
      original:{repeticion:raw.repeticion,tratamiento:m.tratamiento,fecha_matriz:m.fecha_matriz,fecha_cabecera:m.fecha_cabecera,hora_inicio:m.hora_inicio,dia:r[1],reloj:r[2],tiempo:r[3],tipo:r[4],serial:r[5],estado:Number(value),hoja:m.hoja,fila:r[0],columna:m.col_primera+j}};
     data.rows[Espomero.key(row)]=row;
    });
   });
  }
  if(Object.keys(data.rows).length!==4320)throw Error('Registro incompleto.');
  return {data,matrices,meta:{repeticion:raw.repeticion,nombre:raw.nombre,titulo:raw.titulo,fuente:raw.fuente,sha256:raw.sha256}};
 }
 function fecha(o){const f=o?.fecha_matriz?.slice(0,10)||'';return /^\d{4}-\d\d-\d\d$/.test(f)&&Number.isFinite(Date.parse(f+'T00:00:00Z'))?f:'';}
 function captura(r){const o=r.original;return 'Fecha matriz: '+(fecha(o)||'Sin documentar')+' · Reloj literal: '+(o.reloj||'Sin reloj');}
 function nota(r){const o=r.original;return [r.note,o.dia?'Día literal '+o.dia:'Día literal vacío','Tiempo original: '+(o.tiempo??'—'),'Cabecera: '+(o.fecha_cabecera??'—')].filter(Boolean).join(' · ');}
 const seguro=x=>{let s=String(x??'');if(/^[\s\u0000-\u001f]*[=+\-@]/.test(s)&&!/^[-+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?$/i.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 function csv(rows){
  const keys=['repeticion','tratamiento','fecha_matriz','fecha_cabecera','hora_inicio','dia','reloj','tiempo','tipo','serial','estado','hoja','fila','columna'];
  return '\ufeff'+[['Principio activo','Estado fenológico','Día','Horas desde inicio','Tratamiento','Maceta','Estado del insecto','Registró','Captura UTC','Nota','Tipo de registro',...keys.map(k=>'original_'+k)],...rows.map(r=>[Espomero.products[r.p],r.s,r.d,r.h,Espomero.groups[r.g],r.n,Espomero.states[r.state],null,null,r.note,'historico',...keys.map(k=>r.original[k])])].map(row=>row.map(seguro).join(';')).join('\r\n');
 }
 return Object.freeze({proyectar,fecha,captura,nota,csv,horas});
})();
