
const assert=require('node:assert/strict'),fs=require('fs'),{chromium}=require('playwright');
const JSZip=require('jszip');
const origin='http://127.0.0.1:43589/';
const mock=()=>{
 const user={id:'aaaa0000-0000-4000-8000-000000000000',email:'admin@example.test'},filas=[],snapshots={},calls=[];
 window.pruebaNueva={calls};
 window.supabase={createClient(){if(window!==parent)throw Error('Hub session required');return {
 auth:{onAuthStateChange(){},signInWithPassword:async()=>({data:{user}}),getUser:async()=>({data:{user}})},
 rpc:async(name,args)=>{
  if(name==='dalbuseed_es_admin')return {data:true};
  if(name==='dalbuseed_nuevo_ensayo'){
   calls.push(args);const id='11111111-0000-4000-9000-00000000000'+calls.length;
   filas.push({id,nombre:args.p_nombre+' · '+args.p_producto,producto:args.p_producto});
   snapshots[id]={revision:args.p_estado?1:0,estado:args.p_estado||{}};
   return {data:id};
  }
  return {data:[]};
 },
 channel:()=>({on(){return this},subscribe(){}}),removeChannel:async()=>{},
 from(table){let id;return {select(){return this},not(){return this},eq(k,v){id=v;return this},then(resolve){resolve({data:[]})},limit(){return {data:[]}},order(){return {data:filas}},maybeSingle(){return {data:snapshots[id]||null}}};}
 }}};
};
(async()=>{const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),headless:true,args:['--disable-background-networking']});
try{for(const mobile of [false,true]){
 const ctx=await browser.newContext({serviceWorkers:'block',isMobile:mobile,hasTouch:mobile,viewport:mobile?{width:360,height:640}:{width:1366,height:900}});
 const p=await ctx.newPage();p.on('dialog',d=>d.accept());p.setDefaultTimeout(30000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{
  const u=route.request().url();if(!u.startsWith(origin))return route.abort();
  const f=new URL(u).pathname.slice(1).replace(/^dalbuseed\/$/,'dalbuseed/index.html')||'index.html';
  if(f==='vendor/supabase.js')return route.fulfill({contentType:'application/javascript',body:'('+mock.toString()+')()'});
  if(f==='perfil-hub.js')return route.fulfill({contentType:'application/javascript',body:''});
  if(f.includes('..')||!fs.existsSync(f)||!fs.statSync(f).isFile())return route.abort();return route.fulfill({path:f});
 });
 await p.goto(origin+'#dalbuseed');await p.fill('#hub-email','admin@example.test');await p.fill('#hub-password','ficticia');await p.press('#hub-password','Enter');
 const f=p.frameLocator('iframe:visible');await f.locator('#seed-entrada-nuevo').waitFor();
 // Deliberate selected product; use actual change event through custom picker source.
 await f.locator('#seed-producto-entrada').evaluate(el=>{el.value='thiodicarb';el.dispatchEvent(new Event('change',{bubbles:true}))});
 await f.locator('#seed-cargar-ensayo').click();const modal=f.locator('#seed-nuevo-dialog');
 await modal.locator('label.field input').fill('Prueba importada');
 const paste=modal.getByRole('textbox',{name:'Pegar tabla'});
 await paste.fill('Estadio;Inicio estadio;Día;Horas;Tratamiento;Recipiente;Estado\nVE;2027-09-13 08:00;1;2;Testigo;1;Viva en planta\nVE;2027-09-13 08:00;1;2;Testigo;2;');
 await modal.getByRole('button',{name:'Leer tabla pegada'}).click();
 await modal.locator('[aria-label="Asociar Maceta"]').selectOption('5');
 await modal.getByRole('button',{name:'Aplicar columnas'}).click();
 await modal.getByText('Revisar ensayo',{exact:true}).click();
 await modal.locator('[role=status]').filter({hasText:/Fila 2/}).first().waitFor();
 assert.equal(await modal.locator('[data-row="1"] select[data-field=state]').inputValue(),'');
 await modal.getByRole('button',{name:'Viva / Muerta'}).click();
 await modal.locator('[data-row="1"] [data-choice=viva]').click();
 await modal.getByText('Deshacer',{exact:true}).click();
 assert.equal(await modal.locator('[data-row="1"] select[data-field=state]').inputValue(),'');
 await modal.locator('[data-row="1"] [data-choice=viva]').click();
 await modal.getByRole('button',{name:'Viva / Muerta'}).click();
 if(mobile)await modal.locator('.seed-filter-toggle').click();
 await modal.locator('.seed-bulk input[type=search]').fill('planta');
 assert.equal(await modal.locator('tbody tr').count(),1);
 await modal.locator('.seed-bulk input[type=search]').fill('');
 await modal.locator('input[aria-label="Seleccionar todas las filas filtradas"]:visible').check();
 await modal.getByText('Editar selección',{exact:true}).click();
 await modal.locator('[aria-label="Campo para completar"]').selectOption('note');
 await modal.locator('[aria-label="Valor para completar"]').fill('Ficticia');
 await modal.getByText('Completar',{exact:true}).click();
 assert.equal(await modal.locator('[data-field=note]').last().inputValue(),'Ficticia');
 if(mobile)await modal.getByLabel('Orden de las filas').selectOption('n:-1');
 else await modal.locator('thead th').filter({hasText:'Maceta'}).locator('button').dblclick();
 assert.equal(await modal.locator('[data-field=n]').first().inputValue(),'2');
 await modal.locator('[data-field=n]').first().press('Enter');
 assert.equal(await modal.locator('[data-field=n]').last().evaluate(x=>x===document.activeElement),true);
 await modal.getByText('Revisar ensayo',{exact:true}).click();
 await modal.getByText(/2 lecturas/).waitFor();
 assert.equal(await p.evaluate(()=>window.pruebaNueva.calls.length),0);
 await modal.getByText('Origen y fechas',{exact:true}).click();
 await modal.getByRole('textbox',{name:'Pegar tabla'}).fill('Estadio;Fecha inicio;Dia;Horas desde inicio;Tratamiento;Maceta;Estado del insecto;Captura UTC\nVE;2027-09-13 08:00;1;2;Testigo;1;Viva en planta;2027-09-13T13:00:00Z\nV1;2027-09-16 08:00;1;4;Dosis alta;2;Muerta;2027-09-16T15:00:00Z');
 await modal.getByRole('button',{name:'Leer tabla pegada'}).click();
 // Excel import uses the same synthetic, already-validated fixture as CSV.
 await modal.getByText('Origen y fechas',{exact:true}).click();
 const csv=await paste.inputValue();
 const zip=new JSZip(),ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rn="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
 zip.file("xl/workbook.xml",'<workbook xmlns="'+ns+'" xmlns:r="'+rn+'"><sheets><sheet name="Datos" sheetId="1" r:id="r1"/><sheet name="Alternativa" sheetId="2" r:id="r2"/></sheets></workbook>');
 zip.file("xl/_rels/workbook.xml.rels",'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="'+rn+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Type="'+rn+'/worksheet" Target="worksheets/sheet2.xml"/></Relationships>');
 const makeSheet=l=>'<worksheet xmlns="'+ns+'"><sheetData>'+l.map((r,i)=>'<row r="'+(i+1)+'">'+r.split(';').map((v,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t>'+v+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>';
 const lines=csv.split('\n');zip.file('xl/worksheets/sheet1.xml',makeSheet(lines));zip.file('xl/worksheets/sheet2.xml',makeSheet(lines.slice(0,2)));
 await modal.locator('input[type=file]').setInputFiles({name:'prueba.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'})});
 await modal.getByText(/Excel: Datos/).waitFor();
 await modal.locator('select[aria-label="Hoja de Excel"]').evaluate(el=>{el.value='Alternativa';el.dispatchEvent(new Event('change',{bubbles:true}))});
 await modal.getByText(/Excel: Alternativa/).waitFor();
 await modal.locator('select[aria-label="Hoja de Excel"]').evaluate(el=>{el.value='Datos';el.dispatchEvent(new Event('change',{bubbles:true}))});
 await modal.getByText(/Excel: Datos/).waitFor();
 assert.equal(await p.evaluate(()=>window.pruebaNueva.calls.length),0);

 await modal.getByRole('button',{name:'Revisar ensayo'}).click();
 await modal.getByText(/2 lecturas/).waitFor();assert.equal(await p.evaluate(()=>window.pruebaNueva.calls.length),0);
 await modal.getByRole('button',{name:'Crear y cargar ensayo'}).click();
 await f.locator('#dalbuseed-actual').filter({hasText:'Prueba importada'}).waitFor();
 assert.equal(await p.evaluate(()=>window.pruebaNueva.calls.length),1);await f.locator('[data-home-view=setup]').click();
 assert.match(await f.locator('#seed-inicios [data-estado=VE]').innerText(),/13\/09/);
 assert.match(await f.locator('#seed-inicios [data-estado=V1]').innerText(),/16\/09/);
 await f.locator('.tabs [data-view=capture]').click();await f.locator('#pots button').first().waitFor();
 assert.match(await f.locator('#pots button').first().getAttribute('aria-label'),/Viva en planta/);
 await f.locator('#tagoseed-cambiar').click();await f.locator('#seed-nuevo-ensayo').click();
 const blank=f.locator('#seed-nuevo-dialog');await blank.locator('label.field input').fill('Prueba vacia');await blank.getByRole('button',{name:'Revisar ensayo'}).click();await blank.getByRole('button',{name:'Crear ensayo',exact:true}).click();
 await f.locator('#dalbuseed-actual').filter({hasText:'Prueba vacia'}).waitFor();
 assert.equal(await p.evaluate(()=>window.pruebaNueva.calls.length),2);
 assert.equal(await p.evaluate(()=>window.pruebaNueva.calls[1].p_estado),null);
 await f.locator('#tagoseed-cambiar').click();await f.locator('#seed-cargar-ensayo').click();
 const manual=f.locator('#seed-nuevo-dialog');await manual.locator('label.field input').fill('Prueba manual');
 await manual.locator('.seed-import-dates input[data-estadio=VE]').evaluate(el=>{el.value='2027-10-01T08:00';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await manual.getByRole('button',{name:'Agregar fila',exact:true}).click();
 await manual.locator('input[aria-label="n fila 1"]').fill('1');
 await manual.locator('select[aria-label="state fila 1"]').evaluate(el=>{el.value='viva_fuera';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await manual.getByRole('button',{name:'Revisar ensayo'}).click();await manual.getByText(/1 lecturas/).waitFor();
 await manual.getByRole('button',{name:'Crear y cargar ensayo'}).click();
 await f.locator('#dalbuseed-actual').filter({hasText:'Prueba manual'}).waitFor();
 assert.equal(await p.evaluate(()=>window.pruebaNueva.calls[2].p_estado.rows['thiodicarb|VE|2|testigo|1'].state),'viva_fuera');
 assert.deepEqual(errors,[]);console.log('OK asistente nuevo/importado, calendario y macetas',mobile?'movil':'PC');await ctx.close();
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
