(() => {
"use strict";
const stages=["VE","V1","V2","V3"], format=new Intl.DateTimeFormat("es-AR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZone:"UTC"});
const stamp=v=>v?Date.parse(v+":00Z"):NaN;
const dia=t=>new Date(t).toISOString().slice(0,10);
const label=(t,full=false)=>{if(!Number.isFinite(t))return "Sin fijar";const d=new Date(t),p=n=>String(n).padStart(2,"0");return p(d.getUTCDate())+"/"+p(d.getUTCMonth()+1)+(full?"/"+d.getUTCFullYear():"")+", "+p(d.getUTCHours())+":"+p(d.getUTCMinutes());};
function ahoraCivil(){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Argentina/Buenos_Aires",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date());
 const o=Object.fromEntries(parts.filter(x=>x.type!=="literal").map(x=>[x.type,x.value]));
 return stamp(o.year+"-"+o.month+"-"+o.day+"T"+o.hour+":"+o.minute);
}
function resumen(dates,plan,asOf=ahoraCivil()){
 const days=new Map(),rounds=[];
 const entry=(t,s)=>{const d=dia(t);if(!days.has(d))days.set(d,new Map());const map=days.get(d);if(!map.has(s))map.set(s,{s,inicio:false,fin:false,rondas:[],activo:false,transcurrido:false});return map.get(s)};
 const etapas=stages.map(s=>{
  const inicio=stamp(dates[s]);const rs=(plan[s]||[]).filter(x=>Number.isFinite(x.h)&&x.h>=0).sort((a,b)=>a.h-b.h);
  const fin=Number.isFinite(inicio)&&rs.length?inicio+rs.at(-1).h*3600000:NaN;
  if(Number.isFinite(inicio)){
   entry(inicio,s).inicio=true;
   for(const r of rs){const t=inicio+3600000*r.h;const row={s,...r,t};rounds.push(row);entry(t,s).rondas.push(row);}
   if(Number.isFinite(fin)){
    entry(fin,s).fin=true;
    const first=Date.parse(dia(inicio)+"T00:00:00Z"),last=Date.parse(dia(fin)+"T00:00:00Z");
    for(let t=first;t<=last;t+=86400000){const x=entry(t,s);x.activo=true;x.transcurrido=asOf>=Math.min(t+86400000,fin);}
   }

  }
  return {s,inicio,fin,progreso:Number.isFinite(fin)?(fin===inicio?(asOf>=fin?100:0):Math.max(0,Math.min(100,Math.floor(100*(asOf-inicio)/(fin-inicio))))):0};
 });
 const fin=etapas.every(x=>Number.isFinite(x.fin))?Math.max(...etapas.map(x=>x.fin)):NaN;
 rounds.sort((a,b)=>a.t-b.t||stages.indexOf(a.s)-stages.indexOf(b.s));
 return {etapas,days,rounds,fin};
}
function filtrar(day,filtro){return filtro==="todos"?day:new Map(day?.has(filtro)?[[filtro,day.get(filtro)]]:[])}
function chips(day){
 const list=document.createElement("span");list.className="cal-etapas";
 for(const s of stages){const e=day?.get(s);if(!e)continue;const b=document.createElement("small");b.className="cal-etapa";b.dataset.estadio=s;b.dataset.activo=String(e.activo);b.dataset.transcurrido=String(e.transcurrido);b.textContent=s+(e.inicio?" I":"")+(e.fin?" F":"");list.append(b);}
 return list;
}
function descripcion(day){
 return stages.filter(s=>day?.has(s)).map(s=>{const e=day.get(s);return s+(e.inicio?", inicio":"")+(e.fin?", fin previsto":"")+(e.rondas.length?", "+e.rondas.length+" rondas":"")}).join("; ");
}
function detalle(node,day,abrir){
 const rows=[...(day?.values()||[])].flatMap(e=>e.rondas).sort((a,b)=>a.t-b.t||stages.indexOf(a.s)-stages.indexOf(b.s));
 node.replaceChildren(...(rows.length?rows.map(r=>{const li=document.createElement("li");li.dataset.estadio=r.s;const text=r.s+" · "+label(r.t).split(",").at(-1).trim()+" · +"+r.h+" h"+(r.lecturas?" · "+r.lecturas+" reg.":" · prevista");
   if(abrir){const b=document.createElement("button");b.type="button";b.textContent=text;b.onclick=()=>abrir(r);li.append(b);}else li.textContent=text;return li;}):[Object.assign(document.createElement("li"),{textContent:"Sin rondas programadas."})]));
}
globalThis.DalbuCalendario=Object.freeze({resumen,label,chips,descripcion,detalle,filtrar,ahoraCivil});
})();
