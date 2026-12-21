// Genera un archivo autónomo. No necesita servidor, credenciales ni datos del ensayo.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const source=file=>readFileSync(new URL('../cidex/'+file,import.meta.url),'utf8');
const camera=source('index.html').match(/<label class="obs-photo-action obs-photo-action--camera".*?<\/label>/)?.[0];
assert.ok(camera?.includes('capture="environment"'));
const html=`<!doctype html><html lang="es"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob: data:; form-action 'none'; base-uri 'none'">
<title>DalbuCidex · Prueba local de cámara</title>
<style>${source('observacion.css')}
body{background:#10241e;color:#f5f8ee;max-width:34rem;margin:2rem auto;padding:0 1rem;font:1rem/1.55 system-ui}
strong,output{color:#c6ed95}h1{line-height:1.2}output{display:block;margin-top:1rem}</style>
<main id="obs-tools"><strong>DalbuCidex · Prueba local</strong>
<h1>Probar la cámara</h1>
<p>Fotografiá un objeto sin datos personales. La prueba funciona sin cuenta, no envía la foto y no crea una lectura. La cámara del teléfono puede conservar el original.</p>
${camera}
<output id="result" role="status">Esperando foto.</output><img alt="Foto de prueba reducida" id="obs-photo-preview" hidden>
<p>Si ves la imagen y el mensaje «Foto preparada», la captura y la reducción funcionaron en este navegador.</p></main>
<script>${source('observacion.js')}</script>
<script>
const result=document.querySelector('#result'),preview=document.querySelector('img');
document.querySelector('input').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 preview.hidden=true;result.textContent='Preparando…';
 try{
  const data=await MambrinObservation.encodePhoto(file);
  preview.src='data:image/jpeg;base64,'+data;await preview.decode();preview.hidden=false;
  result.textContent='Foto preparada · '+preview.naturalWidth+' × '+preview.naturalHeight+' px · '+Math.ceil(atob(data).length/1024)+' KiB';
 }catch{result.textContent='No se pudo procesar la foto en este navegador.'}
 finally{e.target.value=''}
};
</script></html>`;
writeFileSync(process.argv[2]||'camara-local.html',html,{flag:'wx'});
