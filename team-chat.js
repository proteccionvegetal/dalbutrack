'use strict';
(() => {
  const TABLE='dalbu_chat_messages', FIELDS='id,scope,author_id,author_name,body,created_at', LIMIT=75;
  const instances=new WeakMap(), format=new Intl.DateTimeFormat('es-AR',{dateStyle:'short',timeStyle:'short'});
  function node(tag,className,text){const el=document.createElement(tag);if(className)el.className=className;if(text)el.textContent=text;return el;}
  function mount(container,{client,scope,userId,people}={}){
    if(!container)return ()=>{};
    instances.get(container)?.();
    container.replaceChildren();
    if(!client||typeof scope!=='string'||!scope||!userId)return ()=>{};
    const root=node('section','dalbu-chat');root.setAttribute('aria-label','Chat privado del ensayo');
    const head=node('h3',null,'Chat del ensayo'), state=node('p','dalbu-chat-state','Cargando chat…');
    state.setAttribute('role','status');state.setAttribute('aria-live','polite');
    const list=node('ol','dalbu-chat-list');list.setAttribute('aria-label','Últimos 75 mensajes del ensayo');
    const form=node('form','dalbu-chat-form'),label=node('label',null,'Mensaje privado para el equipo');
    const field=node('textarea');field.rows=2;field.maxLength=1200;field.required=true;field.placeholder='Escribí un mensaje…';
    label.append(field);const send=node('button','dalbu-chat-send','Enviar');send.type='submit';form.append(label,send);
    root.append(head,state,list,form);container.append(root);
    let disposed=false, allowed=false, subscribed=false, sending=false, syncing=false, queued=false, channel, timer;
    const rows=new Map();
    const off=()=>{field.disabled=!allowed;send.disabled=!allowed||sending;};
    function reject(text){allowed=false;rows.clear();list.replaceChildren();field.value='';state.textContent=text;off();}
    const eligible=row=>row&&row.scope===scope&&typeof row.id==='string'&&typeof row.body==='string';
    const time=row=>Date.parse(row.created_at)||0;
    function render(force=false){
      const atEnd=list.scrollHeight-list.scrollTop-list.clientHeight<28;
      const ordered=[...rows.values()].sort((a,b)=>time(a)-time(b)||a.id.localeCompare(b.id)).slice(-LIMIT);
      const all=ordered.map(row=>{
        const mine=row.author_id===userId, li=node('li',mine?'dalbu-chat-mine':null);
        const header=node('div','dalbu-chat-meta');
        const fallback=people instanceof Map?people.get(row.author_id):people&&Object.hasOwn(people,row.author_id)?people[row.author_id]:null;
        const name=row.author_name||(typeof fallback==='string'?fallback:'Integrante');
        header.append(node('strong',null,mine?'Vos':name));
        if(time(row)){const date=node('time',null,format.format(time(row)));date.dateTime=row.created_at;header.append(date);}
        li.append(header,node('p',null,row.body));return li;
      });
      if(!all.length)all.push(node('li','dalbu-chat-empty','Todavía no hay mensajes en este ensayo.'));
      const scroll=list.scrollTop;list.replaceChildren(...all);
      list.scrollTop=force||atEnd?list.scrollHeight:scroll;
    }
    function add(row){if(eligible(row)){rows.set(row.id,row);while(rows.size>LIMIT){const oldest=[...rows.values()].sort((a,b)=>time(a)-time(b)||a.id.localeCompare(b.id))[0];rows.delete(oldest.id);}render(row.author_id===userId);}}
    async function refresh(){
      if(disposed)return;
      if(syncing){queued=true;return;}
      syncing=true;
      try{
        const access=await client.rpc('dalbu_chat_can_read',{chat_scope:scope});
        if(disposed)return;
        if(access.error)throw access.error;
        if(!access.data){reject('No tenés acceso a este chat.');return;}
        const result=await client.from(TABLE).select(FIELDS).eq('scope',scope).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(LIMIT);
        if(disposed)return;
        if(result.error)throw result.error;
        allowed=true;rows.clear();for(const row of result.data||[])if(eligible(row))rows.set(row.id,row);render();off();
        state.textContent=subscribed?'En vivo · solo integrantes del ensayo':'Chat privado · sincronización periódica';
      }catch(error){
        if(!disposed){if(['42501','PGRST301','PGRST303'].includes(error?.code))reject('La sesión o el acceso al chat terminó.');
          else{allowed=false;rows.clear();list.replaceChildren();off();state.textContent='No se pudo conectar. Reintentando…';}}
      }finally{syncing=false;if(queued&&!disposed){queued=false;void refresh();}}
    }
    async function post(event){
      event.preventDefault();
      const body=field.value.trim();
      if(disposed||!allowed||sending||!body||body.length>1200)return;
      sending=true;off();
      try{
        const result=await client.rpc('dalbu_chat_send',{chat_scope:scope,message_text:body});
        if(disposed)return;
        if(result.error)throw result.error;
        if(field.value.trim()===body)field.value='';
        if(allowed)add(Array.isArray(result.data)?result.data[0]:result.data);
        state.textContent='Mensaje enviado.';
      }catch(error){if(!disposed){if(error?.code==='42501')reject('No tenés acceso a este chat.');
        else state.textContent=error?.code==='P0001'?'Esperá unos segundos antes de enviar otro mensaje.':'No se confirmó el envío. El texto quedó en el campo.';}}
      finally{sending=false;if(!disposed){off();if(allowed)field.focus();}}
    }
    function unmount(){if(disposed)return;disposed=true;clearInterval(timer);window.removeEventListener('online',refresh);form.removeEventListener('submit',post);if(channel)void Promise.resolve(client.removeChannel(channel)).catch(()=>{});rows.clear();field.value='';root.remove();if(instances.get(container)===unmount)instances.delete(container);}
    instances.set(container,unmount);
    form.addEventListener('submit',post);off();
    try{
      channel=client.channel('dalbu-chat:'+scope);
      channel.on('postgres_changes',{event:'INSERT',schema:'public',table:TABLE,filter:'scope=eq.'+scope},event=>{
        if(disposed||!eligible(event.new))return;
        if(allowed)add(event.new);
        if(syncing)queued=true;
      }).subscribe(next=>{if(!disposed){subscribed=next==='SUBSCRIBED';void refresh();}});
    }catch{ /* polling remains available */ }
    timer=setInterval(refresh,15000);window.addEventListener('online',refresh);void refresh();
    return unmount;
  }
  window.DalbuChat=Object.freeze({mount});
})();
