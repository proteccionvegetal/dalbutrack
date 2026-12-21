// Solo para el interceptor local --sesion. Un módulo no puede abrir su propio cliente.
window.supabase={createClient(url){
 if(window!==parent||window.clientePrueba)throw Error('Se intentó crear otro cliente');
 if(url!==window.DALBUTRACK_CONFIG.url)throw Error('Proyecto inesperado');
 window.clientePrueba={logins:0,lecturas:[]};
 let logged=false;
 const check=()=>{if(!logged)throw Error('Sesión requerida');};
 const seed='11111111-0000-4000-9000-000000000001';
 const other='11111111-0000-4000-9000-000000000002';
 return {
  auth:{
   onAuthStateChange(){},
   async signInWithPassword(){logged=true;window.clientePrueba.logins++;return {data:{user}}},
   async getUser(){check();return {data:{user}}},
   async signOut(){logged=false}
  },
  rpc(...args){check();return queryTest(...args)},
  channel(){check();return {on(){return this},subscribe(){}}},
  removeChannel(){},
  from(table){
   check();
   const member=table==='dalbuseed_integrantes';
   if(!member&&table!=='dalbuseed_ensayos')throw Error('Tabla no prevista');
   let id;
   return {
    select(){return this},not(){return this},
    eq(k,v){id=v;return this},
    get data(){return member&&id===user.id?[{ensayo_id:seed,rol:'lectura'}]:[]},
    limit(){return {data:this.data}},
    order(){return {data:[{id:seed,nombre:'Prueba habilitada',producto:'thiodicarb'},
      {id:other,nombre:'Prueba sin permiso',producto:'tiametoxam'}]}},
    maybeSingle(){
     window.clientePrueba.lecturas.push(id);
     if(id!==seed)throw Error('Producto no autorizado');
     return {data:{revision:1,estado:{}}};
    }
   };
  }
 };
}};
