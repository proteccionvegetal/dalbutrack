
(() => {
  'use strict';
  const get=id=>document.getElementById(id), login=get('sign-in'), trial=get('online-scope'), status=get('online-status'), out=get('sign-out'), app=document.querySelector('.dashboard'), liveForm=get('online-auth'), scopeForm=get('online-enter');
  const labels={
    'curasemillas/thiodicarb':'Curasemillas / Thiodicarb','curasemillas/clothianidin':'Curasemillas / Clothianidin',
    'curasemillas/tiametoxam':'Curasemillas / Tiametoxam','curasemillas/imidacloprid':'Curasemillas / Imidacloprid',
    infectivas:'Infectivas'
  };
  const config=window.DALBUTRACK_CONFIG||{};
  const enabled=/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(config.url||'')&&(/^sb_publishable_/.test(config.publishableKey||''));
  let db=null, dbLoad=null;
  const hasScope=scope=>Object.prototype.hasOwnProperty.call(labels,scope);
  let linked=null;
  let session=null, active=null, watcher=null, preview=false, generation=0, reloadTimer=0;
  let demoRows=[],demoPoints=[];
  const notify=(table,rows)=>window.dispatchEvent(new CustomEvent('dalbu:'+table,{detail:rows}));
  let sketch=null, releasePlantBridge=null, liveTeam=null;
  function mountLive(host,scope,ownExit=false){
    if(!session||!db||preview||!linked||!host)return;
    liveTeam=window.DalbuLive?.mount(host,{client:db,scope,scopeLabel:labels[scope],userId:session.user.id,name:linked.name,avatar:linked.avatar,signOut:ownExit?()=>void back():undefined});
  }
  function closeSketch(){
    if(!sketch)return;
    const current=sketch;sketch=null;releasePlantBridge?.();releasePlantBridge=null;
    if(current.open)current.close();
    current.remove();
  }
  function showSketch(){
    showPanel(false);login.hidden=true;login.inert=true;
    const dialog=document.createElement('dialog');dialog.id='infectivas-sketch';dialog.setAttribute('aria-label','Croquis 3D de Infectivas');
    const bar=document.createElement('div');bar.className='infectivas-sketch-bar';
    const heading=document.createElement('strong');heading.textContent='Infectivas';
    const back=document.createElement('button');back.type='button';back.textContent='Volver a ensayos';
    const frame=document.createElement('iframe');frame.title='Croquis 3D de Infectivas';frame.allowFullscreen=true;frame.src='./croquis-3d.html?embed=1&v=prerender1';
    const leave=()=>{if(session)void showScopes();else{stop(false);authView('login');}};
    back.addEventListener('click',leave);dialog.addEventListener('cancel',e=>{e.preventDefault();leave();});
    const actions=document.createElement('div');actions.className='dal-sketch-actions';actions.append(back);
    bar.append(heading,actions);dialog.append(bar,frame);document.body.append(dialog);sketch=dialog;
    mountLive(actions,'infectivas',true);
    releasePlantBridge=window.dalbuPlantBridge?.attach(frame,{db:session?db:null,preview});
    dialog.showModal();back.focus();
  }
  function stop(record=true){
    generation++;
    const leaving=liveTeam?.dispose({record});liveTeam=null;
    closeSketch();
    window.dalbuTeamRoster?.clear();window.dalbuAdmin?.clear();active=null;
    clearTimeout(reloadTimer);
    if(watcher&&db)void db.removeChannel(watcher);
    watcher=null;
    notify('monitoreos',[]);notify('puntos',[]);return leaving;
  }
  function showPanel(visible){
    app.hidden=!visible;app.inert=!visible;login.hidden=visible;login.inert=visible;out.hidden=!visible;
    get('online-status-label').textContent=preview?'Vista previa local':visible?'Conectando…':'DalbuTrack';
  }
  function open(scope){
    stop();
    if(scope==='infectivas'){showSketch();return;}
    active=scope;
    showPanel(true);
    get('online-scope-label').textContent=preview?'Demo · '+labels[scope]:labels[scope];
    if(preview){notify('monitoreos',demoRows);notify('puntos',demoPoints);return}
    mountLive(document.querySelector('.header-tools'),scope);
    if(session&&db)void window.dalbuAdmin?.activate(db,labels).catch(()=>{});
    if(session&&db)window.dalbuTeamRoster?.activate(scope,async selected_scope=>{
      const registry=await db.rpc('dalbu_owner_pending_roster');
      if(!registry.error&&Array.isArray(registry.data)&&registry.data.length&&linked?.name){
        const rows=registry.data.map(row=>({...row,is_pending:true}));
        const scoped=await db.rpc('dalbu_team_for_scope',{selected_scope});
        for(const row of scoped.data||[]){
          if(!row.is_self&&!String(row.display_name||'').endsWith(' · por activar'))rows.push(row);
        }
        rows.push({display_name:linked.name,is_self:true,avatar_data:linked.avatar||null});
        return {data:rows,allProfiles:true};
      }
      return db.rpc('dalbu_team_for_scope',{selected_scope});
    });
    const token=generation;
    const schedule=()=>{
      clearTimeout(reloadTimer);
      reloadTimer=setTimeout(()=>void refresh(token),140);
    };
    watcher=db.channel('dalbutrack-records-'+scope.replace('/','-'))
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'monitoreos',filter:'scope=eq.'+scope},schedule)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'puntos',filter:'scope=eq.'+scope},schedule)
      .subscribe(state=>{
        if(token!==generation)return;
        get('online-status-label').textContent=state==='SUBSCRIBED'?'En vivo':state==='CHANNEL_ERROR'||state==='TIMED_OUT'?'Sin conexión en vivo':'Conectando…';
        if(state==='SUBSCRIBED')schedule();
      });
    void refresh(token);
  }
  async function refresh(token=generation){
    if(!active||token!==generation||!db||!session)return;
    const scope=active;
    const results=await Promise.all(['monitoreos','puntos'].map(table=>db.from(table).select('*').eq('scope',scope).order('id',{ascending:false}).limit(table==='puntos'?30:300)));
    if(token!==generation)return;
    results.forEach((res,i)=>{if(!res.error)notify(i===0?'monitoreos':'puntos',res.data||[]);});
    if(results.some(r=>r.error))get('online-status-label').textContent='No se pudieron cargar registros';
  }
  window.dalbuStore=Object.freeze({ async add(table,data){
    if(!['monitoreos','puntos'].includes(table)||!active)throw Error('sin sesión');
    if(data.photo&&data.photo.length>125000)throw Error('Foto demasiado grande para esta prueba.');
    if(preview){
      if(table==='monitoreos'){demoRows=[data,...demoRows];notify(table,demoRows)}
      else{demoPoints=[data,...demoPoints];notify(table,demoPoints)}
      return;
    }
    if(!db||!session)throw Error('sin sesión');
    const token=generation;
    const {error}=await db.from(table).insert({...data,scope:active});
    if(error)throw Error('No se pudo guardar en Supabase.');
    await refresh(token);
  }});
  async function showScopes(){
    stop();showPanel(false);
    liveForm.hidden=!!session;get('online-activate').hidden=true;scopeForm.hidden=!session;
    status.textContent=session?'Buscando ensayos asignados…':'Ingresá con una cuenta habilitada para el ensayo.';
    if(!session)return;
    get('sign-heading').textContent='Elegí un ensayo asignado';
    const token=generation;
    const {data,error}=await db.from('trial_access').select('scope');
    if(token!==generation)return;
    const items=(data||[]).filter(e=>hasScope(e.scope));
    trial.replaceChildren(...items.map(e=>new Option(labels[e.scope],e.scope)));
    get('online-open').disabled=!!error||!items.length;
    status.textContent=error?'No se pudieron verificar las asignaciones.':items.length?'Elegí el ensayo que querés abrir.':'Esta cuenta todavía no tiene ensayos asignados.';
  }
  const activate=get('online-activate'), userField=get('online-username'), passField=get('online-password'), rememberField=get('online-remember');
  const rememberKey='dalbutrack-device-session-v25', sessionKey='dalbutrack-auth-v25';
  const memory=new Map();
  const local={
    get(k){try{return localStorage.getItem(k);}catch{return null;}},
    set(k,v){try{localStorage.setItem(k,v);return true;}catch{return false;}},
    remove(k){try{localStorage.removeItem(k);}catch{}}
  };
  let remember=local.get(rememberKey)==='yes', activationVerified=false, requestInFlight=false;
  const authStorage={
    getItem(k){return remember?local.get(k)??memory.get(k)??null:memory.get(k)??null;},
    setItem(k,v){if(remember&&local.set(k,v))memory.delete(k);else memory.set(k,v);},
    removeItem(k){memory.delete(k);local.remove(k);}
  };
  const hashArgs=new URLSearchParams(location.hash.slice(1));
  const legacyActivation=hashArgs.get('invite');
  if(hashArgs.has('equipo')||hashArgs.has('invite'))history.replaceState(null,'',location.pathname+location.search);
  const validToken=s=>/^(?:[a-f0-9]{56}|[a-f0-9]{64})$/.test(s||'');
  function resetStorage(){
    remember=false;
    authStorage.removeItem(sessionKey);
    authStorage.removeItem(sessionKey+'-code-verifier');
    authStorage.removeItem(sessionKey+'-user');
    local.remove(rememberKey);rememberField.checked=false;
  }
  function authView(view,message){
    showPanel(false);
    liveForm.hidden=view!=='login';activate.hidden=view!=='activate';scopeForm.hidden=true;
    get('sign-heading').textContent=view==='activate'?'Activá tu cuenta':'Ingresá a DalbuTrack';
    status.textContent=message|| (view==='activate'?'Usá el código que te dio la administración.':'Entrá con tu usuario y contraseña.');
  }
  async function assignProfile(s){
    if(!s?.user?.id)throw Error('Sesión no disponible.');
    const {data,error}=await db.rpc('dalbu_me');
    if(error||!Array.isArray(data)||!data[0]?.username||!data[0]?.display_name)throw Error('No se pudo cargar tu perfil.');
    linked={name:data[0].display_name, avatar:data[0].avatar_data, username:data[0].username};
    return linked;
  }
  function getDb(){
    if(db)return Promise.resolve(db);
    if(dbLoad)return dbLoad;
    dbLoad=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='./vendor/supabase.js';
      const timer=setTimeout(()=>{script.remove();reject(new Error('Tiempo de espera agotado'));},12000);
      script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error('No se pudo cargar la conexión'));};
      script.onload=()=>{clearTimeout(timer);try{
        db=window.supabase.createClient(config.url,config.publishableKey,{auth:{persistSession:true,storage:authStorage,storageKey:sessionKey,detectSessionInUrl:false}});
        db.auth.onAuthStateChange((event,newSession)=>{
          if(event==='TOKEN_REFRESHED'&&session&&newSession?.user?.id===session.user.id)session=newSession;
          if(event==='SIGNED_OUT'&&session){
           session=null;linked=null;resetStorage();stop(false);authView('login','La sesión terminó. Ingresá de nuevo.');
          }
        });
        resolve(db);
      }catch(error){script.remove();reject(error);}};
      document.head.append(script);
    }).catch(error=>{dbLoad=null;throw error;});
    return dbLoad;
  }
  async function restore(){
    rememberField.checked=remember;
    if(!remember||!enabled){authView('login');return;}
    authView('loading','Restaurando tu sesión…');
    try{
      const client=await getDb();
      const {data,error}=await client.auth.getSession();
      if(error||!data?.session){resetStorage();authView('login');return;}
      const verified=await client.auth.getUser();
      if(verified.error||verified.data?.user?.id!==data.session.user?.id)throw Error('No se pudo verificar la sesión.');
      await assignProfile(data.session);session=data.session;await showScopes();
    }catch{authView('login','No se pudo restaurar la sesión. Ingresá de nuevo.');}
  }
  liveForm.onsubmit=async e=>{
    e.preventDefault();if(!enabled||requestInFlight)return;
    const username=userField.value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,'.');
    if(!/^[a-z0-9][a-z0-9._-]{1,39}$/.test(username)){status.textContent='Revisá tu usuario.';return;}
    const password=passField.value, keep=rememberField.checked;
    if(!password)return;
    const button=get('online-signin');
    requestInFlight=true;button.disabled=true;status.textContent='Ingresando…';
    try{
      const client=await getDb();
      const result=await fetch(config.url+'/functions/v1/dalbu-login',{
       method:'POST',headers:{'Content-Type':'application/json','apikey':config.publishableKey,'Authorization':'Bearer '+config.publishableKey},
       body:JSON.stringify({username,password}),credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(16000)
      });
      if(!result.ok){
        status.textContent=result.status===429?'Demasiados intentos. Esperá unos minutos.':result.status===401?'Usuario o contraseña incorrectos.':'El servicio de ingreso no está disponible ahora.';
        return;
      }
      const data=await result.json();
      if(typeof data.access_token!=='string'||typeof data.refresh_token!=='string')throw Error('Sesión no disponible.');
      resetStorage();
      rememberField.checked=keep;
      remember=rememberField.checked&&local.set(rememberKey,'yes');
      const auth=await client.auth.setSession({access_token:data.access_token,refresh_token:data.refresh_token});
      if(auth.error||!auth.data?.session)throw Error('No se pudo iniciar sesión.');
      await assignProfile(auth.data.session);session=auth.data.session;
      if(window.PasswordCredential&&navigator.credentials?.store){
        try{void navigator.credentials.store(new PasswordCredential({id:username,password,name:linked.name})).catch(()=>{});}catch{}
      }
      passField.value='';await showScopes();
    }catch(err){
      if(!session){resetStorage();if(db)await db.auth.signOut({scope:'local'}).catch(()=>{});}
      status.textContent=err?.name==='TimeoutError'?'La conexión tardó demasiado. Volvé a intentar.':'No se pudo completar el ingreso. Volvé a intentar.';
    }finally{passField.value='';requestInFlight=false;button.disabled=false;}
  };
  get('online-activate-open').onclick=()=>{if(!requestInFlight){passField.value='';authView('activate');}};
  get('online-activate-back').onclick=async()=>{
    if(requestInFlight)return;
    if(activationVerified&&db){activationVerified=false;await db.auth.signOut({scope:'local'}).catch(()=>{});}
    activate.reset();get('activation-code').readOnly=false;authView('login');
  };
  activate.onsubmit=async e=>{
    e.preventDefault();if(!enabled||requestInFlight)return;
    const code=get('activation-code'), p=get('activation-password'), again=get('activation-repeat');
    const activationCode=code.value.trim().toLowerCase();
    if(!activationVerified&&!validToken(activationCode)){status.textContent='Revisá el código de activación.';return;}
    if(p.value!==again.value||p.value.length<12){status.textContent='Elegí una contraseña de 12 caracteres o más y repetila igual.';return;}
    const b=activate.querySelector('button[type=submit]');requestInFlight=true;b.disabled=true;status.textContent='Activando…';
    try{
      const client=await getDb();
      if(!activationVerified){
        resetStorage();
        const {data,error}=await client.auth.verifyOtp({token_hash:activationCode,type:'invite'});
        if(error||!data?.session){status.textContent='El código no sirve, venció o ya se usó.';return;}
        activationVerified=true;code.readOnly=true;
      }
      const updated=await client.auth.updateUser({password:p.value});
      if(updated.error){status.textContent='No se pudo guardar esa contraseña. Probá con otra.';return;}
      const signed=await client.auth.getSession();
      const profile=await assignProfile(signed.data?.session);
      activationVerified=false;code.readOnly=false;await client.auth.signOut({scope:'local'});linked=null;
      activate.reset();userField.value=profile.username;
      authView('login','Cuenta activada. Tu usuario es '+profile.username+'. Ahora ingresá con tu contraseña.');
    }catch{status.textContent='No se pudo completar la activación. Si la cuenta ya está activa, volvé a Ingresar.';}
    finally{requestInFlight=false;b.disabled=false;}
  };
  scopeForm.onsubmit=e=>{e.preventDefault();if(session&&hasScope(trial.value))open(trial.value);};
  const back=async()=>{
    const departure=stop();const wasSignedIn=!!session;session=null;linked=null;authView('login','Cerrando sesión…');
    liveForm.hidden=true;
    if(departure)await Promise.race([departure,new Promise(resolve=>setTimeout(resolve,2500))]);
    try{if(db&&wasSignedIn)await db.auth.signOut({scope:'local'});}
    finally{resetStorage();passField.value='';authView('login','Sesión cerrada.');}
  };
  out.onclick=back;get('online-logout').onclick=back;
  get('online-switch').onclick=()=>{if(session)void showScopes();};
  get('online-signin').disabled=!enabled;
  if(validToken(legacyActivation)){get('activation-code').value=legacyActivation;authView('activate');}
  else void restore();
})();
