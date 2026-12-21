(() => {
'use strict';
const $=id=>document.getElementById(id), btn=$('hub-mi-perfil'), dialog=$('mi-perfil-dialog');
const form=$('mi-foto-form'), image=$('mi-foto-img'), file=$('mi-foto-file'), status=$('mi-foto-estado');
const pick=$('mi-foto-guardar'), remove=$('mi-foto-quitar');
let active=null, epoch=0, guardando=false;
const pintar=(data,validar)=>{if(validar(data)){image.src=data;image.hidden=false;}else{image.removeAttribute('src');image.hidden=true;}};
async function cargar(local,ctx){
 const r=await ctx.rpc('dalbu_mi_perfil');
 if(epoch!==local||r.error||!r.data?.[0])return;
 const p=r.data[0], {esFoto}=await import('./foto-perfil.mjs?v=1');
 if(epoch!==local)return;
 $('mi-perfil-identidad').textContent=[p.nombre,p.usuario,p.correo].filter(Boolean).join(' · ');
 pintar(p.foto,esFoto);btn.hidden=false;
}
async function guardar(borrar){
 const local=epoch, ctx=active;
 if(!ctx||guardando||(!borrar&&!file.files?.[0]))return;
 guardando=true;pick.disabled=remove.disabled=true;status.textContent='Guardando…';
 try{
  const {reducirFoto,esFoto}=await import('./foto-perfil.mjs?v=1');
  const foto=borrar?null:await reducirFoto(file.files[0]);
  if(epoch!==local)return;
  const r=await ctx.rpc('dalbu_guardar_mi_foto',{p_foto:foto});
  if(epoch!==local)return;
  if(r.error)throw Error('No pude guardar la foto.');
  pintar(foto,esFoto);status.textContent=borrar?'Foto quitada.':'Foto actualizada.';form.reset();
 }catch(e){if(epoch===local)status.textContent=e instanceof Error?e.message:'No pude guardar la foto.';}
 finally{if(epoch===local){guardando=false;pick.disabled=remove.disabled=false;}}
}
btn.onclick=()=>dialog.showModal();
form.onsubmit=e=>{e.preventDefault();guardar(false);};
remove.onclick=()=>guardar(true);
window.dalbuMiPerfil=Object.freeze({conectar(ctx){let local=++epoch;active=ctx;cargar(local,ctx).catch(()=>{});},borrar(){
 epoch++;active=null;btn.hidden=true;guardando=false;pick.disabled=remove.disabled=false;
 if(dialog.open)dialog.close();form.reset();image.removeAttribute('src');image.hidden=true;status.textContent='';$('mi-perfil-identidad').textContent='';
}});
})();
