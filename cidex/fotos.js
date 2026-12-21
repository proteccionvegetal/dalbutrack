'use strict';
const fotoCidex=(()=>{
 const preview=$('obs-photo-preview'),remove=$('obs-photo-remove'),status=$('obs-photo-status');
 let jpeg=null,loading=false,generation=0;
 function set(data){
   generation++;loading=false;jpeg=data;
   preview.hidden=remove.hidden=!data;
   if(data)preview.src='data:image/jpeg;base64,'+data;
   else preview.removeAttribute('src');
   status.textContent=data?'Foto preparada · sin confirmar':'';
 }
 async function pick(event){
   const file=event.target.files[0];event.target.value='';
   if(!file||busy)return;
   const turn=++generation;
   loading=true;syncCaptureLock();status.textContent='Preparando foto…';
   try{
     const data=await obs.encodePhoto(file);
     if(turn===generation)set(data);
   }catch{
     if(turn===generation)status.textContent=jpeg?'No se pudo cambiar la foto. Se conserva la anterior.':'No se pudo preparar la foto. Elegí otra imagen.';
   }finally{
     if(turn===generation)loading=false;
     syncCaptureLock();
   }
 }
 for(const id of ['obs-photo-file','obs-photo-camera'])$(id).onchange=pick;
 remove.onclick=()=>{set(null);syncCaptureLock();};
 function detail(host,row){
   const box=el('div'),button=btn('Consultar foto',async()=>{
     if(!ready||!api.vigente()){text.textContent='Se necesita conexión para consultar la foto.';return;}
     button.disabled=true;text.textContent='Consultando…';
     try{
       const {data,error}=await api.client.rpc('dalbu_cidex_foto',{p_id:row.id,p_revision:row.version});
       if(!api.vigente()||!box.isConnected||!$('reading-detail').open)return;
       if(error||data!==null&&!obs.validPhoto(data))throw Error();
       if(!data){text.textContent='Sin foto adjunta.';return;}
       const img=el('img');img.alt='Foto de la maceta '+row.p;img.className='reading-photo';
       img.src='data:image/jpeg;base64,'+data;await img.decode();
       if(api.vigente()&&$('reading-detail').open)box.replaceChildren(img);
     }catch{text.textContent='No se pudo consultar la foto. Revisá la conexión y la revisión actual.';}
     finally{button.disabled=false;}
   }),text=el('p');
   box.className='photo-detail';text.role='status';box.append(button,text);host.append(box);
 }
 $('reading-detail').addEventListener('close',()=>$('reading-body').replaceChildren());
 return {set,detail,get data(){return jpeg},get loading(){return loading}};
})();
