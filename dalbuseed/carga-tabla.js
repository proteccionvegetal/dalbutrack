(() => {
"use strict";
const estados=Object.freeze({viva_planta:"Viva en planta",debil_planta:"Viva en planta · débil",viva_fuera:"Viva fuera de planta",debil_fuera:"Viva fuera de planta · débil",muerta:"Muerta"});
const normal=s=>String(s??"").trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ");
const nombres=new Map(Object.entries(estados).flatMap(([k,v])=>[[normal(k),k],[normal(v),k],[normal(v.replace(" · "," ")),k]]));
const estado=s=>nombres.get(normal(s));
const validarLista=pendientes=>{
 if(!Array.isArray(pendientes)||!pendientes.length||pendientes.some(n=>!Number.isInteger(n)||n<1||n>15)||new Set(pendientes).size!==pendientes.length)throw Error("No hay macetas pendientes válidas.");
 return new Set(pendientes);
};
function validar(rows,pendientes,completo=false){
 const need=validarLista(pendientes), seen=new Set();
 if(!Array.isArray(rows))throw Error("La tabla no es válida.");
 const out=rows.map((r,i)=>{
  const raw=String(r.n??"").trim();
  if(!/^(?:[1-9]|1[0-5])$/.test(raw))throw Error("Fila "+(i+1)+": número de maceta inválido.");
  const n=Number(raw);
  if(!need.has(n))throw Error("Maceta "+n+": no está pendiente en este tratamiento.");
  if(seen.has(n))throw Error("Maceta "+n+": aparece repetida.");
  seen.add(n);
  const state=estado(r.state), note=String(r.note??"").trim();
  if(!state)throw Error("Maceta "+n+": seleccioná un estado válido.");
  if(note.length>220)throw Error("Maceta "+n+": la nota supera 220 caracteres.");
  return {n,state,note};
 });
 if(completo&&seen.size!==need.size)throw Error("Todavía faltan "+(need.size-seen.size)+" macetas pendientes.");
 return out.sort((a,b)=>a.n-b.n);
}
function separar(text,sep){
 const rows=[];let row=[],cell="",quoted=false,closed=false,started=false;
 const push=()=>{row.push(cell);cell="";closed=false;started=false};
 const next=()=>{push();if(row.some(v=>v.trim()!==""))rows.push(row);row=[]};
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){
   if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}
   else cell+=c;
  }else if(c===sep){push();}
  else if(c==="\r"||c==="\n"){if(c==="\r"&&text[i+1]==="\n")i++;next();}
  else if(c==='"'&&!started&&!closed){quoted=true;started=true;}
  else{if(closed||c==='"')throw Error("Comillas inválidas en el CSV.");cell+=c;started=true;}
 }
 if(quoted)throw Error("Comillas sin cerrar en el CSV.");
 if(cell||row.length||started)next();
 return rows;
}
function leer(text,pendientes){
 if(typeof text!=="string"||text.length>32768)throw Error("CSV demasiado grande. Usá una tabla de hasta 15 macetas.");
 text=text.replace(/^\uFEFF/,"").trim();
 const first=text.split(/\r?\n/,1)[0]??"",sep=first.includes("\t")?"\t":first.includes(";")?";":",";
 const [head,...rows]=separar(text,sep);
 if(!head||!rows.length)throw Error("El CSV debe incluir encabezados y macetas.");
 const h=head.map(normal);
 if((h.length!==2&&h.length!==3)||h[0]!=="maceta"||h[1]!=="estado"||(h.length===3&&h[2]!=="nota"))throw Error("Usá encabezados Maceta,Estado o Maceta,Estado,Nota.");
 if(rows.length>15||rows.some(r=>r.length!==h.length))throw Error("El CSV tiene demasiadas filas o columnas incorrectas.");
 return validar(rows.map(r=>({n:r[0],state:r[1],note:r[2]})),pendientes);
}
function abrir({titulo,pendientes,borradores=[],aplicar}){
 const need=validarLista(pendientes);
 if(typeof aplicar!=="function")throw Error("No hay acción de carga habilitada.");
 if(document.getElementById("seed-tabla-carga"))return;
 const mk=(tag,txt)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;return e;};
 const btn=(txt,fn)=>{const b=mk("button",txt);b.type="button";b.onclick=fn;return b};
 const dialog=mk("dialog");dialog.id="seed-tabla-carga";dialog.className="quick-notes";dialog.setAttribute("aria-labelledby","seed-tabla-titulo");
 Object.assign(dialog.style,{width:"min(32rem, calc(100vw - 1rem))",maxHeight:"88dvh",overflow:"auto",padding:".7rem"});
 const top=mk("div"),h=mk("h2","Carga por planilla");h.id="seed-tabla-titulo";top.append(h,btn("Cerrar",()=>dialog.close()));Object.assign(top.style,{display:"flex",justifyContent:"space-between",gap:".5rem",alignItems:"center"});
 const desc=mk("p",titulo||"Tratamiento actual");desc.className="muted";
 const hint=mk("p","Completá las macetas pendientes o importá un CSV. No se guardará nada hasta revisar y confirmar el tratamiento.");hint.style.fontSize=".82rem";
 const tools=mk("div");Object.assign(tools.style,{display:"flex",flexWrap:"wrap",gap:".3rem",alignItems:"center"});
 const file=mk("input");file.type="file";file.accept=".csv,.tsv,.txt,text/csv,text/plain";file.setAttribute("aria-label","Importar planilla CSV");file.style.maxWidth="100%";
 const plantilla=btn("Descargar plantilla CSV",()=>{
  const content="\uFEFFMaceta;Estado;Nota\r\n"+[...need].map(n=>n+";;").join("\r\n"),url=URL.createObjectURL(new Blob([content],{type:"text/csv;charset=utf-8"}));
  const a=mk("a");a.href=url;a.download="DalbuSeed-macetas-pendientes.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 });tools.append(plantilla,file);
 const msg=mk("p");msg.setAttribute("role","status");msg.className="notice";
 const table=mk("table");table.style.width="100%";table.style.whiteSpace="normal";
 const thead=mk("thead"),tr=mk("tr");for(const name of ["Maceta","Estado","Nota opcional"]){const th=mk("th",name);th.scope="col";tr.append(th);}thead.append(tr);table.append(thead);
 const body=mk("tbody"),inputs=new Map(),original=new Map(borradores.map(r=>[r.n,r]));
 for(const n of [...need].sort((a,b)=>a-b)){
  const row=mk("tr"),num=mk("th",n);num.scope="row";
  const stateCell=mk("td"),noteCell=mk("td"),select=mk("select"),note=mk("input");
  select.setAttribute("aria-label","Estado maceta "+n);note.setAttribute("aria-label","Nota maceta "+n);note.type="text";note.maxLength=220;note.placeholder="Opcional";note.style.width="100%";note.style.minWidth="4rem";
  select.append(new Option("Pendiente",""));for(const [key,value] of Object.entries(estados))select.append(new Option(value,key));
  if(original.has(n)){select.value=estado(original.get(n).state)||"";note.value=String(original.get(n).note??"").slice(0,220);}
  select.style.width="100%";stateCell.append(select);noteCell.append(note);row.append(num,stateCell,noteCell);body.append(row);inputs.set(n,{select,note});
 }
 table.append(body);
 const wrap=mk("div");Object.assign(wrap.style,{overflow:"auto",maxHeight:"45dvh"});wrap.append(table);
 const count=mk("p");count.setAttribute("aria-live","polite");
 const review=btn("Revisar y guardar",()=>{
  try{const rows=validar([...inputs].map(([n,{select,note}])=>({n,state:select.value,note:note.value})),pendientes,true);aplicar(rows);dialog.close();}
  catch(e){msg.textContent=e.message;}
 });review.className="main";
 function refresh(){const marked=[...inputs.values()].filter(x=>x.select.value).length;count.textContent=marked+"/"+need.size+" macetas completadas";review.disabled=marked!==need.size;}
 for(const {select} of inputs.values())select.addEventListener("change",()=>{msg.textContent="";refresh()});
 file.onchange=async()=>{
  try{
   const f=file.files?.[0];if(!f)return;
   if(f.size>32768)throw Error("El archivo debe tener menos de 32 KB.");
   const rows=leer(await f.text(),pendientes);if(!dialog.open)return;
   // Only validated rows replace local input; nothing touches server or app drafts.
   for(const r of rows){const x=inputs.get(r.n);x.select.value=r.state;x.note.value=r.note;}
   msg.textContent=rows.length+" macetas importadas. Revisá la vista previa antes de confirmar.";refresh();
  }catch(e){msg.textContent=e.message;}finally{file.value="";}
 };
 const foot=mk("div");foot.append(count,review);Object.assign(foot.style,{position:"sticky",bottom:"0",background:"var(--instrument,#281935)",padding:".3rem 0"});
 dialog.append(top,desc,hint,tools,msg,wrap,foot);document.body.append(dialog);
 dialog.addEventListener("close",()=>dialog.remove(),{once:true});refresh();dialog.showModal();
}
globalThis.DalbuCargaTabla=Object.freeze({estados,leer,validar,abrir});
})();
