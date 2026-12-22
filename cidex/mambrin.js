/* MambrinCidex — consulta y reproducción, sin escritura ni persistencia de datos. */
(() => {
 "use strict";
 const $=id=>document.getElementById(id);
 const expectedTimes=[30,60,120,180,1440,2880,4320,10080];
 const labelTime=minutes=>minutes<60?minutes+" min":minutes<1440?minutes+" min":minutes<10080?minutes/60+" h":"7 días";
 const str=(s,max=256)=>typeof s==="string"&&s.trim().length>0&&s.length<=max&&!/[\u0000-\u001f\u007f]/.test(s);
 const int=n=>Number.isSafeInteger(n);
 const number=n=>typeof n==="number"&&Number.isFinite(n);
 const validSha=s=>typeof s==="string"&&/^[a-f0-9]{64}$/i.test(s);
 const metaOK=m=>m&&int(m.repeticion)&&m.repeticion>=1&&str(m.nombre)&&str(m.fuente,512)&&validSha(m.sha256);
 function validList(value){
  if(!Array.isArray(value)||!value.every(m=>metaOK(m)&&int(m.cantidad)&&m.cantidad===320))return null;
  if(new Set(value.map(x=>x.repeticion)).size!==value.length)return null;
  return value.map(({repeticion,nombre,fuente,sha256,cantidad})=>({repeticion,nombre,fuente,sha256,cantidad})).sort((a,b)=>a.repeticion-b.repeticion);
 }
 function normalize(data,listed){
  if(!metaOK(data)||data.repeticion!==listed.repeticion||data.sha256!==listed.sha256||data.nombre!==listed.nombre||data.fuente!==listed.fuente)return null;
  if(!Array.isArray(data.registros)||data.registros.length!==320)return null;
  const groups=new Map(), keys=new Set(), rowPerUnit=new Map(), labelPerTime=new Map(), original=[];
  for(const x of data.registros){
   if(!x||!int(x.tratamiento_id)||x.tratamiento_id<1||x.tratamiento_id>8||!str(x.tratamiento,160)||!int(x.unidad)||x.unidad<1||x.unidad>5||!expectedTimes.includes(x.tiempo_min)||!str(x.tiempo,160)||!int(x.vivos)||x.vivos<0||!int(x.muertos)||x.muertos<0||!int(x.total_archivo)||x.total_archivo<0||!number(x.control_pct_archivo)||x.control_pct_archivo<0||x.control_pct_archivo>100||!int(x.fila_origen)||x.fila_origen<1||!(x.reloj_archivo===null||str(x.reloj_archivo,400))||!(x.alerta===null||str(x.alerta,400)))return null;
   const adjusted=x.total_analitico!==null;
   if(adjusted?(!int(x.total_analitico)||x.total_analitico<=0||x.total_analitico!==x.vivos+x.muertos||!str(x.motivo_ajuste,1000)):x.motivo_ajuste!==null)return null;
   const key=[x.tiempo_min,x.tratamiento_id,x.unidad].join("/");
   if(keys.has(key))return null;keys.add(key);
   const unit=[x.tratamiento_id,x.unidad].join("/");
   if(rowPerUnit.has(unit)&&rowPerUnit.get(unit)!==x.fila_origen)return null;rowPerUnit.set(unit,x.fila_origen);
   if(labelPerTime.has(x.tiempo_min)&&labelPerTime.get(x.tiempo_min)!==x.tiempo)return null;labelPerTime.set(x.tiempo_min,x.tiempo);
   const group=groups.get(x.tratamiento_id);
   if(group&&group.tratamiento!==x.tratamiento)return null;
   groups.set(x.tratamiento_id,{id:x.tratamiento_id,tratamiento:x.tratamiento});
   original.push({tratamiento_id:x.tratamiento_id,tratamiento:x.tratamiento,unidad:x.unidad,tiempo_min:x.tiempo_min,tiempo:x.tiempo,vivos:x.vivos,muertos:x.muertos,total_archivo:x.total_archivo,control_pct_archivo:x.control_pct_archivo,fila_origen:x.fila_origen,reloj_archivo:x.reloj_archivo,alerta:x.alerta,total_analitico:x.total_analitico,motivo_ajuste:x.motivo_ajuste});
  }
  if(groups.size!==8||rowPerUnit.size!==40||new Set(rowPerUnit.values()).size!==40)return null;
  const treatments=[...groups.values()].sort((a,b)=>a.id-b.id);
  for(const t of treatments)for(const time of expectedTimes)for(let u=1;u<=5;u++)if(!keys.has([time,t.id,u].join("/")))return null;
  const sorted=original.slice().sort((a,b)=>a.tiempo_min-b.tiempo_min||a.tratamiento_id-b.tratamiento_id||a.unidad-b.unidad);
  const rounds=expectedTimes.map(minutes=>({minutes,label:labelTime(minutes),rawLabel:sorted.find(r=>r.tiempo_min===minutes).tiempo}));
  const prev=new Map();
  const readings=sorted.map((r,i)=>{
   const unitKey=[r.tratamiento_id,r.unidad].join("/"), before=prev.get(unitKey)||null;prev.set(unitKey,r);
   const flags=[];
   if(r.alerta&&r.total_analitico===null)flags.push(r.alerta);
   // The derived checks are annotations only: the raw register remains unchanged.
   if(r.total_analitico===null&&r.vivos+r.muertos!==5)flags.push("La suma observada no coincide con los cinco insectos nominales.");
   if(r.total_analitico===null&&r.total_archivo!==r.vivos+r.muertos)flags.push("El total anotado no coincide con la suma de vivos y muertos.");
   if(before&&r.muertos<before.muertos)flags.push("Los muertos anotados disminuyen respecto de la lectura anterior.");
   return {...r,seq:i+1,key:[r.tiempo_min,r.tratamiento_id,r.unidad].join("/"),round:expectedTimes.indexOf(r.tiempo_min)+1,flags:[...new Set(flags)],before};
  });
  return {metadata:{repeticion:data.repeticion,nombre:data.nombre,fuente:data.fuente,sha256:data.sha256,cantidad:320},raw:original,readings,treatments,rounds,lookup:new Map(readings.map((r,i)=>[r.key,i]))};
 }
 // Do not instantiate a client, read tokens, fall back to storage, or use a standalone login.
 const bridge=()=>{try{return parent!==window?parent.dalbuSesionParaModulo?.(window)||null:null;}catch{return null;}};
 let client=null,allowed=[],dataset=null,index=0,completed=new Set(),epoch=0,loading=false,checking=false,activeView="capture",playing=false,timer=null,playStarted=false,rHandle=null,previousRep=null,disposed=false;
 const visible=()=>document.visibilityState!=="hidden";
 const current=()=>dataset?.readings[index]||null;
 const same=(c,turn)=>!disposed&&turn===epoch&&client===c&&bridge()===c;
 const fmt=n=>n==null?"No consignado":String(n);
 const pct=n=>number(n)?String(n).replace(".",",")+" %":"No consignado";
 const analyticPct=r=>r.total_analitico===null?null:Math.round(10000*r.muertos/r.total_analitico)/100;
 const adjustedNote=r=>"Ajuste confirmado: "+r.total_analitico+" insectos, mortalidad "+pct(analyticPct(r))+"; Excel original total "+r.total_archivo+"/control "+pct(r.control_pct_archivo)+". "+r.motivo_ajuste+(r.alerta?" · Nota original: "+r.alerta:"");
 function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
 function btn(pressed,fn,cls=""){const b=el("button",null,cls);b.type="button";b.setAttribute("aria-pressed",String(pressed));b.onclick=fn;return b;}
 function showAccess(message,retry=false){$("access-state").hidden=false;$("private-content").hidden=true;$("access-message").textContent=message;$("retry-access").hidden=!retry;}
 function cleanupR(){try{rHandle?.destroy?.();}catch{}rHandle=null;$("mambrin-analisis").replaceChildren();}
 function stop(){if(timer!==null){clearTimeout(timer);timer=null;}playing=false;$("pause").disabled=true;$("play").disabled=!dataset;updatePlay();}
 function updatePlay(){
  if(!dataset)return;
  $("pause").disabled=!playing;$("play").disabled=playing;
  $("play").textContent=playStarted&&completed.size<dataset.readings.length?"Continuar reproducción":completed.size===dataset.readings.length?"Reproducir de nuevo":"Reproducir todas";
 }
 function clearRecords(){
  stop();cleanupR();dataset=null;index=0;completed.clear();playStarted=false;activeView="capture";
  for(const id of ["round-choices","treatment-choices","unit-choices","record-flags","previous","source","table-body","audit-list"])$(id).replaceChildren();
  for(const id of ["record-id","record-treatment","record-time","alive","dead","total","pct","sum","round-hint","record-status","table-meta","audit-summary","source-hash","play-status","design-summary","repetition-meta","progress-text"])$(id).textContent="";
  $("record-flags").hidden=true;$("all-progress").value=0;$("mambrin-title").textContent="Tesis · Registro protegido";
  for(const id of ["filter-round","filter-treatment","filter-rep"])$(id).replaceChildren(new Option("Todas / todos","0"));
  $("filter-issues").checked=false;$("private-content").hidden=true;
 }
 function deny(message,retry=true){
  epoch++;loading=false;checking=false;clearRecords();allowed=[];client=null;$("repetition-select").replaceChildren();showAccess(message,retry);
 }
 function metadataMatches(meta,item){return !!item&&item.repeticion===meta.repeticion&&item.sha256===meta.sha256&&item.nombre===meta.nombre&&item.fuente===meta.fuente;}
 function renderList(repetition){
  $("repetition-select").replaceChildren(...allowed.map(a=>new Option("Repetición "+a.repeticion+" · "+a.nombre,String(a.repeticion))));
  if(repetition!=null)$("repetition-select").value=String(repetition);
 }
 async function start(){
  if(disposed||loading||!visible())return;
  const c=bridge();if(!c){deny("Entrá desde DalbuTrack con una cuenta autorizada.");return;}
  const turn=++epoch;loading=true;clearRecords();client=c;allowed=[];$("repetition-select").replaceChildren();showAccess("Verificando permiso de consulta…");
  try{
   const result=await c.rpc("dalbu_mambrin_listar");
   if(turn!==epoch)return;
   if(!same(c,turn)){deny("La sesión cambió. Volvé a comprobar el acceso.");return;}
   const list=result?.error?null:validList(result?.data);if(!list){deny("No se pudo confirmar el permiso de consulta de la tesis.");return;}
   if(!list.length){deny("No tenés repeticiones autorizadas para esta tesis.");return;}
   allowed=list;const chosen=list.find(x=>x.repeticion===previousRep)||list[0];renderList(chosen.repeticion);loading=false;await load(chosen.repeticion);
  }catch{if(turn===epoch)deny("No se pudo comprobar el acceso. Intentá de nuevo.");}
  finally{if(turn===epoch)loading=false;}
 }
 async function load(repetition){
  if(disposed||loading||!visible())return;
  const c=bridge(), item=allowed.find(a=>a.repeticion===repetition);
  if(!c||client!==c||!item){deny("La sesión o el permiso de consulta ya no está vigente.");return;}
  const turn=++epoch;loading=true;checking=false;clearRecords();showAccess("Cargando la repetición autorizada…");renderList(repetition);
  try{
   const result=await c.rpc("dalbu_mambrin_leer",{p_repeticion:repetition});
   if(turn!==epoch)return;
   if(!same(c,turn)){deny("La sesión cambió durante la consulta.");return;}
   if(result?.error){deny("No se pudo acceder a esta repetición. Verificá los permisos.");return;}
   const model=normalize(result?.data,item);
   if(!model){deny("Los datos recibidos no pueden verificarse. Volvé a intentar la consulta.");return;}
   dataset=model;index=0;completed=new Set();previousRep=repetition;
   $("mambrin-title").textContent=model.metadata.nombre;
   $("repetition-meta").textContent=model.metadata.fuente+" · "+model.readings.length+" lecturas";
   $("design-summary").textContent=model.treatments.length+" tratamientos · 5 unidades · "+model.rounds.length+" tiempos";
   $("all-progress").max=model.readings.length;
   $("access-state").hidden=true;$("private-content").hidden=false;
   setupFilters();go("capture");render();
  }catch{if(turn===epoch)deny("No se pudo consultar el registro. Intentá de nuevo.");}
  finally{if(turn===epoch)loading=false;}
 }
 async function recheck(){
  if(disposed||!visible()||loading||checking)return;
  if(!dataset)return;
  const c=bridge();if(!c||client!==c){deny("La sesión terminó. Volvé a comprobar el acceso.");return;}
  checking=true;const turn=epoch,meta=dataset.metadata;
  try{
   const result=await c.rpc("dalbu_mambrin_listar");
   if(turn!==epoch)return;
   if(!same(c,turn)){deny("La sesión cambió. Se cerró la consulta.");return;}
   const list=result?.error?null:validList(result?.data);
   if(!list||!metadataMatches(meta,list.find(x=>x.repeticion===meta.repeticion))){deny("El permiso de consulta cambió o no se pudo verificar. Se cerró el registro.");return;}
   allowed=list;renderList(meta.repeticion);
  }catch{if(turn===epoch)deny("No se pudo volver a confirmar el permiso de consulta.");}
  finally{if(turn===epoch)checking=false;}
 }
 function guard(){if(!dataset||!client||client!==bridge()){if(dataset)deny("La sesión terminó. Se cerró el registro.");return false;}return true;}
 function seek(n){if(!guard()||!int(n)||n<0||n>=dataset.readings.length)return false;index=n;return true;}
 function select(time,treatment,unit){
  if(!guard())return;stop();playStarted=false;
  const n=dataset.lookup.get([time,treatment,unit].join("/"));if(n!==undefined)index=n;render();
 }
 function mark(){const r=current();if(r)completed.add(r.key);return r;}
 function status(r){return !!r&&completed.has(r.key);}
 function go(view){
  if(!guard()||!["capture","sheet","audit","analysis"].includes(view))return;
  activeView=view;
  document.querySelectorAll("[data-view]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.view===view)));
  for(const id of ["capture","sheet","audit"])$(id).hidden=id!==view;$("mambrin-analysis-view").hidden=view!=="analysis";
  if(view==="sheet")renderTable();if(view==="audit")renderAudit();if(view==="analysis")mountR();
 }
 function mountR(){
  if(!guard()||rHandle)return;
  const panel=$("mambrin-analisis");
  if(!window.MambrinR?.mount){panel.textContent="No se pudo iniciar el módulo R de esta repetición.";return;}
  try{rHandle=window.MambrinR.mount(panel,{registros:dataset.raw.map(x=>({...x})),repeticion:dataset.metadata.repeticion,metadata:{...dataset.metadata}});}
  catch{cleanupR();panel.textContent="No se pudo abrir el módulo de análisis.";}
 }
 function renderChoices(){
  const x=current(),r=dataset.rounds[x.round-1];
  $("round-choices").replaceChildren(...dataset.rounds.map(t=>{
   const b=btn(t.minutes===x.tiempo_min,()=>select(t.minutes,x.tratamiento_id,x.unidad));
   b.append(el("span",t.rawLabel,"choice-label"),el("span",dataset.readings.filter(z=>z.tiempo_min===t.minutes&&status(z)).length+"/40","choice-status"));return b;
  }));
  $("round-hint").textContent="Tiempo anotado: "+r.rawLabel+(x.reloj_archivo?" · Hora anotada: "+x.reloj_archivo:" · Sin hora anotada");
  $("treatment-choices").replaceChildren(...dataset.treatments.map(t=>{const b=btn(t.id===x.tratamiento_id,()=>select(x.tiempo_min,t.id,x.unidad));b.append(el("span","T"+t.id,"tr-id"),el("span",t.tratamiento,"choice-label"));return b;}));
  $("unit-choices").replaceChildren(...Array.from({length:5},(_,i)=>i+1).map(u=>{const candidate=dataset.readings[dataset.lookup.get([x.tiempo_min,x.tratamiento_id,u].join("/"))],b=btn(u===x.unidad,()=>select(x.tiempo_min,x.tratamiento_id,u));b.append(el("span","U"+u,"unit-num"),el("span",status(candidate)?"✓ Reproducida":"Pendiente","choice-status"));return b;}));
 }
 const rid=r=>"T"+r.tratamiento_id+" · U"+r.unidad+" · L"+r.round;
 function renderReading(){
  const x=current();
  $("record-id").textContent=rid(x);$("record-treatment").textContent=x.tratamiento+" · unidad "+x.unidad;
  $("record-time").textContent="Lectura "+x.round+" de "+dataset.rounds.length+" · "+x.tiempo+(x.reloj_archivo?" · Hora anotada "+x.reloj_archivo:"")+" · registro "+x.seq+" de "+dataset.readings.length;
  $("alive").textContent=fmt(x.vivos);$("dead").textContent=fmt(x.muertos);$("total").textContent=fmt(x.total_archivo);$("pct").textContent=pct(x.control_pct_archivo);$("sum").textContent=fmt(x.vivos+x.muertos);
  const box=$("record-flags");box.replaceChildren();box.hidden=!x.flags.length&&x.total_analitico===null;if(x.total_analitico!==null){box.append(el("strong","Ajuste confirmado"),el("p",adjustedNote(x)));}if(x.flags.length){box.append(el("strong","Registro a revisar · valores originales conservados"));const ul=el("ul");for(const f of x.flags)ul.append(el("li",f));box.append(ul);}
  const p=x.before;
  $("previous").replaceChildren(el("strong","Lectura anterior: "),document.createTextNode(p?p.tiempo+" · "+p.vivos+" vivos, "+p.muertos+" muertos · total anotado "+p.total_archivo:"No hay lectura anterior en esta repetición."));
  $("source").replaceChildren(el("strong","Fuente: "),document.createTextNode(dataset.metadata.fuente+" · fila "+x.fila_origen));
  $("prev").disabled=index===0;$("next").disabled=index===dataset.readings.length-1;
  $("save").textContent=status(x)?"Reproducida ✓":"Registrar reproducción";$("record-status").textContent=status(x)?"Marcada sólo en la reproducción; no altera el registro real.":"Lista para reproducir, sin escritura de datos.";
 }
 function render(){if(!guard())return;renderChoices();renderReading();$("all-progress").value=completed.size;$("progress-text").textContent=completed.size+" / "+dataset.readings.length;updatePlay();if(activeView==="sheet")renderTable();}
 function autoStep(){
  if(!playing||!guard())return;
  const r=mark(),last=index===dataset.readings.length-1;if(!last)index++;render();
  $("play-status").textContent="Reproducida "+r.seq+" / "+dataset.readings.length+" · "+r.tiempo+" · "+r.tratamiento+" U"+r.unidad+(r.flags.length?" · Con alerta":"");
  if(last){stop();$("play-status").textContent="Reproducción terminada: "+completed.size+" / "+dataset.readings.length+". El registro real no cambió.";return;}
  timer=setTimeout(autoStep,Number($("speed").value));
 }
 $("play").onclick=()=>{if(!guard())return;if(!playStarted||completed.size===dataset.readings.length){index=0;completed.clear();playStarted=true;}go("capture");playing=true;updatePlay();autoStep();};
 $("pause").onclick=()=>{if(!guard())return;stop();$("play-status").textContent="Reproducción en pausa. "+completed.size+" lecturas marcadas."};
 $("reset").onclick=()=>{if(!guard())return;stop();index=0;completed.clear();playStarted=false;render();$("play-status").textContent="Reproducción reiniciada; registro real intacto."};
 $("prev").onclick=()=>{if(!guard())return;stop();playStarted=false;seek(index-1);render()};$("next").onclick=()=>{if(!guard())return;stop();playStarted=false;seek(index+1);render()};
 $("save").onclick=()=>{if(!guard())return;stop();playStarted=false;const r=mark();seek(index+1);render();$("play-status").textContent="Marcada en reproducción: "+rid(r)+"."};
 function setupFilters(){
  $("filter-round").replaceChildren(new Option("Todos","0"),...dataset.rounds.map(t=>new Option(t.rawLabel,String(t.minutes))));
  $("filter-treatment").replaceChildren(new Option("Todos","0"),...dataset.treatments.map(t=>new Option(t.tratamiento,String(t.id))));
  $("filter-rep").replaceChildren(new Option("Todas","0"),...Array.from({length:5},(_,i)=>new Option("U"+(i+1),String(i+1))));
 }
 for(const id of ["filter-round","filter-treatment","filter-rep","filter-issues"])$(id).addEventListener("change",renderTable);
 function renderTable(){
  if(!guard())return;
  const t=Number($("filter-round").value),g=Number($("filter-treatment").value),u=Number($("filter-rep").value),issues=$("filter-issues").checked;
  const filtered=dataset.readings.filter(x=>(!t||x.tiempo_min===t)&&(!g||x.tratamiento_id===g)&&(!u||x.unidad===u)&&(!issues||x.flags.length));
  const frag=document.createDocumentFragment();
  for(const r of filtered){const tr=el("tr",null,r.flags.length?"issue":"");const vals=[r.tiempo,r.tratamiento,"U"+r.unidad,r.vivos,r.muertos,r.total_archivo,pct(r.control_pct_archivo),r.vivos+r.muertos,r.total_analitico===null?"—":r.total_analitico,r.total_analitico===null?"—":pct(analyticPct(r)),"Fila "+r.fila_origen,r.flags.length?"Revisar":r.total_analitico!==null?"Ajuste confirmado":"—"];
   vals.forEach((v,i)=>tr.append(el("td",String(v),i>=3&&i<=9?"num":i===10?"source":"")));
   const td=el("td"),b=el("button",status(r)?"✓ Ver":"Ver");b.type="button";b.onclick=()=>{select(r.tiempo_min,r.tratamiento_id,r.unidad);go("capture");};td.append(b);tr.append(td);frag.append(tr);}
  $("table-body").replaceChildren(frag);$("table-meta").textContent=filtered.length+" / "+dataset.readings.length+" lecturas · "+filtered.filter(x=>x.flags.length).length+" con alertas.";
 }
 function renderAudit(){
  if(!guard())return;const bad=dataset.readings.filter(r=>r.flags.length||r.total_analitico!==null),pending=bad.filter(r=>r.flags.length).length,confirmed=bad.filter(r=>r.total_analitico!==null).length;
  $("audit-summary").textContent=bad.length?pending+" lecturas a revisar · "+confirmed+" ajustes confirmados. Se conservan sus valores originales.":"No se registran alertas en las lecturas disponibles.";
  $("audit-list").replaceChildren(...bad.map(r=>{const box=el("article",null,"audit-item");box.append(el("h3",r.tratamiento+" · U"+r.unidad+" · "+r.tiempo));if(r.total_analitico!==null)box.append(el("p",adjustedNote(r)));for(const f of r.flags)box.append(el("p",f));box.append(el("p",r.vivos+" vivos · "+r.muertos+" muertos · total "+r.total_archivo+" · control "+pct(r.control_pct_archivo)),el("p","Fila de origen "+r.fila_origen));const b=el("button","Ver lectura");b.type="button";b.onclick=()=>{select(r.tiempo_min,r.tratamiento_id,r.unidad);go("capture");};box.append(b);return box;}));
  $("source-hash").textContent="Fuente: "+dataset.metadata.fuente+" · SHA-256 "+dataset.metadata.sha256;
 }
 function download(name,body,type){if(!guard())return;const url=URL.createObjectURL(new Blob([body],{type}));const a=el("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),500);}
 function csvEscape(v){if(v==null)return "";let s=String(v);if(typeof v==="string"&&/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
 $("download-csv").onclick=()=>{if(!guard())return;const cols=["tratamiento_id","tratamiento","unidad","tiempo_min","tiempo","vivos","muertos","total_archivo","control_pct_archivo","fila_origen","reloj_archivo","alerta","total_analitico","motivo_ajuste","mortalidad_analitica_pct"];const csv="\ufeff"+[cols,...dataset.raw.map(r=>cols.map(k=>k==="mortalidad_analitica_pct"?analyticPct(r):r[k]))].map(row=>row.map(csvEscape).join(";")).join("\r\n")+"\r\n";download("MambrinCidex-Repeticion-"+dataset.metadata.repeticion+".csv",csv,"text/csv;charset=utf-8");};
 $("download-json").onclick=()=>{if(!guard())return;download("MambrinCidex-Repeticion-"+dataset.metadata.repeticion+".json",JSON.stringify({...dataset.metadata,registros:dataset.raw.map(r=>({...r,mortalidad_analitica_pct:analyticPct(r)}))},null,2),"application/json;charset=utf-8");};
 $("repetition-select").onchange=()=>void load(Number($("repetition-select").value));
 for(const b of document.querySelectorAll("[data-view],[data-go]"))b.onclick=()=>go(b.dataset.view||b.dataset.go);
 $("retry-access").onclick=()=>void start();
 $("mambrin-volver").onclick=()=>{stop();try{if(parent!==window&&typeof parent.dalbuCambiarCidexTesis==="function")parent.dalbuCambiarCidexTesis(window,false);}catch{}};
 document.addEventListener("visibilitychange",()=>{if(!visible()){epoch++;loading=false;checking=false;clearRecords();allowed=[];client=null;$("repetition-select").replaceChildren();showAccess("La consulta se pausó. Se volverá a verificar el acceso.");}else void start();});
 addEventListener("offline",()=>deny("Sin conexión. Se cerró la consulta para proteger el registro."));
 addEventListener("online",()=>void start());
 const heartbeat=setInterval(()=>{if(!visible())return;if(dataset&&bridge()!==client){deny("La sesión terminó. Se cerró el registro.");return;}void recheck();},15000);
 addEventListener("pagehide",()=>{disposed=true;clearInterval(heartbeat);epoch++;clearRecords();allowed=[];client=null;});
 void start();
})();
