// Dependencies intentionally injectable for an offline test.
export function crearHandler({origin,admin,publicAuth}){
 const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'apikey, authorization, content-type, x-client-info',
  'Cache-Control':'no-store','Content-Type':'application/json','Vary':'Origin'};
 const send=(status,body)=>new Response(JSON.stringify(body),{status,headers});
 const rechazado=()=>send(400,{error:'El enlace venció, ya se usó o no corresponde. Pedile otro al administrador.'});
 const encoder=new TextEncoder();
 async function json(req){
  if(!req.body||!/application\/json\b/i.test(req.headers.get('content-type')||''))throw Error();
  const reader=req.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let bytes=0, str='';
  try{
   for(;;){
    const {done,value}=await reader.read();if(done)break;
    bytes+=value.length;if(bytes>2048){await reader.cancel();throw Error();}
    str+=decoder.decode(value,{stream:true});
   }
   str+=decoder.decode();return JSON.parse(str);
  }finally{reader.releaseLock();}
 }
 return async req=>{
  if(req.headers.get('origin')!==origin)return send(403,{error:'Origen no autorizado.'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return send(405,{error:'Método no válido.'});
  let p;
  try{p=await json(req);}catch{return send(400,{error:'Solicitud no válida.'});}
  if(typeof p?.codigo!=='string'||!/^[a-f0-9]{64}$/.test(p.codigo))return rechazado();
  if(typeof p.password!=='string'||p.password.length<12||encoder.encode(p.password).length>72)
   return send(400,{error:'Elegí una contraseña de al menos 12 caracteres y hasta 72 bytes.'});
  let inv=null, terminado=false;
  try{
   const claim=await admin.rpc('dalbu_reclamar_inscripcion',{p_codigo:p.codigo});
   const a=claim.data?.[0];
   if(claim.error||typeof a?.correo!=='string'||typeof a?.perfil_id!=='string'||typeof a?.intento!=='string')return rechazado();
   inv=a;
   const created=await admin.auth.admin.createUser({
    email:inv.correo,password:p.password,email_confirm:true,
    app_metadata:{dalbu_enrollment:inv.perfil_id}
   });
   if(created.error?.code==='weak_password')
    return send(400,{error:'Esa contraseña no cumple los requisitos. Probá otra más fuerte.'});
   let user=created.data?.user;
   // A request could be interrupted between Auth creation and binding. On retry
   // prove the same invitation and password; never change an existing password.
   if(created.error?.code==='email_exists'||created.error?.code==='user_already_exists'){
    const auth=publicAuth();
    const check=await auth.auth.signInWithPassword({email:inv.correo,password:p.password});
    if(!check.error&&check.data?.user?.app_metadata?.dalbu_enrollment===inv.perfil_id){
     user=check.data.user;
     await auth.auth.signOut({scope:'local'}).catch(()=>{});
    }
   }
   if(user?.app_metadata?.dalbu_enrollment!==inv.perfil_id)return rechazado();
   const link=await admin.rpc('dalbu_finalizar_inscripcion',{p_perfil:inv.perfil_id,p_intento:inv.intento,p_uid:user.id});
   if(link.error||link.data!==true)return send(503,{error:'No se terminó de activar. Reintentá con este mismo enlace y contraseña.'});
   terminado=true;return send(200,{ok:true,usuario:inv.usuario});
  }catch{return send(503,{error:'No se pudo procesar. Reintentá con el mismo enlace y contraseña.'});}
  finally{if(inv&&!terminado)await admin.rpc('dalbu_liberar_inscripcion',{p_perfil:inv.perfil_id,p_intento:inv.intento}).catch(()=>{});}
 };
}
