'use strict';
// La clave de la cuenta se mantiene solo en memoria. IndexedDB no recibe lecturas en claro.
async function abrirAlmacenCidex(credencial,usuario,ensayo){
 if(!usuario||credencial.usuario!==usuario)throw Error('Sesión incorrecta');
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(credencial.clave),c=>c.charCodeAt(0)),
   'AES-GCM',false,['encrypt','decrypt']);
 const prefix='dalbutrack:'+location.pathname+':'+ensayo+':'+usuario+':';
 const db=await new Promise((resolve,reject)=>{
   const request=indexedDB.open('dalbutrack-cidex-local-v1',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('capturas');
   request.onsuccess=()=>resolve(request.result);
   request.onerror=request.onblocked=()=>reject(Error('IndexedDB no disponible'));
 });
 db.onversionchange=()=>db.close();
 const enc=new TextEncoder();
 const params=(id,iv)=>({name:'AES-GCM',iv,additionalData:enc.encode(prefix+id)});
 function run(mode,fn){
   return new Promise((resolve,reject)=>{
     const tx=db.transaction('capturas',mode);
     tx.onabort=()=>reject(tx.error||Error('No se pudo completar la operación local'));
     const req=fn(tx.objectStore('capturas'));
     tx.oncomplete=()=>resolve(req.result);
   });
 }
 return {
   close:()=>db.close(),
   async add(record,replaces){
     const iv=crypto.getRandomValues(new Uint8Array(12));
     const data=await crypto.subtle.encrypt(params(record.id,iv),key,enc.encode(JSON.stringify(record)));
     await run('readwrite',store=>{
       const req=store.add({iv,data,id:record.id},prefix+record.id);
       if(replaces)store.delete(prefix+replaces);
       return req;
     });
   },
   remove:id=>run('readwrite',s=>s.delete(prefix+id)),
   async list(){
     const rows=await run('readonly',s=>s.getAll(IDBKeyRange.bound(prefix,prefix+'\uffff')));
     return Promise.all(rows.map(async row=>{
       const bytes=await crypto.subtle.decrypt(params(row.id,row.iv),key,row.data);
       const record=JSON.parse(new TextDecoder().decode(bytes));
       if(record.id!==row.id)throw Error('Identificador incorrecto');
       return record;
     }));
   }
 };
}
