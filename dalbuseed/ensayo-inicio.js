
(() => {
"use strict";
const m=globalThis.Espomero,api=globalThis.DalbuImportar;
function abrir({producto,importar,crear,alCerrar}){
 if(!Object.hasOwn(m.products,producto)||typeof crear!=="function"||document.getElementById("seed-nuevo-dialog"))return;
 const E=(tag,txt)=>{const x=document.createElement(tag);if(txt!=null)x.textContent=txt;return x;};
 const btn=(t,fn)=>{const b=E("button",t);b.type="button";b.onclick=fn;return b;};
 const dlg=E("dialog");dlg.id="seed-nuevo-dialog";dlg.className="quick-notes seed-wizard";dlg.setAttribute("aria-labelledby","seed-nuevo-titulo");
 const h=E("h2",(importar?"Cargar ensayo · ":"Nuevo ensayo · ")+m.products[producto]);h.id="seed-nuevo-titulo";
 const top=E("div");top.className="micro";const close=btn("Cerrar",()=>{if(!locked&&(!changed||confirm("¿Descartar el borrador sin crear el ensayo?")))dlg.close()});top.append(h,close);
 const nf=E("label","Nombre de la repetición"),nombre=E("input");nf.className="field";nombre.maxLength=90;nombre.placeholder="Repetición 1";nf.append(nombre);
 const msg=E("p");msg.setAttribute("role","status");
 const contenido=E("div");contenido.className="seed-wizard-body";
 const actions=E("div");actions.className="bar seed-wizard-foot";
 const guard=e=>{if(changed||locked){e.preventDefault();e.returnValue=""}};
 window.addEventListener("beforeunload",guard);
 dlg.addEventListener("close",()=>window.removeEventListener("beforeunload",guard),{once:true});
 const dates={},solo=E("input");solo.type="checkbox";let showError=()=>{},changed=false,filas=[],preview=null,locked=false,sync=()=>{};
 const invalidate=()=>{changed=true;preview=null;confirmar.disabled=true;msg.textContent="";};
 const revisar=btn("Revisar ensayo",()=>{try{if(!nombre.value.trim())throw Error("Escribí el nombre de la repetición.");sync();preview=importar?api.validar({producto,fechas:dates,filas,soloRondas:solo.checked}):{estado:null,total:0};confirmar.disabled=false;msg.textContent=importar?preview.total+" lecturas · "+m.stages.map(s=>s+": "+preview.porEstadio[s]).join(" · ")+(preview.sinHora?" · "+preview.sinHora+" sin hora original: se anotará la importación.":""):"Se creará una repetición vacía; los ensayos existentes no cambian.";}catch(e){preview=null;confirmar.disabled=true;msg.textContent=e.message;showError(e.message);}});
 const confirmar=btn(importar?"Crear y cargar ensayo":"Crear ensayo",async()=>{if(!preview||locked)return;if(!confirm("¿Crear una nueva repetición"+(importar?" con "+preview.total+" lecturas":"")+"? No se reemplazará ningún ensayo."))return;
  locked=true;nombre.disabled=contenido.inert=true;close.disabled=revisar.disabled=confirmar.disabled=true;
  try{await crear(nombre.value.trim(),producto,preview.estado);dlg.close();}catch(e){msg.textContent=e.message;locked=false;nombre.disabled=contenido.inert=false;close.disabled=revisar.disabled=confirmar.disabled=false;}
 });confirmar.disabled=true;confirmar.className="main";nombre.oninput=solo.onchange=invalidate;
 if(importar){
  const datesBox=E("div");datesBox.className="seed-import-dates";
  for(const s of m.stages){const l=E("label",s+" · Inicio"),x=E("input");x.type="datetime-local";x.dataset.estadio=s;x.onchange=()=>{dates[s]=x.value;invalidate()};l.append(x);datesBox.append(l);}
  const only=E("label","Usar solo las rondas de la planilla (si no, se conserva el calendario estándar).");only.prepend(solo);
  const tools=E("div");tools.className="bar";
  const file=E("input");file.type="file";file.accept=".xlsx,.csv,.tsv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";file.setAttribute("aria-label","Cargar planilla Excel o CSV");
  const sheet=E("select");sheet.setAttribute("aria-label","Hoja de Excel");sheet.hidden=true;let excel=null,loadId=0;
  const paste=E("textarea");paste.rows=2;paste.placeholder="Pegá una tabla CSV o TSV con encabezados";paste.setAttribute("aria-label","Pegar tabla");
  const download=btn("Plantilla CSV",()=>{const url=URL.createObjectURL(new Blob([api.template()],{type:"text/csv;charset=utf-8"})),a=E("a");a.href=url;a.download="DalbuSeed-nuevo-ensayo.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
  const fields={s:"Estadio",d:"Día",h:"Horas",g:"Tratamiento",n:"Maceta",state:"Estado",date:"Inicio",at:"Captura UTC",user:"Registró",note:"Nota",p:"Curasemillas"};
  const maps={s:Object.fromEntries(m.stages.map(s=>[s,s])),g:m.groups,state:m.states,p:m.products};
  const makeSelect=(map,v="",empty="Elegir")=>{
   const x=E("select");x.append(new Option(empty,""),...Object.entries(map).map(([k,t])=>new Option(t,k)));
   const val=api.resolver(v,map);
   if(v&&!val)x.append(new Option("Revisar · "+v,v));
   x.value=val||v||"";return x;
  };
  const importBox=E("details"),caption=E("summary","Origen y fechas"),mapping=E("details"),mapTitle=E("summary","Asociar columnas");
  importBox.open=true;mapping.hidden=true;mapping.className="seed-map";mapping.append(mapTitle);
  const rowTools=E("div");rowTools.className="seed-bulk";
  const search=E("input");search.type="search";search.placeholder="Buscar en las filas";search.setAttribute("aria-label","Buscar en la planilla");
  const byStage=makeSelect(maps.s,"","Todos los estadios"),byState=makeSelect(m.states,"","Todos los estados");
  byStage.setAttribute("aria-label","Filtrar estadio");byState.setAttribute("aria-label","Filtrar estado");
  const simple=btn("Viva / Muerta",()=>{quick=!quick;simple.setAttribute("aria-pressed",String(quick));draw()});
  simple.setAttribute("aria-pressed","false");
  const wrap=E("div");wrap.className="seed-import-tabla";wrap.tabIndex=0;wrap.setAttribute("aria-label","Lecturas en revisión");
  const table=E("table"),thead=E("thead"),tr=E("tr"),body=E("tbody");
  const all=E("input");all.type="checkbox";all.setAttribute("aria-label","Seleccionar todas las filas filtradas");
  const first=E("th");first.append(all);tr.append(first);
  const history=[],selected=new Set(),headings={},errors=new Map();
  let page=0,order="",direction=1,quick=false,filtered=[],autoDates={};
  const size=25,pager=E("span"),num=E("span");
  function remember(){
   history.push({filas:filas.slice(),dates:{...dates},autoDates:{...autoDates}});
   if(history.length>25)history.shift();
   undo.disabled=false;errors.clear();invalidate();
  }
  function setDates(next){
   for(const s of m.stages){
    dates[s]=next[s]||"";
    datesBox.querySelector('[data-estadio="'+s+'"]').value=dates[s];
   }
  }
  const undo=btn("Deshacer",()=>{
   const before=history.pop();if(!before)return;
   filas=before.filas;setDates(before.dates);autoDates=before.autoDates;
   undo.disabled=!history.length;selected.clear();errors.clear();invalidate();resetFilter();
  });undo.disabled=true;
  const batchKey=makeSelect(fields,"state");batchKey.setAttribute("aria-label","Campo para completar");
  const fieldHost=E("span");let batch;
  batchKey.onchange=()=>{
   batch=maps[batchKey.value]?makeSelect(maps[batchKey.value]):E("input");
   batch.setAttribute("aria-label","Valor para completar");fieldHost.replaceChildren(batch);
  };batchKey.onchange();
  const apply=btn("Completar",()=>{
   if(!selected.size||!batchKey.value||!batch.value.trim()){msg.textContent="Seleccioná filas, campo y valor.";return}
   remember();for(const i of selected)filas[i]={...filas[i],[batchKey.value]:batch.value.trim()};draw();
  });
  const del=btn("Quitar filas",()=>{if(!selected.size)return;remember();filas=filas.filter((_,i)=>!selected.has(i));selected.clear();draw()});
  const fill=E("details");fill.append(E("summary","Editar selección"),batchKey,fieldHost,apply,del);
  const prev=btn("Anterior",()=>{page--;draw()}),next=btn("Siguiente",()=>{page++;draw()});
  const resetFilter=()=>{page=0;byStage.value=byState.value=search.value=order="";draw()};
  const compact=E("div"),pickAll=all.cloneNode(),pickLabel=E("label"),sort=E("select");
  compact.className="seed-card-tools";
  pickLabel.append(pickAll," Todas las filtradas");
  pickAll.onchange=()=>{all.checked=pickAll.checked;all.onchange()};
  sort.setAttribute("aria-label","Orden de las filas");
  sort.add(new Option("Orden original",""));
  for(const [k,title] of Object.entries(fields)){
   sort.add(new Option(title+" ↑",k+":1"));
   sort.add(new Option(title+" ↓",k+":-1"));
  }
  sort.onchange=()=>{
   const [field,dir]=sort.value.split(":");
   order=field;direction=Number(dir)||1;page=0;draw();
  };
  compact.append(pickLabel,sort);
  function info(){
   sort.value=order?order+":"+direction:"";
   num.textContent=filtered.length+" de "+filas.length+" filas · "+selected.size+" seleccionadas";
   all.checked=filtered.length>0&&filtered.every(i=>selected.has(i));all.indeterminate=!all.checked&&filtered.some(i=>selected.has(i));
   pickAll.checked=all.checked;pickAll.indeterminate=all.indeterminate;
  }
  all.onchange=()=>{for(const i of filtered)all.checked?selected.add(i):selected.delete(i);draw()};
  for(const [key,label] of Object.entries(fields)){
   const th=E("th");th.scope="col";headings[key]=th;
   th.append(btn(label,()=>{direction=order===key?-direction:1;order=key;page=0;draw()}));tr.append(th);
  }
  tr.append(E("th","Acción"));thead.append(tr);table.append(thead,body);wrap.append(table);
  function update(i,k,v){if(filas[i][k]===v)return;remember();filas[i]={...filas[i],[k]:v}}
  function draw(){
   const term=search.value.trim().toLowerCase();
   filtered=filas.map((_,i)=>i).filter(i=>{
    const f=filas[i];
    return (!byStage.value||api.resolver(f.s,maps.s)===byStage.value)&&(!byState.value||api.resolver(f.state,m.states)===byState.value)&&
      (!term||Object.entries(f).some(([k,v])=>[v,maps[k]?.[api.resolver(v,maps[k]||{})]].join(" ").toLowerCase().includes(term)));
   });
   if(order)filtered.sort((a,b)=>direction*String(filas[a][order]??"").localeCompare(String(filas[b][order]??""),"es",{numeric:true}));
   for(const [k,th] of Object.entries(headings))th.setAttribute("aria-sort",k!==order?"none":direction===1?"ascending":"descending");
   body.replaceChildren();page=Math.max(0,Math.min(page,Math.ceil(filtered.length/size)-1));
   for(const i of filtered.slice(page*size,(page+1)*size)){
    const f=filas[i],r=E("tr"),pick=E("input"),index=E("td");
    pick.type="checkbox";pick.checked=selected.has(i);pick.setAttribute("aria-label","Seleccionar fila "+(i+1));
    pick.onchange=()=>{pick.checked?selected.add(i):selected.delete(i);r.classList.toggle("picked",pick.checked);info()};
    index.append(pick,document.createTextNode(" "+(i+1)));r.append(index);r.classList.toggle("picked",pick.checked);
    r.dataset.row=i;
    for(const [k,label] of Object.entries(fields)){
     const td=E("td"),x=maps[k]?makeSelect(maps[k],f[k]):E("input");
     td.dataset.label=label;
     if(!maps[k]){x.value=f[k]??"";if(["d","h","n"].includes(k))x.inputMode="numeric";}
     x.dataset.field=k;x.setAttribute("aria-label",k+" fila "+(i+1));x.title=label+" · fila "+(i+1);
     x.oninput=x.onchange=()=>{update(i,k,x.value);r.classList.remove("invalid");};
     td.append(x);r.append(td);
     if(k==="state"&&quick){
      x.hidden=true;td.className="quick-state";
      for(const [val,text] of [["viva","Viva"],["muerta","Muerta"]]){
       const b=btn(text,()=>{update(i,k,val);draw();body.querySelector('[data-row="'+i+'"] [data-choice="'+val+'"]')?.focus({preventScroll:true})});
       b.dataset.choice=val;b.setAttribute("aria-pressed",String(x.value===val));td.append(b);
      }
      if(!["viva","muerta"].includes(x.value))td.append(E("small",m.states[x.value]||x.value||"Sin dato"));
     }
    }
    const td=E("td");td.append(btn("Quitar",()=>{remember();filas.splice(i,1);selected.clear();draw()}));
    if(errors.has(i)){r.classList.add("invalid");td.append(E("small",errors.get(i)))}
    r.append(td);body.append(r);
   }
   info();pager.textContent=(page+1)+" / "+Math.max(1,Math.ceil(filtered.length/size));
   prev.disabled=!page;next.disabled=(page+1)*size>=filtered.length;
   wrap.hidden=!filas.length;rowTools.hidden=!filas.length;toggle.hidden=simple.hidden=pages.hidden=!filas.length;
  }
  wrap.onkeydown=e=>{
   const x=e.target,k=x.dataset.field;if(!k)return;
   const row=x.closest("tr"),down=e.key==="Enter"||e.key==="ArrowDown";
   if(!(e.key==="Enter"||e.key.startsWith("Arrow"))||x.tagName==="SELECT"&&!e.altKey&&e.key!=="Enter")return;
   if(["ArrowLeft","ArrowRight"].includes(e.key)&&!e.altKey)return;
   const target=e.key==="ArrowLeft"?x.parentElement.previousElementSibling:e.key==="ArrowRight"?x.parentElement.nextElementSibling:down&&!e.shiftKey?row.nextElementSibling:row.previousElementSibling;
   const cell=target?.querySelector(target.tagName==="TR"?'[data-field="'+k+'"]':"[data-field]");
   if(cell&&!cell.hidden){e.preventDefault();cell.focus();cell.select?.()}
  };
  dlg.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"&&wrap.contains(e.target)){e.preventDefault();undo.click()}});
  search.oninput=byStage.onchange=byState.onchange=()=>{page=0;draw()};
  function setRows(list){
   remember();filas=list;selected.clear();
   const values={...dates};
   for(const s of m.stages){
    if(autoDates[s]===values[s])delete values[s];
    const unique=[...new Set(list.filter(f=>String(f.s).toUpperCase()===s&&f.date).map(f=>api.fechaValida(f.date)))];
    if(unique.length===1&&unique[0]){autoDates[s]=unique[0];values[s]=unique[0]}else delete autoDates[s];
   }
   setDates(values);resetFilter();msg.textContent="Vista previa. Revisá fechas y lecturas.";
  }
  function parse(text,book=null){
   const src=api.analizar(text);
   const choices=Object.fromEntries(src.titulos.map((title,i)=>[String(i),title||"Columna "+(i+1)]));
   const assoc={};mapping.hidden=false;mapping.replaceChildren(mapTitle);
   for(const [k,title] of Object.entries(fields)){
    const l=E("label",title),x=makeSelect(choices,String(src.index[k]===-1?"":src.index[k]),"Sin asociar");
    x.onchange=()=>{invalidate();revisar.disabled=true};
    x.setAttribute("aria-label","Asociar "+title);l.append(x);mapping.append(l);assoc[k]=x;
   }
   const applyMap=()=>{
    const idx=Object.fromEntries(Object.entries(assoc).map(([k,x])=>[k,x.value===""?-1:Number(x.value)]));
    try{
     setRows(api.asociar(src,idx,book));mapping.open=false;revisar.disabled=false;importBox.open=!!book;
     const extra=src.titulos.filter((_,i)=>!Object.values(idx).includes(i));
     if(extra.length){importBox.open=true;msg.textContent="Columnas sin asociar: "+extra.join(", ")+". No se importarán.";}
     return true;
    }catch(e){msg.textContent=e.message;mapping.open=true;importBox.open=true;invalidateReview();return false}
   };
   function invalidateReview(){preview=null;revisar.disabled=confirmar.disabled=true}
   mapping.append(btn("Aplicar columnas",applyMap));
   if(new Set(src.titulos.map(t=>t.toLowerCase())).size!==src.titulos.length){
    mapping.open=importBox.open=true;invalidateReview();msg.textContent="Encabezados repetidos. Asociá las columnas.";return false;
   }
   return applyMap();
  }
  sync=()=>{
   errors.clear();
   const seen=new Set();
   filas.forEach((f,i)=>{
    const issues=[];
    for(const [k,map] of Object.entries(maps))if((k!=="p"||f.p)&&!api.resolver(f[k],map))issues.push(fields[k]);
    for(const [k,min,max] of [["n",1,15],["d",1,30],["h",0,720]])if(!/^\d+$/.test(f[k])||+f[k]<min||+f[k]>max)issues.push(fields[k]);
    const key=JSON.stringify([api.resolver(f.s,maps.s),Number(f.h),api.resolver(f.g,m.groups),Number(f.n)]);
    if(seen.has(key))issues.push("duplicada");seen.add(key);
    if(issues.length)errors.set(i,issues.join(", "));
   });
   if(errors.size){const [i,text]=errors.entries().next().value;throw Error("Fila "+(i+1)+": "+text+" · "+errors.size+" con errores.");}
  };
  showError=message=>{
   const match=message.match(/^Fila (\d+)/);if(!match)return;
   const i=Number(match[1])-1;
   errors.set(i,message);search.value=byStage.value=byState.value=order="";page=Math.floor(i/size);draw();
   body.querySelector('[data-row="'+i+'"]')?.scrollIntoView({block:"center"});
  };
  async function loadExcel(f,hoja=null){
   const id=++loadId;invalidate();revisar.disabled=true;sheet.disabled=true;file.disabled=true;
   try{const result=await globalThis.DalbuExcel.leer(f,{hoja});
    if(!dlg.open||id!==loadId)return;excel=f;sheet.replaceChildren(...result.hojas.map(h=>new Option(h,h)));sheet.value=result.hoja;sheet.hidden=result.hojas.length<2;
    if(parse(result.texto,result))msg.textContent="Excel: "+result.hoja+" · "+filas.length+" filas. "+msg.textContent;
   }catch(e){if(id===loadId){sheet.hidden=true;excel=null;msg.textContent=e.message;mapping.hidden=true}}
   finally{if(id===loadId){revisar.disabled=mapping.open||!excel;sheet.disabled=false;file.disabled=false}}
  }
  sheet.onchange=()=>{if(excel)loadExcel(excel,sheet.value)};
  file.onchange=async()=>{try{const f=file.files?.[0];if(!f)return;invalidate();revisar.disabled=true;sheet.hidden=true;excel=null;invalidate();
   if(/\.xlsx$/i.test(f.name)){await loadExcel(f);return}
   if(!/\.(csv|tsv|txt)$/i.test(f.name))throw Error("Usá Excel .xlsx o CSV/TSV.");
   if(f.size>1048576)throw Error("Archivo demasiado grande.");const id=++loadId;invalidate();const text=await f.text();if(dlg.open&&id===loadId)parse(text)
  }catch(e){msg.textContent=e.message}finally{file.value=""}};
  const read=btn("Leer tabla pegada",()=>{try{++loadId;invalidate();parse(paste.value);sheet.hidden=true;excel=null}catch(e){msg.textContent=e.message}});
  const add=btn("Agregar fila",()=>{remember();resetFilter();filas.push({s:"VE",d:1,h:2,g:"testigo",n:"",state:""});page=Math.floor((filas.length-1)/size);invalidate();draw()});
  const add15=btn("Agregar 15 macetas",()=>{remember();resetFilter();const ref=filas.at(-1)||{s:"VE",d:1,h:2,g:"testigo"};for(let j=1;j<=15;j++)filas.push({s:ref.s,d:ref.d,h:ref.h,g:ref.g,n:j,state:""});page=Math.floor((filas.length-1)/size);invalidate();draw()});
  tools.append(download,file,sheet);
  const controls=E("div");controls.className="seed-row-actions";const toggle=btn("Filtros y selección",()=>{rowTools.classList.toggle("expanded");toggle.setAttribute("aria-expanded",String(rowTools.classList.contains("expanded")))});
  toggle.className="seed-filter-toggle";toggle.setAttribute("aria-expanded","false");
  controls.append(add,add15,undo,num,toggle,simple);
  rowTools.append(search,byStage,byState,compact,fill);
  importBox.append(caption,tools,paste,read,mapping,datesBox,only);
  const pages=E("div");pages.className="seed-pager";pages.append(prev,pager,next);
  contenido.append(importBox,controls,rowTools,wrap,pages);draw();
  paste.oninput=()=>{invalidate();revisar.disabled=!!paste.value.trim()};
  dlg.addEventListener('input',e=>{if(e.target!==paste&&e.target!==search)changed=true});
 }else contenido.append(E("p","Creá una repetición vacía. Después fijá fechas y cargá lecturas desde Calendario y Toma de datos."));
 actions.append(revisar,confirmar);dlg.append(top,nf,contenido,msg,actions);document.body.append(dlg);dlg.addEventListener("cancel",e=>{if(locked||changed&&!confirm("¿Descartar el borrador sin crear el ensayo?"))e.preventDefault()});dlg.addEventListener("close",()=>{dlg.remove();alCerrar?.()},{once:true});dlg.showModal();
}
globalThis.DalbuEnsayoInicio=Object.freeze({...api,abrir});
})();
