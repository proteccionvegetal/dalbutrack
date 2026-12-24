
const assert=require('node:assert/strict'),fs=require('fs'),{chromium}=require('playwright');
const JSZip=require('jszip');
const origin='http://127.0.0.1:43589/';
const mock=()=>{
 const user={id:'aaaa0000-0000-4000-8000-000000000000',email:'admin@example.test'},filas=[],snapshots={},calls=[];
 window.pruebaNueva={calls};
 window.supabase={createClient(){if(window!==parent)throw Error('Hub session required');return {
 auth:{onAuthStateChange(){},signInWithPassword:async()=>({data:{user}}),getUser:async()=>({data:{user}})},
 rpc:async(name,args)=>{
  if(['dalbu_mi_perfil','dalbu_cidex_listar_directorio'].includes(name))return {data:[{id:user.id,nombre:'Ana Prueba',usuario:'ana',correo:user.email,cuenta_confirmada:true}]};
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
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--no-proxy-server','--disable-gpu']});
try{for(const mobile of [false,true]){
 const ctx=await browser.newContext({isMobile:mobile,hasTouch:mobile,viewport:mobile?{width:360,height:640}:{width:1366,height:900}});
 const p=await ctx.newPage();p.on('dialog',d=>d.accept());p.setDefaultTimeout(45000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{
  const u=route.request().url();if(!u.startsWith(origin))return route.abort();
  const f=new URL(u).pathname.slice(1).replace(/^dalbuseed\/$/,'dalbuseed/index.html')||'index.html';
  if(f.endsWith('sw.js'))return route.abort();
  if(f==='vendor/supabase.js')return route.fulfill({contentType:'application/javascript',body:'('+mock.toString()+')()'});
  if(f==='perfil-hub.js'&&!process.argv.includes('--gestor'))return route.fulfill({contentType:'application/javascript',body:''});
  if(f.includes('..')||!fs.existsSync(f)||!fs.statSync(f).isFile())return route.abort();return route.fulfill({path:f});
 });
 const out=process.env.OUT;fs.mkdirSync(out,{recursive:true});
 const dims=mobile?[[360,640],[390,844],[640,360],[844,390]]:[[1366,768],[1920,1080],[1024,768]];
 const capture=async (name,section=f)=>{
 for(const [width,height] of dims){
   await p.setViewportSize({width,height});await p.waitForTimeout(155);
   const file=name+'-'+width;
   const info=await section.locator('body').evaluate(el=>{
    const d=el.ownerDocument,root=d.scrollingElement;
    const panel=d.querySelector('dialog[open]')||root;
    return {x:root.scrollWidth-root.clientWidth,y:root.scrollHeight-root.clientHeight,px:panel.scrollWidth-panel.clientWidth,
    cut:[...panel.querySelectorAll('button,input,select')].filter(b=>b.offsetWidth&&b.closest('[hidden]')===null&&b.getBoundingClientRect().left>=innerWidth&&!b.closest('td')).map(b=>b.id||b.innerText).slice(0,6)}
   });
   fs.appendFileSync(out+'/medidas.jsonl',JSON.stringify({file,...info})+'\n');
   await p.screenshot({path:out+'/'+file+'.png',animations:'disabled'});
 }
 };
 const hub=process.argv.includes('--gestor');await p.goto(hub?origin:origin+'#dalbuseed');await p.fill('#hub-email','admin@example.test');await p.fill('#hub-password','ficticia');await p.press('#hub-password','Enter');
 const f=p.frameLocator('iframe:visible');
 if(hub){
  await p.locator('#hub-mi-perfil').waitFor();
  await f.locator('#cidex-directorio').waitFor();
  await p.click('#hub-back');
  await p.locator('#hub-home').waitFor();
  await capture('gestor',p);
  await p.click('#hub-mi-perfil');
  await capture('perfil',p);
  await p.click('#mi-perfil-dialog form[method=dialog] button');
  await p.click('#hub-admin');
  await f.locator('#cidex-directorio').waitFor();
  await capture('equipo');
  await f.locator('[aria-label="Editar Ana Prueba"]').click();
  await f.locator('[data-vista-ir=ficha]:enabled').click();
  await capture('ficha');
  await f.locator('[data-vista-ir=permisos]:enabled').click();
  await capture('permisos');
  assert.deepEqual(errors,[]);
  await ctx.close();continue;
 }
 await f.locator('#seed-entrada-nuevo').waitFor();
 await capture('selector');
 // Deliberate selected product; use actual change event through custom picker source.
 await f.locator('#seed-producto-entrada').evaluate(el=>{el.value='thiodicarb';el.dispatchEvent(new Event('change',{bubbles:true}))});
 await f.locator('#seed-cargar-ensayo').click();const modal=f.locator('#seed-nuevo-dialog');
 await modal.locator('label.field input').fill('Prueba importada');
 await modal.getByRole('textbox',{name:'Pegar tabla'}).fill('Estadio;Fecha inicio;Dia;Horas desde inicio;Tratamiento;Maceta;Estado del insecto;Captura UTC\nVE;2027-09-13 08:00;1;2;Testigo;1;Viva en planta;2027-09-13T13:00:00Z\nV1;2027-09-16 08:00;1;4;Dosis alta;2;Muerta;2027-09-16T15:00:00Z');
 await modal.getByRole('button',{name:'Leer tabla pegada'}).click();
 await capture('editor');
 await modal.getByRole('button',{name:'Revisar ensayo'}).click();
 await modal.getByText(/2 lecturas/).waitFor();assert.equal(await p.evaluate(()=>window.pruebaNueva.calls.length),0);
 await modal.getByRole('button',{name:'Crear y cargar ensayo'}).click();
 await f.locator('#dalbuseed-actual').filter({hasText:'Prueba importada'}).waitFor();
 assert.equal(await p.evaluate(()=>window.pruebaNueva.calls.length),1);
 assert.match(await f.locator('#seed-inicios [data-estado=VE]').innerText(),/13\/09/);
 assert.match(await f.locator('#seed-inicios [data-estado=V1]').innerText(),/16\/09/);

 for(const k of ['setup','capture','ledger','report','analisis']){
  await f.locator('.tabs [data-view='+k+']').click();
  await capture(k);
  if(k==='setup'){
   assert.match(await f.locator('#seed-inicios [data-estado=VE]').innerText(),/1\/.*rondas con datos/);
   assert.ok(await f.locator('#seed-cal-grid .con-datos').count()>=2);
   await f.locator('#seed-cal-filtros button').filter({hasText:'V1'}).click();
   assert.equal(await f.locator('#seed-cal-grid [data-estadio=VE]').count(),0);
  }
  if(k==='report'&&process.argv.includes('--graficas')){
   const source=await f.locator('#chart').innerHTML();
   await f.locator('#report .plot-edit').click();
   const dlg=f.locator('.plot-editor');
   await dlg.locator('[aria-label="Título"]').fill('Serie ficticia');
   await dlg.locator('[aria-label="Tipo"]').selectOption('Puntos');
   await dlg.locator('[aria-label="Símbolo"]').selectOption('Rombo');
   await dlg.getByText('Guardar estilo',{exact:true}).click();
   await dlg.locator('[aria-label="Símbolo"]').selectOption('Cuadrado');
   await dlg.getByText('Aplicar estilo',{exact:true}).click();
   assert.ok(await dlg.locator('polygon').count()>0);
   await capture('grafica');
   if(!mobile)for(const format of ['SVG','PDF','PNG']){
    const pending=p.waitForEvent('download');
    await dlg.getByText(format,{exact:true}).click();
    const dl=await pending,bytes=fs.readFileSync(await dl.path());
    if(format==='SVG')assert.ok(bytes.toString().includes('Serie ficticia'));
    if(format==='PNG')assert.equal(bytes.readUInt32BE(16),3300);
    if(format==='PDF')assert.equal((await require('pdf-lib').PDFDocument.load(bytes)).getPageCount(),1);
    fs.writeFileSync(out+'/grafica.'+format.toLowerCase(),bytes);
   }
   await dlg.getByText('Cerrar',{exact:true}).click();
   assert.equal(await f.locator('#chart').innerHTML(),source);
  }
 }
 console.log('fin',mobile,errors);assert.deepEqual(errors,[]);
 await ctx.close();
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
