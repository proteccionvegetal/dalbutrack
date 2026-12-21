import {test} from 'node:test';
import assert from 'node:assert/strict';
import {conectarEnsayo} from '../dalbuseed/comun.mjs';

const id='10000000-0000-0000-0000-000000000000';
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test('dos sesiones comparten la última revisión y se ponen al día al reconectar',async()=>{
  const db={revision:0,estado:{count:0}}, canales=new Set();
  function sesión(){
    const red=new EventTarget(), pagina=new EventTarget();
    red.navigator={onLine:true};
    let revision, count, label, reads=0, writes=0;
    const c={event:null,status:null,on(_,filter,cb){assert.equal(filter.filter,'ensayo_id=eq.'+id);this.event=cb;return this;},subscribe(cb){this.status=cb;canales.add(this);}};
    const client={
      channel:()=>c,
      removeChannel:async channel=>canales.delete(channel),
      from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>{reads++;return {data:{...db}};}})})}),
      rpc:async (_,args)=>{
        writes++;
        if(args.p_revision!==db.revision)return {error:{code:'40001'}};
        db.revision++;db.estado=args.p_estado;
        for(const cb of canales)if(cb!==c)cb.event({eventType:'UPDATE'});
        return {data:db.revision};
      }
    };
    const sync=conectarEnsayo(client,id,{red,pagina,intervalo:60000,validar:x=>x,onStatus:x=>{label=x;},onSnapshot:(x,r)=>{count=x.count;revision=r;}});
    return {red,c,sync,get:()=>[revision,count],reads:()=>reads,writes:()=>writes,label:()=>label};
  }
  const pc=sesión(), cel=sesión();
  try{
    await Promise.all([pc.sync.iniciar(),cel.sync.iniciar()]);
    pc.c.status('SUBSCRIBED');cel.c.status('SUBSCRIBED');await flush();
    await pc.sync.guardar({count:1},0);await flush();
    assert.deepEqual(cel.get(),[1,1]);
    assert.equal(cel.label(),'En vivo');
    cel.red.navigator.onLine=false;cel.red.dispatchEvent(new Event('offline'));
    assert.equal(cel.label(),'Sin internet');
    await assert.rejects(cel.sync.guardar({count:99},1),/No hay internet/);
    assert.equal(cel.writes(),0);
    canales.delete(cel.c);
    await pc.sync.guardar({count:2},1);
    assert.deepEqual(cel.get(),[1,1]);
    cel.red.navigator.onLine=true;cel.red.dispatchEvent(new Event('online'));
    await assert.rejects(cel.sync.guardar({count:99},1),/se actualice/);
    await flush();
    assert.deepEqual(cel.get(),[2,2]);
    await assert.rejects(cel.sync.guardar({count:99},1),/última lectura/);
    const reads=cel.reads();
    await cel.sync.cerrar();
    cel.red.dispatchEvent(new Event('online'));
    await flush();
    assert.equal(cel.reads(),reads);
  }finally{await pc.sync.cerrar();await cel.sync.cerrar();}
});
