
(() => {
"use strict";
const m=globalThis.Espomero;
const norm=v=>String(v??"").trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ");
const columns=["Estadio","Fecha inicio","Día","Horas desde inicio","Tratamiento","Maceta","Estado del insecto","Captura UTC","Registró","Nota"];
const template=()=> "\uFEFF"+columns.join(";")+"\nVE;;1;2;Testigo;1;;;;\n";
function analizar(text){
 text=String(text).replace(/^\uFEFF/,"");if(text.length>1048576)throw Error("La planilla debe pesar menos de 1 MB.");
 const first=text.split(/\r?\n/,1)[0],sep=first.includes(";")?";":first.includes("\t")?"\t":",";
 let rows=[],row=[],field="",quoted=false,closed=false;
 const cell=()=>{row.push(field);field="";closed=false};
 const line=()=>{cell();if(row.some(x=>x.trim()))rows.push(row);row=[]};
 for(let j=0;j<text.length;j++){const c=text[j];if(quoted){if(c==='"'){if(text[j+1]==='"'){field+='"';j++;}else{quoted=false;closed=true}}else field+=c}
 else if(c===sep)cell();else if(c==="\r"||c==="\n"){if(c==="\r"&&text[j+1]==="\n")j++;line()}
 else if(c==='"'&&!field&&!closed)quoted=true;else{if(closed||c==='"')throw Error("Comillas inválidas.");field+=c;}}
 if(quoted)throw Error("Comillas sin cerrar.");if(row.length||field||closed)line();
 if(rows.length<2||rows.length>8001||rows.some(r=>r.length!==rows[0].length))throw Error("Planilla vacía, demasiado extensa o con columnas desiguales.");
 const titulos=rows.shift(),headers=titulos.map(norm);
 const alias={s:["estadio","estado fenologico"],date:["fecha inicio","inicio estadio","fecha de inicio"],d:["dia"],h:["horas desde inicio","horas","hora relativa"],g:["tratamiento"],n:["maceta"],state:["estado del insecto","estado"],at:["captura utc","fecha registro utc"],user:["registro","registrado por"],note:["nota","observacion"],p:["principio activo","curasemillas","producto"]};
 const index=Object.fromEntries(Object.entries(alias).map(([k,a])=>[k,headers.findIndex(x=>a.includes(x))]));
 return {titulos,rows,index,alias};
}
function asociar(source,index=source.index,excel=null){
 const {rows,alias}=source;
 const used=Object.values(index).filter(i=>i>=0);
 if(new Set(used).size!==used.length)throw Error("Una columna no puede representar dos campos.");
 for(const k of ["s","d","h","g","n","state"])if(index[k]<0)throw Error("Falta la columna "+alias[k][0]+".");
 return rows.map((r,j)=>Object.fromEntries(Object.entries(index).map(([k,i])=>{
  let value=i<0?"":r[i].trim();
  if(excel&&value&&(k==="date"||k==="at")&&excel.numeros[j]?.[i]!=null){
    try{value=excel.convertir(excel.numeros[j][i],k==="at")}catch(e){throw Error("Fila "+(j+1)+": "+e.message)}
  }
  return [k,value];
 })));
}
function leer(text){
 const source=analizar(text);
 if(new Set(source.titulos.map(norm)).size!==source.titulos.length)throw Error("Encabezados repetidos.");
 return asociar(source);
}
const resolver=(v,map)=>Object.keys(map).find(k=>norm(k)===norm(v)||norm(map[k])===norm(v));
const entero=(v,min,max)=>{const s=String(v??"").trim();return /^\d+$/.test(s)&&Number(s)>=min&&Number(s)<=max?Number(s):null;};
function fechaValida(v){const raw=String(v??"").trim().replace(" ","T");if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(raw))return "";const d=new Date(raw+":00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,16)===raw?raw:"";}
function validar({producto,fechas={},filas,soloRondas=false,creado=new Date().toISOString()}){
 if(!Object.hasOwn(m.products,producto)||!Array.isArray(filas)||!filas.length||filas.length>8000)throw Error("Elegí un curasemillas y cargá de 1 a 8000 lecturas.");
 const base=m.init(),dates=base.dates,plan=base.plan,rows=base.rows,imp=Object.fromEntries(m.stages.map(s=>[s,new Map()]));
 let sinHora=0;
 for(const s of m.stages)if(fechas[s]){dates[s]=fechaValida(fechas[s]);if(!dates[s])throw Error("Fecha inválida: "+s);}
 for(const [i,f] of filas.entries()){
  const pref="Fila "+(i+1)+": ",s=String(f.s??"").trim().toUpperCase(),d=entero(f.d,1,30),h=entero(f.h,0,720),n=entero(f.n,1,15),g=resolver(f.g,m.groups),state=resolver(f.state,m.states);
  const invalid=[!m.stages.includes(s)&&"estadio",d===null&&"día (1–30)",h===null&&"horas (0–720)",n===null&&"maceta (1–15)",!g&&"tratamiento",!state&&"estado"].filter(Boolean);
  if(invalid.length)throw Error(pref+"revisá "+invalid.join(", ")+".");
  if(f.p&&resolver(f.p,m.products)!==producto)throw Error(pref+"pertenece a otro curasemillas.");
  if(f.date){const start=fechaValida(f.date);if(!start||dates[s]&&dates[s]!==start)throw Error(pref+"inicio distinto o inválido.");dates[s]=start;}
  let at=String(f.at??"").trim(),note=String(f.note??"").trim();const user=String(f.user??"").trim();
  if(!at){at=creado;sinHora++;note+=(note?" · ":"")+"Importado: hora original no informada.";}
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/.test(at)||!Number.isFinite(Date.parse(at)))throw Error(pref+"Captura UTC debe ser ISO y terminar en Z.");
  const canon=new Date(at).toISOString(),normalized=at.replace(/(?:\.(\d{1,3}))?Z$/,(_,ms)=>"."+(ms||"").padEnd(3,"0")+"Z");if(canon!==normalized)throw Error(pref+"Captura UTC no válida.");at=canon;if(user.length>60||note.length>220)throw Error(pref+"nombre o nota demasiado largos.");
  const r=m.makeRow({p:producto,s,h,d,g,n},state,user,note,at),key=m.key(r);
  if(Object.hasOwn(rows,key))throw Error(pref+"lectura duplicada.");rows[key]=r;
  if(imp[s].has(h)&&imp[s].get(h).d!==d)throw Error(pref+"la misma ronda tiene dos días.");
  imp[s].set(h,{d,h});
 }
 if(!dates.VE)throw Error("Fijá primero el inicio de VE.");
 for(const s of m.stages){if(!imp[s].size)continue;if(!dates[s])throw Error("Falta inicio de "+s+".");const a=new Map(soloRondas?[]:plan[s].map(r=>[r.h,r]));for(const [h,r] of imp[s])a.set(h,r);if(a.size>240)throw Error("Demasiadas rondas.");plan[s]=[...a.values()].sort((a,b)=>a.h-b.h);}
 const deaths=m.firstDeaths(rows);for(const [i,r] of Object.values(rows).entries())if(m.retired(deaths,r))throw Error("Fila "+(i+1)+": lectura posterior a una muerte confirmada.");
 return {estado:base,total:Object.keys(rows).length,sinHora,porEstadio:Object.fromEntries(m.stages.map(s=>[s,Object.values(rows).filter(r=>r.s===s).length]))};
}
globalThis.DalbuImportar=Object.freeze({leer,analizar,asociar,validar,template,fechaValida,resolver});
})();
