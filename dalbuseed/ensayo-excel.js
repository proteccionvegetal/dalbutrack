(() => {
"use strict";
// Lee OOXML localmente. No evalúa fórmulas ni abre vínculos externos.
const LIMIT=10*1024*1024, XML_LIMIT=8*1024*1024, ROW_LIMIT=8001, COL_LIMIT=64;
const fail=msg=>{throw new Error(msg)};
const decoder=new TextDecoder("utf-8",{fatal:true});
const norm=v=>String(v??"").trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ");
const crc32=bytes=>{let c=-1;for(const n of bytes){c^=n;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^-1)>>>0};
function zip(bytes){
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength), u16=i=>d.getUint16(i,true),u32=i=>d.getUint32(i,true);
 let e=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){e=i;break;}
 if(e<0||u16(e+4)||u16(e+6)||u16(e+8)!==u16(e+10))fail("El archivo no es un Excel .xlsx válido.");
 const count=u16(e+10), start=u32(e+16), end=start+u32(e+12),entries=new Map();
 if(!count||count>2000||end!==e)fail("Archivo Excel no compatible o demasiado grande.");
 let p=start;
 for(let i=0;i<count;i++){
  if(p+46>end||u32(p)!==0x02014b50)fail("Estructura Excel dañada.");
  const flags=u16(p+8),method=u16(p+10),crc=u32(p+16),compressed=u32(p+20),size=u32(p+24),n=u16(p+28),x=u16(p+30),c=u16(p+32),offset=u32(p+42),next=p+46+n+x+c;
  if(next>end||!n||flags&1||u16(p+34)||compressed===0xffffffff||size===0xffffffff)fail("Excel cifrado o no compatible.");
  const name=decoder.decode(bytes.subarray(p+46,p+46+n));
  if(!name||name.startsWith("/")||name.includes("\\")||name.split("/").includes("..")||entries.has(name))fail("Rutas inválidas en el Excel.");
  entries.set(name,{method,crc,compressed,size,offset,name});p=next;
 }
 if(p!==end)fail("Estructura Excel dañada.");
 let total=0;
 return async function read(name,optional=false){
  const v=entries.get(name);if(!v){if(optional)return null;fail("Falta un archivo interno del Excel.");}
  if(v.size>XML_LIMIT||total+v.size>2*XML_LIMIT)fail("El contenido Excel supera el límite de lectura.");
  total+=v.size;
  const o=v.offset;if(o+30>start||u32(o)!==0x04034b50||u16(o+8)!==v.method)fail("Entrada Excel dañada.");
  const header=o+30+u16(o+26)+u16(o+28);if(header>start||header+v.compressed>start)fail("Entrada Excel dañada.");
  const localName=decoder.decode(bytes.subarray(o+30,o+30+u16(o+26)));if(localName!==name)fail("Entrada Excel dañada.");
  let data=bytes.subarray(header,header+v.compressed);
  if(v.method===8){
   if(typeof DecompressionStream!=="function")fail("Este navegador no admite archivos Excel. Actualizalo o guardá como CSV.");
   let reader;try{
    reader=new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const out=new Uint8Array(v.size);let k=0;
    for(;;){const r=await reader.read();if(r.done)break;if(k+r.value.length>v.size)fail("Contenido Excel descomprimido demasiado grande.");out.set(r.value,k);k+=r.value.length;}
    if(k!==v.size)fail("Contenido Excel incompleto.");data=out;
   }catch(err){if(reader)await reader.cancel().catch(()=>{});fail("No se pudo descomprimir el Excel: "+err.message);}
  }else if(v.method!==0)fail("Compresión Excel no compatible.");
  if(data.length!==v.size||crc32(data)!==v.crc)fail("Archivo Excel dañado.");
  return decoder.decode(data);
 }
}
function xml(text){
 if(/<!DOCTYPE|<!ENTITY/i.test(text))fail("No se permiten declaraciones XML externas.");
 const doc=new DOMParser().parseFromString(text,"application/xml");
 if(doc.getElementsByTagNameNS("*","parsererror").length)fail("Documento Excel interno dañado.");
 return doc;
}
const nodes=(e,name)=>Array.from(e.getElementsByTagNameNS("*",name));
const child=(e,name)=>Array.from(e.children).find(c=>c.localName===name);
const texts=e=>Array.from(e.children).flatMap(c=>c.localName==="t"?[c.textContent]:c.localName==="r"?[child(c,"t")?.textContent??""]:[]).join("");
function resolve(target){
 if(!target||/[:\\?#%]/.test(target))fail("Referencia a hoja externa o inválida.");
 const parts=(target.startsWith("/")?target.slice(1):"xl/"+target).split("/"),out=[];
 for(const p of parts){if(p===".."){if(!out.length)fail("Ruta inválida.");out.pop();}else if(p&&p!==".")out.push(p);}
 const path=out.join("/");if(!path.startsWith("xl/")||!path.endsWith(".xml"))fail("Referencia a hoja inválida.");return path;
}
function col(ref,row){
 const r=/^([A-Z]{1,3})([1-9]\d*)$/.exec(ref??"");
 if(!r||+r[2]!==row)fail("Referencia de celda inválida.");
 let k=0;for(const c of r[1])k=k*26+c.charCodeAt(0)-64;return k-1;
}
function date(v,system1904,isUTC){
 const num=Number(v);if(!Number.isFinite(num)||num<0||num>2958465||(!system1904&&Math.floor(num)===60))fail("Fecha numérica Excel inválida.");
 const base=system1904?Date.UTC(1904,0,1):Date.UTC(1899,11,31);
 const days=num-(!system1904&&num>=61?1:0);
 const ms=base+Math.round(days*86400000);
 const d=new Date(ms);if(!Number.isFinite(+d)||d.getUTCFullYear()>9999)fail("Fecha Excel inválida.");
 if(!isUTC&&(d.getUTCSeconds()||d.getUTCMilliseconds()))fail("La fecha de inicio debe tener precisión de minutos.");
 return isUTC?d.toISOString():d.toISOString().slice(0,16);
}
async function leer(file,{hoja=null}={}){
 const size=file?.size??file?.byteLength;
 if(!Number.isSafeInteger(size)||size<22||size>LIMIT)fail("Elegí un archivo .xlsx de hasta 10 MB.");
 if(typeof file.name==="string"&&!/\.xlsx$/i.test(file.name))fail("Elegí un archivo Excel .xlsx; no se admite .xls ni .xlsm.");
 if(typeof DOMParser!=="function")fail("Este importador requiere un navegador moderno.");
 const bytes=new Uint8Array(file instanceof ArrayBuffer?file:await file.arrayBuffer());
 if(bytes.length!==size)fail("El archivo Excel cambió durante la lectura.");
 const read=zip(bytes);
 const wb=xml(await read("xl/workbook.xml"));
 const rel=xml(await read("xl/_rels/workbook.xml.rels"));
 const relationships=new Map(nodes(rel,"Relationship").map(r=>[r.getAttribute("Id"),r]));
 const sheets=nodes(wb,"sheet").filter(s=>!["hidden","veryHidden"].includes(s.getAttribute("state")));
 const hojas=sheets.map(s=>s.getAttribute("name"));if(!hojas.length)fail("El Excel no tiene hojas visibles.");
 const chosen=hoja===null?sheets[0]:sheets.find(s=>s.getAttribute("name")===hoja);
 if(!chosen)fail("La hoja elegida no está disponible.");
 const name=chosen.getAttribute("name");
 const id=Array.from(chosen.attributes).find(a=>a.localName==="id")?.value;
 const link=relationships.get(id);if(!link||link.getAttribute("TargetMode")==="External"||!link.getAttribute("Type")?.endsWith("/worksheet"))fail("La hoja seleccionada no contiene datos de una planilla.");
 const stringsXml=await read("xl/sharedStrings.xml",true);
 const strings=stringsXml===null?[]:nodes(xml(stringsXml),"si").map(texts);
 if(strings.length>100000)fail("Demasiados textos en la planilla.");
 const sheet=xml(await read(resolve(link.getAttribute("Target"))));
 const data=nodes(sheet,"sheetData")[0];if(!data)fail("No hay filas en la hoja.");
 const rows=Array.from(data.children).filter(r=>r.localName==="row");
 if(rows.length>ROW_LIMIT)fail("El Excel admite hasta 8000 lecturas más el encabezado.");
 let table=[],maxCol=0,lastRow=0;
 for(const row of rows){
  const index=Number(row.getAttribute("r"));if(!Number.isInteger(index)||index<=lastRow||index>ROW_LIMIT)fail("Fila Excel inválida o demasiado alta.");lastRow=index;
  const values=[],seen=new Set();
  for(const cell of row.children){
   if(cell.localName!=="c")continue;
   const c=col(cell.getAttribute("r"),index);
   if(seen.has(c))fail("Celdas duplicadas.");seen.add(c);
   if(child(cell,"f"))fail("Fila "+index+": convertí las fórmulas en valores antes de importar.");
   const type=cell.getAttribute("t")??"n",raw=child(cell,"v")?.textContent??"";
   let text=raw;
   if(type==="s"){if(!/^\d+$/.test(raw)||+raw>=strings.length)fail("Texto compartido Excel inválido.");text=strings[+raw];}
   else if(type==="inlineStr"){const el=child(cell,"is");text=el?texts(el):"";}
   else if(type==="e")fail("Fila "+index+": hay un error de Excel.");
   else if(!["n","str","b","d"].includes(type))fail("Tipo de dato Excel no compatible.");
   if(text.length>1048576)fail("Celda demasiado extensa.");
   if(text.trim()==="")continue;
   if(c>=COL_LIMIT)fail("La planilla admite hasta 64 columnas.");
   values[c]={text,numeric:type==="n"};
   maxCol=Math.max(maxCol,c+1);
  }
  if(values.some(Boolean))table.push({values,index});
 }
 if(table.length<2)fail("La hoja está vacía; incluí encabezados y lecturas.");
 const headers=table[0].values.map(v=>norm(v?.text)),dates=["fecha inicio","inicio estadio","fecha de inicio"],utc=["captura utc","fecha registro utc"];
 const prop=nodes(wb,"workbookPr")[0],system1904=["1","true"].includes(prop?.getAttribute("date1904"));
 const quote=v=>'"'+v.replace(/"/g,'""')+'"';
 let len=0;
 const texto=table.map(({values,index},row)=>{const line=Array.from({length:maxCol},(_,i)=>{
  let v=values[i]?.text??"";
  if(row&&v){
   const h=headers[i];const isUTC=utc.includes(h),isStart=dates.includes(h);
   if(isUTC||isStart){
    if(values[i].numeric)v=date(v,system1904,isUTC);
    else if(isStart&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00(?:\.0+)?Z?$/.test(v))v=v.slice(0,16);
   }
  }
  return quote(v);
 }).join(";");len+=line.length+1;if(len>1048576)fail("El contenido importado supera 1 MB.");return line;}).join("\n");
 return {texto,hoja:name,hojas,numeros:table.slice(1).map(row=>row.values.map(v=>v?.numeric?v.text:null)),convertir:(v,utc)=>date(v,system1904,utc)};
}
globalThis.DalbuExcel=Object.freeze({leer});
})();
