export function conectarEnsayo(client, ensayo, { onSnapshot, onStatus, onDenied=()=>{}, validar, intervalo=15000, red=globalThis.window, pagina=globalThis.document }) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(ensayo)) throw Error('Ensayo inválido.');
  let aplicado=-1, cerrado=false, pendiente, repetir=false, canal, reloj, suscrito=false, redLista=true;
  const status=(texto)=>{if(!cerrado)onStatus(texto);};
  const error=()=>new Error('No se pudo acceder al ensayo. Verificá la sesión, el permiso y la conexión.');
  const hayRed=()=>red?.navigator?.onLine!==false;
  const recuperado=()=>status(suscrito ? 'En vivo' : 'Sincronizado · buscando conexión en vivo');
  async function leer(){
    if(cerrado)return;
    if(!hayRed())throw error();
    for(;;){
      repetir=false;
      const {data,error:err}=await client.from('dalbuseed_ensayos')
        .select('revision,estado').eq('id',ensayo).maybeSingle();
      if(cerrado)return;
      if((!err&&!data)||['42501','PGRST301','PGRST302'].includes(err?.code)){onDenied();throw error();}
      if(err||!data||!Number.isInteger(data.revision)||data.revision<0)throw error();
      if(data.revision>aplicado){
        const estado=validar(data.estado);
        onSnapshot(estado,data.revision);
        aplicado=data.revision;
      }
      if(!repetir){redLista=true;recuperado();return aplicado;}
    }
  }
  function actualizar(){
    if(pendiente){repetir=true;return pendiente;}
    pendiente=leer().catch(e=>{redLista=false;status(hayRed()?'Sin sincronizar':'Sin internet');throw e;}).finally(()=>{pendiente=undefined;});
    return pendiente;
  }
  const refrescar=()=>actualizar().catch(()=>{});
  const volver=()=>{if(!cerrado&&hayRed()){redLista=false;status('Sincronizando…');void refrescar();}};
  const desconectar=()=>{redLista=false;suscrito=false;status('Sin internet');};
  const alVer=()=>{if(!pagina?.hidden)volver();};

  function iniciar(){
    if(cerrado||canal)throw error();
    canal=client.channel('tagoseed:'+ensayo).on('postgres_changes',{
      event:'*',schema:'public',table:'dalbuseed_cambios',filter:'ensayo_id=eq.'+ensayo
    },(evento)=>{if(evento.eventType==='INSERT'||evento.eventType==='UPDATE')refrescar();});
    canal.subscribe(estado=>{
      if(estado==='SUBSCRIBED'){suscrito=true;if(hayRed())void refrescar();}
      else if(estado==='CHANNEL_ERROR'||estado==='TIMED_OUT'||estado==='CLOSED'){suscrito=false;status(hayRed()?'Reconectando':'Sin internet');}
    });
    red?.addEventListener('online',volver);
    red?.addEventListener('offline',desconectar);
    pagina?.addEventListener('visibilitychange',alVer);
    reloj=setInterval(()=>{if(hayRed())void refrescar();},intervalo);
    return actualizar();
  }
  async function guardar(estado, revision){
    if(!hayRed())throw Error('No hay internet. Tus cambios siguen sin guardar en esta pantalla.');
    if(!redLista)throw Error('Esperá a que se actualice la planilla antes de guardar.');
    if(cerrado||revision!==aplicado||revision<0)throw Error('Revisá la última lectura antes de guardar.');
    const {data,error:err}=await client.rpc('dalbuseed_guardar',{
      p_ensayo:ensayo,p_revision:revision,p_estado:validar(estado)
    });
    if(cerrado)throw error();
    if(err?.code==='40001'){
      await refrescar();
      throw Error('El ensayo cambió en otro equipo. Revisá los cambios antes de confirmar de nuevo.');
    }
    if(err||data!==revision+1)throw Error('No hubo confirmación del guardado. Revisá la planilla antes de reintentar.');
    // El commit ya fue confirmado por la base; si falla la relectura no se reenvía.
    await refrescar();
    return data;
  }
  async function cerrar(){
    if(cerrado)return;
    cerrado=true;clearInterval(reloj);
    red?.removeEventListener('online',volver);
    red?.removeEventListener('offline',desconectar);
    pagina?.removeEventListener('visibilitychange',alVer);
    if(canal)await client.removeChannel(canal);
  }
  return { iniciar, guardar, actualizar, cerrar };
}
