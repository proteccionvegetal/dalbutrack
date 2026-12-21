export function conectarEnsayo(client, ensayo, { onSnapshot, onStatus, onDenied=()=>{}, validar, intervalo=15000 }) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(ensayo)) throw Error('Ensayo inválido.');
  let aplicado=-1, cerrado=false, pendiente, repetir=false, canal, reloj;
  const status=(texto)=>{if(!cerrado)onStatus(texto);};
  const error=()=>new Error('No se pudo acceder al ensayo. Verificá la sesión, el permiso y la conexión.');
  async function leer(){
    if(cerrado)return;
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
      if(!repetir)return aplicado;
    }
  }
  function actualizar(){
    if(pendiente){repetir=true;return pendiente;}
    pendiente=leer().catch(e=>{status('Sin sincronizar');throw e;}).finally(()=>{pendiente=undefined;});
    return pendiente;
  }
  const refrescar=()=>actualizar().catch(()=>{});
  function iniciar(){
    if(cerrado||canal)throw error();
    canal=client.channel('tagoseed:'+ensayo).on('postgres_changes',{
      event:'*',schema:'public',table:'dalbuseed_cambios',filter:'ensayo_id=eq.'+ensayo
    },(evento)=>{if(evento.eventType==='INSERT'||evento.eventType==='UPDATE')refrescar();});
    canal.subscribe(estado=>{
      if(estado==='SUBSCRIBED'){status('En vivo');refrescar();}
      else if(estado==='CHANNEL_ERROR'||estado==='TIMED_OUT'||estado==='CLOSED')status('Reconectando');
    });
    reloj=setInterval(refrescar,intervalo);
    return actualizar();
  }
  async function guardar(estado, revision){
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
    if(canal)await client.removeChannel(canal);
  }
  return { iniciar, guardar, actualizar, cerrar };
}
