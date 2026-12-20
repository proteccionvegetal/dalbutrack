'use strict';
(() => {
const groups=Object.freeze([
 Object.freeze(['Inicio',Object.freeze(['SEMILLA','VE'])]),
 Object.freeze(['Vegetativos',Object.freeze([...Array.from({length:22},(_,i)=>'V'+(i+1)),'VT'])]),
 Object.freeze(['Reproductivos',Object.freeze(Array.from({length:6},(_,i)=>'R'+(i+1)))])
]);
const codes=Object.freeze(groups.flatMap(([,entries])=>entries));
const allowed=new Set(codes);
const names=Object.freeze({SEMILLA:'Semilla',VE:'VE · Emergencia',VT:'VT · Panoja',R1:'R1 · Floración y sedas',R2:'R2 · Grano ampolla',R3:'R3 · Grano lechoso',R4:'R4 · Grano pastoso',R5:'R5 · Grano dentado',R6:'R6 · Madurez fisiológica'});
function normalize(value){
 if(typeof value!=='string')return null;
 const s=value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
 if(allowed.has(s))return s;
 if(['EMERGENCIA','VEGETATIVO EMERGENCIA'].includes(s))return 'VE';
 if(['SEMILLA (SIN SEMBRAR)','SIN SEMBRAR'].includes(s))return 'SEMILLA';
 if(['PANOJA','PANOJAMIENTO','PANOJADO'].includes(s))return 'VT';
 const match=s.match(/^([VR])\s*[-._]?\s*0*(\d{1,2})(?=$|\s+|[·:])/);
 const simple=match?match[1]+Number(match[2]):s.replace(/\s+/g,'');
 return allowed.has(simple)?simple:null;
}
function populate(select,empty){
 select.replaceChildren();
 if(empty)select.add(new Option(empty,''));
 for(const [name,entries] of groups){
  const group=document.createElement('optgroup');group.label=name;
  group.append(...entries.map(k=>new Option(names[k]||k,k)));select.append(group);
 }
}
const app=Object.freeze({codes,groups,normalize,populate});
globalThis.DalbuStages=app;
if(typeof module!=='undefined'&&module.exports)module.exports=app;
})();
