(() => {
 const ficha=document.querySelector('#ficha');
 let panel,enabled=false;
 abrirEnsayo('37a34d12-fb56-437d-a3d8-ff394791bd0f',{
   iniciar({client,vigente,bloquear,mensaje}){
     panel=dalbuPrepararBacter({client,current:vigente,busyGlobal:()=>!enabled,onDenied:()=>bloquear('Sin acceso a las observaciones.')});
     addEventListener('dalbu:plant-selected',({detail:{block,row,plant}})=>{
       if(!vigente()||![block,row,plant].every((n,i)=>Number.isInteger(n)&&n>0&&n<=[4,7,28][i]))return;
       if(panel.dirty())mensaje('Terminá o cancelá el borrador antes de cambiar de planta.');
       else {
         document.querySelector('#bacter-cancelar').click();
         document.querySelector('#bacter-hilera').value=row;
         document.querySelector('#bacter-planta').value=plant;
         document.querySelector('[data-bacter-sector="'+block+'"]').click();
         ficha.hidden=false;
       }
       ficha.scrollIntoView({block:'start'});
     });
     ficha.addEventListener('input',()=>{if(panel.dirty())document.querySelector('#bacter-estado').textContent='Borrador · sin guardar';});
   },
   leer:async()=>null,
   mostrar(_,role,date){
     panel.setAccess(role,date);
     dispatchEvent(new CustomEvent('dalbu:plant-mode',{detail:'online'}));
   },
   controles(ok){enabled=ok;panel.renderControls();},
   sucio:()=>panel?.dirty(),cerrar:()=>panel?.reset()
 });
})();
