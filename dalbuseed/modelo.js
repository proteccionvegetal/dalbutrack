globalThis.Espomero = (() => {
'use strict';
const products={'thiodicarb':'Thiodicarb','clothianidin':'Clothianidin','tiametoxam':'Tiametoxam','imidacloprid':'Imidacloprid'};
const groups={alta:'Dosis alta',baja:'Dosis baja',testigo:'Testigo'};
const stages=['VE','V1','V2','V3'], states={viva_planta:'Viva en planta',viva_fuera:'Viva fuera de planta',muerta:'Muerta',debil:'Débil',debil_planta:'Viva en planta · débil',debil_fuera:'Viva fuera de planta · débil',viva:'Viva',muerta_planta:'Muerta en la planta'};
const every=(start,step,count,d)=>Array.from({length:count},(_,i)=>({d,h:start+i*step}));
const daily=(first,last)=>Array.from({length:last-first+1},(_,i)=>({d:first+i,h:(first+i)*24}));
const ve=[...every(2,2,12,1),...every(28,4,6,2),...daily(3,7)];
const v1=[...every(4,4,6,1),...daily(2,7)];
const copy=list=>list.map(r=>({...r}));
const oldVE=[...every(2,2,12,1),{d:2,h:28},...[3,4,5,6,7].map(d=>({d,h:(d-1)*24}))];
const oldVE2=[...oldVE.slice(0,12),{d:2,h:26},...oldVE.slice(12)];
const pots=Array.from({length:15},(_,i)=>i+1);
const key=({p,s,h,g,n})=>[p,s,h,g,n].join('|');
const init=()=>({protocol2:true,dates:{VE:'',V1:'',V2:'',V3:''},user:'',plan:{VE:copy(ve),V1:copy(v1),V2:daily(1,7),V3:daily(1,7)},rows:{}});
function roundPlan(raw){
 if(!Array.isArray(raw)||raw.length>240)return [];
 return Array.from(new Map(raw.filter(({d,h}={})=>Number.isInteger(d)&&d>=1&&d<=30&&Number.isInteger(h)&&h>=0&&h<=720).map(r=>[r.h,{d:r.d,h:r.h}])).values()).sort((a,b)=>a.h-b.h);
}
function parsePlan(value){
 if(!value.trim())return [];
 const rows=value.split(/[\n;]+/).map(line=>{
  const m=line.trim().match(/^([1-9]\d*)\s*:\s*(\d+(?:\s*,\s*\d+)*)$/);
  if(!m)throw Error('Usá el formato «día: horas desde inicio», por ejemplo 1: 2, 4, 6.');
  return m[2].split(',').map(h=>({d:Number(m[1]),h:Number(h)}));
 }).flat();
 const out=roundPlan(rows);
 if(out.length!==rows.length)throw Error('Revisá las horas repetidas y los días fuera del rango 1 a 30.');
 return out;
}
const planText=plan=>[...new Set(plan.map(r=>r.d))].map(d=>d+': '+plan.filter(r=>r.d===d).map(r=>r.h).join(', ')).join('\n');
function valid(r){return !!r&&Object.hasOwn(products,r.p)&&stages.includes(r.s)&&Number.isInteger(r.h)&&r.h>=0&&r.h<=720&&Number.isInteger(r.d)&&r.d>=1&&r.d<=30&&Object.hasOwn(groups,r.g)&&pots.includes(r.n)&&Object.hasOwn(states,r.state)&&typeof r.at==='string'&&Number.isFinite(Date.parse(r.at));}
function decode(raw){
 const base=init();if(!raw)return base;
 const p=JSON.parse(raw);if(!p||typeof p!=='object')throw Error('Datos locales inválidos');
 for(const s of stages)if(Array.isArray(p.plan?.[s]))base.plan[s]=roundPlan(p.plan[s].filter(x=>x&&typeof x==='object'));
 for(const s of stages){const start=p.dates?.[s]??(s==='VE'?p.date:undefined);if(typeof start==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(start))base.dates[s]=start;}
 base.user=typeof p.user==='string'?p.user.slice(0,60):'';
 for(const r of Object.values(p.rows??{}))if(valid(r))base.rows[key(r)]={p:r.p,s:r.s,h:r.h,d:r.d,g:r.g,n:r.n,state:r.state,at:r.at,user:String(r.user??'').slice(0,60),note:String(r.note??'').slice(0,220)};
 if(!p.protocol2){
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const stored=Object.values(base.rows);
  // Do not reinterpret a round that was used in an earlier preview.
  if(!stored.some(r=>r.s==='VE')&&(same(base.plan.VE,oldVE)||same(base.plan.VE,oldVE2)))base.plan.VE=copy(ve);
  if(!stored.some(r=>r.s==='V1')&&base.plan.V1.length===0)base.plan.V1=copy(v1);
  for(const stage of ['V2','V3'])if(!stored.some(r=>r.s===stage)&&!base.plan[stage].length)base.plan[stage]=daily(1,7);
 }
 return {...base,protocol2:true};
}
const makeRow=(sel,status,user,note,at=new Date().toISOString())=>{
 const r={...sel,state:status,user:user.trim().slice(0,60),note:note.trim().slice(0,220),at};
 if(!valid(r))throw Error('Elegí una ronda, una maceta y un estado válidos.');
 return r;
};
const potKey=({p,s,g,n})=>[p,s,g,n].join('|');
const isDead=state=>state==='muerta'||state==='muerta_planta';
const isWeak=state=>['debil','debil_planta','debil_fuera'].includes(state);
const posicionViva=state=>state==='debil_planta'?'viva_planta':state==='debil_fuera'?'viva_fuera':state;
const conDebilidad=(state,debil)=>state==='viva_planta'?(debil?'debil_planta':state):state==='viva_fuera'?(debil?'debil_fuera':state):null;
function firstDeaths(rows){
 const first=new Map();
 for(const r of Object.values(rows))if(isDead(r.state)){
  const k=potKey(r);if(!first.has(k)||r.h<first.get(k))first.set(k,r.h);
 }
 return first;
}
const retired=(first,q)=>Number.isInteger(q.h)&&(first.get(potKey(q))??Infinity)<q.h;
function potState(saved,draft,prior){
 const state=saved||draft||(isWeak(prior)?prior:'');
 return isDead(state)?'muerta':state;
}
const activePots=(first,q)=>pots.filter(n=>!retired(first,{...q,n}));
const missing=(rows,q,first=firstDeaths(rows))=>activePots(first,q).filter(n=>!rows[key({...q,n})]);
const remaining=(rows,q,drafts,first=firstDeaths(rows))=>missing(rows,q,first).filter(n=>!drafts.get(key({...q,n}))?.state);
function makeBatch(rows,q,drafts,user){
 const need=missing(rows,q);
 if(!need.length||remaining(rows,q,drafts).length)throw Error('Todavía no hay un tratamiento completo para guardar.');
 return need.map(n=>{
  const c={...q,n},d=drafts.get(key(c));
  return makeRow(c,d.state,user,d.note??'',d.at);
 });
}
const previous=(rows,q)=>Object.values(rows).filter(r=>r.p===q.p&&r.s===q.s&&r.g===q.g&&r.n===q.n&&r.h<q.h).sort((a,b)=>b.h-a.h)[0];
const summarize=(list)=>{
 const dead=list.filter(r=>isDead(r.state)).length,weak=list.filter(r=>isWeak(r.state)).length;
 return {n:list.length,dead,weak,alive:list.length-dead,percent:list.length?100*dead/list.length:null};
};
function when(base,h){
 if(!base)return '';
 const stamp=Date.parse(base+':00Z');
 if(!Number.isFinite(stamp))return '';
 return new Intl.DateTimeFormat('es-AR',{dateStyle:'short',timeStyle:'short',timeZone:'UTC'}).format(stamp+h*3600000);
}
function csv(rows){
 const safe=x=>{let s=String(x??'');if(/^[\s\u0000-\u001f]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 return '\ufeff'+[['Principio activo','Estado fenológico','Día','Horas desde inicio','Tratamiento','Maceta','Estado del insecto','Registró','Captura UTC','Nota'],...rows.map(r=>[products[r.p],r.s,r.d,r.h,groups[r.g],r.n,states[r.state],r.user,r.at,r.note])].map(row=>row.map(safe).join(';')).join('\r\n');
}
return {products,groups,stages,states,ve,v1,pots,key,init,parsePlan,planText,decode,makeRow,missing,remaining,makeBatch,previous,isDead,isWeak,posicionViva,conDebilidad,potState,firstDeaths,retired,activePots,summarize,when,csv};
})();
