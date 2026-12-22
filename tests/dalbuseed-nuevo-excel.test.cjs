const assert=require("node:assert/strict"),{chromium}=require("playwright"),JSZip=require("jszip");
const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relns="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const serial=(s,y1904=false)=>(Date.parse(s)-Date.UTC(y1904?1904:1899,y1904?0:11,y1904?1:30))/86400000;
const h=["Estadio","Fecha inicio","Dia","Horas desde inicio","Tratamiento","Maceta","Estado del insecto","Captura UTC","Registro","Nota"];
function rows(data,formula=false){return '<worksheet xmlns="'+ns+'"><sheetData>'+data.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>{
 if(v===null)return "";
 const ref=String.fromCharCode(65+j)+(i+1);
 if(formula&&i===1&&j===5)return '<c r="'+ref+'"><f>1+1</f><v>2</v></c>';
 if(typeof v==="number")return '<c r="'+ref+'"><v>'+v+'</v></c>';
 if(typeof v==="object")return '<c r="'+ref+'" t="s"><v>'+v.s+'</v></c>';
 return '<c r="'+ref+'" t="inlineStr"><is><t>'+esc(v)+'</t></is></c>';
 }).join("")+'</row>').join("")+'</sheetData></worksheet>'}
async function workbook({formula=false,year1904=false,external=false,doctype=false,duplicate=false,compress="DEFLATE"}={}){
 const zip=new JSZip();
 zip.file("xl/workbook.xml",'<workbook xmlns="'+ns+'" xmlns:r="'+relns+'"><workbookPr date1904="'+(year1904?1:0)+'"/><sheets><sheet name="Oculta" sheetId="1" state="hidden" r:id="r1"/><sheet name="Ensayo" sheetId="2" r:id="r2"/><sheet name="Alternativa" sheetId="3" r:id="r3"/></sheets></workbook>');
 zip.file("xl/_rels/workbook.xml.rels",'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+[1,2,3].map(i=>'<Relationship Id="r'+i+'" Type="'+relns+'/worksheet" Target="'+(external&&i===2?'https://example.invalid/evil.xml':'worksheets/sheet'+i+'.xml')+'"'+(external&&i===2?' TargetMode="External"':'')+'/>').join("")+'</Relationships>');
 zip.file("xl/sharedStrings.xml",'<sst xmlns="'+ns+'"><si><r><t>Viva </t></r><r><t>en planta</t></r></si></sst>');
 const data=[h,["VE",serial("2027-09-13T08:00:00Z",year1904),1,2,"Testigo",1,{s:0},serial("2027-09-13T13:00:00Z",year1904),"Prueba",'Nota; "entera"\ncon línea'],["V1","2027-09-16T08:00",1,4,"Dosis baja",2,"Muerta","2027-09-16T15:00:00Z",null,null]];
 if(duplicate)data.push(data[1]);
 zip.file("xl/worksheets/sheet1.xml",rows([["oculta"]]));
 zip.file("xl/worksheets/sheet2.xml",(doctype?'<!DOCTYPE root [<!ENTITY z SYSTEM "https://example.invalid/evil">]>':'')+rows(data,formula));
 zip.file("xl/worksheets/sheet3.xml",rows([h,["VE","2027-09-13T08:00",1,2,"Testigo",3,"Viva en planta",null,null,null]]));
 return Array.from(await zip.generateAsync({type:"uint8array",compression:compress}));
}
(async()=>{
 const browser=await chromium.launch({channel:"chrome",headless:true,args:["--disable-background-networking"]});
 try{
  const context=await browser.newContext({serviceWorkers:"block"});let requests=0;
  await context.route("**/*",route=>{requests++;return route.abort()});
  const p=await context.newPage();
  for(const path of ["dalbuseed/modelo.js","dalbuseed/ensayo-importar.js","dalbuseed/ensayo-excel.js"])await p.addScriptTag({path});
  const run=async(opts={},hoja=null)=>p.evaluate(async({bytes,hoja})=>{
   const result=await DalbuExcel.leer(new File([Uint8Array.from(bytes)],"prueba.xlsx"),{hoja});
   const filas=DalbuImportar.leer(result.texto);
   const valid=DalbuImportar.validar({producto:"thiodicarb",filas,creado:"2027-09-22T10:00:00Z"});
   return {hoja:result.hoja,hojas:result.hojas,filas,valid};
  },{bytes:await workbook(opts),hoja});
  for(const opts of [{},{year1904:true},{compress:"STORE"}]){
   const r=await run(opts);assert.equal(r.hoja,"Ensayo");assert.deepEqual(r.hojas,["Ensayo","Alternativa"]);assert.equal(r.valid.total,2);assert.equal(r.filas[0].at,"2027-09-13T13:00:00.000Z");assert.equal(r.filas[0].date,"2027-09-13T08:00");assert.equal(r.filas[0].state,"Viva en planta");assert.equal(r.filas[0].note,'Nota; "entera"\ncon línea');
  }
  assert.equal((await run({},"Alternativa")).valid.total,1);
  await assert.rejects(()=>run({},"Oculta"),/no está disponible/);
  await assert.rejects(()=>run({formula:true}),/fórmulas/);
  await assert.rejects(()=>run({external:true}),/no contiene datos/);
  await assert.rejects(()=>run({doctype:true}),/XML externas/);
  await assert.rejects(()=>run({duplicate:true}),/duplicada/);
  await assert.rejects(()=>p.evaluate(()=>DalbuExcel.leer(new File([new Uint8Array(30)],"mal.xls"))),/no se admite/);
  await assert.rejects(()=>p.evaluate(()=>DalbuExcel.leer(new File([new Uint8Array(11*1024*1024)],"grande.xlsx"))),/hasta 10 MB/);
  assert.equal(requests,0);
  console.log("OK XLSX real en Chromium: selección de hojas, sistema 1900/1904, compresión, cadena compartida, validación existente, seguridad y sin red");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
