(() => {
 'use strict';
 const KEY='dalbutrack-autenticacion-v2', OPT='dalbutrack-conservar-sesion-v2';
 const memory=new Map();
 let retenida=false;
 function guardar(key,value){try{localStorage.setItem(key,value);return true;}catch{return false;}}
 function leer(key){try{return localStorage.getItem(key);}catch{return null;}}
 function quitar(key){try{localStorage.removeItem(key);}catch{}}
 function limpiarDispositivo(){quitar(OPT);quitar(KEY);retenida=false;}
 function olvidar(){limpiarDispositivo();memory.clear();}
 // Explicit logout drops disk credentials before awaiting the remote sign-out.
 // Keep the SDK's private serialized state only in this tab for revoke.
 function dejarMemoria(){
  const prior=retenida&&leer(OPT)==='1'?leer(KEY):null;
  limpiarDispositivo();
  if(prior)memory.set(KEY,prior);
 }
 const disponible=(()=>{
  if(!guardar(OPT+'-prueba','1'))return false;
  quitar(OPT+'-prueba');return true;
 })();
 retenida=disponible&&leer(OPT)==='1'&&!!leer(KEY);
 if(!retenida)limpiarDispositivo();
 // The SDK exclusively serializes and restores credentials. Do not parse, copy
 // to another site or place a password in this adapter.
 const storage={
  getItem(key){
   if(key!==KEY)return memory.get(key)??null;
   if(retenida){
    if(leer(OPT)!=='1'){olvidar();return null;}
    return leer(key);
   }
   return memory.get(key)??null;
  },
  setItem(key,value){
   if(key!==KEY){memory.set(key,value);return;}
   if(retenida&&leer(OPT)==='1'&&guardar(key,value))return;
   if(retenida)limpiarDispositivo();
   memory.set(key,value);
  },
  removeItem(key){
   memory.delete(key);
   if(key===KEY)limpiarDispositivo();
  }
 };
 function guardada(){
  if(retenida&&(leer(OPT)!=='1'||!leer(KEY)))olvidar();
  return retenida;
 }
 function conservar(){
  if(!disponible)return false;
  if(guardada())return true;
  const value=memory.get(KEY);
  if(!value||!guardar(KEY,value)||!guardar(OPT,'1')){limpiarDispositivo();return false;}
  retenida=true;memory.delete(KEY);return true;
 }
 window.dalbuSesionDispositivo=Object.freeze({storage,clave:KEY,disponible,guardada,conservar,dejarMemoria,olvidar});
})();
