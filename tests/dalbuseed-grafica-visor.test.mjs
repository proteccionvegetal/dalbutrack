import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const html='<html><head><meta charset="utf-8"></head><body><h1 id="report-title">Mortalidad observada</h1><svg id="chart" role="img" aria-label="Mortalidad" viewBox="0 0 200 100" style="background:#251732"><circle cx="54" cy="21" r="3" fill="#77ccdd"/></svg><div id="legend"><span style="--ink:#77ccdd">Testigo</span></div><p id="chart-note">Lecturas válidas</p><div id="esp-analisis-r"></div><figure id="r-grafica" hidden><img id="r-imagen" alt="Demo"></figure></body></html>';
const original='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="2"/></svg>';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 for(const viewport of [{width:360,height:640},{width:1366,height:900}]){
  const ctx=await browser.newContext({viewport,acceptDownloads:true});const page=await ctx.newPage();
  await ctx.route('**/*',r=>r.request().url()==='http://127.0.0.1:47223/'?r.fulfill({contentType:'text/html',body:html}):r.abort());
  await page.goto('http://127.0.0.1:47223/');
  await page.addScriptTag({path:'dalbuseed/grafica-visor.js'});
  const a=page.locator('#chart+.dalbu-graf-actions');
  await a.getByRole('button',{name:'Ampliar gráfica'}).click();
  const d=page.locator('.dalbu-graf-view');
  assert.equal(await d.isVisible(),true);
  assert.equal(await d.getByText('Testigo',{exact:true}).isVisible(),true);
  const bounds=await d.boundingBox();assert.ok(bounds.width<=viewport.width&&bounds.height<=viewport.height);
  await d.getByRole('button',{name:'Acercar gráfica'}).click();assert.equal(await d.getByText('125%').isVisible(),true);
  const native=page.waitForEvent('download');await d.getByRole('button',{name:'Descargar SVG'}).click();const nativeFile=await native;
  assert.match(nativeFile.suggestedFilename(),/mortalidad-observada\.svg$/);
  assert.match(fs.readFileSync(await nativeFile.path(),'utf8'),/cx="54"/);
  await d.getByRole('button',{name:'Cerrar'}).click();
  await page.evaluate(original=>{const root=document.querySelector('#esp-analisis-r');const wrap=document.createElement('details');wrap.open=true;const img=document.createElement('img');img.alt='Abbott';img.src=URL.createObjectURL(new Blob([original],{type:'image/svg+xml'}));const a=document.createElement('a');a.href=img.src;a.download='abbott-original.svg';a.textContent='Guardar SVG';wrap.append(img,a);root.append(wrap);},original);
  const r=page.locator('#esp-analisis-r .dalbu-graf-actions');
  await r.getByRole('button',{name:'Ampliar gráfica'}).click();
  assert.equal(await d.getByRole('heading',{name:'Abbott'}).isVisible(),true);
  const exported=page.waitForEvent('download');await d.getByRole('button',{name:'Descargar SVG'}).click();const file=await exported;
  assert.equal(file.suggestedFilename(),'abbott-original.svg');assert.equal(fs.readFileSync(await file.path(),'utf8'),original);
  await d.getByRole('button',{name:'Cerrar'}).click();
  await page.evaluate(original=>{const demo=document.querySelector('#r-imagen');demo.src=URL.createObjectURL(new Blob([original],{type:'image/svg+xml'}));document.querySelector('#r-grafica').hidden=false;},original);
  await page.locator('#r-imagen+.dalbu-graf-actions').getByRole('button',{name:'Ampliar gráfica'}).click();
  assert.equal(await d.getByRole('heading',{name:'Demo'}).isVisible(),true);
  await d.getByRole('button',{name:'Cerrar'}).click(); await ctx.close();
  console.log('OK visor SVG ',viewport.width,viewport.height);
 }
}finally{await browser.close();}
