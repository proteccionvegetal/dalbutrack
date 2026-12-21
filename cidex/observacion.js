(function(root){
 'use strict';
 const prefix='[MC:extras-v1] ';
 const extras=n=>Number.isInteger(n)&&n>0&&n<=999?n:null;
 const encode=(note,n)=>extras(n)?prefix+n+'\n'+(note||''):note||'';
 function decode(note){
  const raw=String(note||'');
  const found=raw.startsWith(prefix)&&raw.slice(prefix.length).match(/^([1-9]\d{0,2})(?:\r?\n|$)/);
  return found?{extra:+found[1],note:raw.slice(prefix.length+found[0].length)}:{extra:null,note:raw};
 }
 function warning(last,now){
  if(!last||!now||!Number.isInteger(last.dead)||!Number.isInteger(now.dead)||last.dead<=now.dead)return '';
  return 'Revisá el conteo: antes había '+last.dead+' '+(last.dead===1?'muerto confirmado':'muertos confirmados')+
   ' en esta maceta y ahora hay '+now.dead+'. Si hay una explicación, anotala. Podés guardar igual.';
 }
 const validPhoto=data=>typeof data==='string'&&data.length>=12&&data.length<=327680&&data.length%4===0&&/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(data);
 async function encodePhoto(file){
  if(!file||file.size>30*1024*1024||!/^image\/(jpeg|png|webp|heic|heif|avif|bmp)$/i.test(file.type||''))
   throw Error('Elegí una foto compatible de hasta 30 MB.');
  const url=URL.createObjectURL(file);
  try{
   const image=new Image();image.src=url;await image.decode();
   if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>100000000)throw Error('La foto es demasiado grande.');
   const g=Math.min(1,1200/Math.max(image.naturalWidth,image.naturalHeight)), cv=document.createElement('canvas');
   cv.width=Math.max(1,Math.round(image.naturalWidth*g));cv.height=Math.max(1,Math.round(image.naturalHeight*g));
   const ctx=cv.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(image,0,0,cv.width,cv.height);
   for(const q of [.85,.75,.62,.48,.35]){const data=cv.toDataURL('image/jpeg',q).split(',')[1];if(validPhoto(data))return data;}
   throw Error('La foto no pudo reducirse. Probá con otra.');
  }finally{URL.revokeObjectURL(url);}
 }
 function openPhotos(factory){
  const conn=new Promise((resolve,reject)=>{
   const req=factory.open('mambrincidex-fotos-v1',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('photos',{keyPath:'key'});
   req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result);};
   req.onblocked=()=>reject(Error('Almacenamiento de fotos ocupado.'));
   req.onerror=()=>reject(req.error);
  });
  async function run(mode,action){
   const db=await conn;
   return new Promise((resolve,reject)=>{
    const tx=db.transaction('photos',mode), req=action(tx.objectStore('photos'));
    tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error||Error('No se guardó la foto.'));
   });
  }
  return {
   read:key=>run('readonly',s=>s.get(key)),
   save:(key,data)=>validPhoto(data)?run('readwrite',s=>s.put({key,data})):Promise.reject(Error('Foto no válida.')),
   remove:key=>run('readwrite',s=>s.delete(key))
  };
 }
 const api={encode,decode,warning,extras,encodePhoto,validPhoto,openPhotos};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.MambrinObservation=Object.freeze(api);
})(globalThis);
