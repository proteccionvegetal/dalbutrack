/* DalbuTrack: descriptive summaries over explicit position inventory. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.dalbuAssessmentStats=api;})(globalThis,function(){
"use strict";
const key=x=>[x.block,x.row_no??x.row,x.plant].map(Number).join('/');
const statuses=new Set(['symptoms','clear','not_assessable']);
const isNumber=x=>typeof x==='number'&&Number.isFinite(x);
const severity=x=>isNumber(x)&&x>=0&&x<=100?x:null;
function latest(rows){
 const map=new Map();
 for(const r of rows){
  if(!statuses.has(r.status))continue;
  const k=key(r), old=map.get(k);
  const rank=x=>[x.observed_on||'',x.created_at||'',x.id||''].join('|');
  if(!old||rank(r)>rank(old))map.set(k,r);
 }
 return map;
}
function summary(inventory,records,include=()=>true){
 const map=records instanceof Map?records:latest(records);
 const unique=new Set();
 let total=0, symptomatic=0, clear=0, unavailable=0, pending=0, nSeverity=0, severitySum=0;
 for(const p of inventory){
   const k=key(p);
   if(!include(p)||unique.has(k))continue;
   unique.add(k); total++;
   const r=map.get(k);
   if(!r){pending++;continue;}
   if(r.status==='not_assessable'){unavailable++;continue;}
   if(r.status==='clear'){clear++;nSeverity++;continue;}
   symptomatic++;
   const s=severity(r.severity_pct);
   if(s!==null){nSeverity++;severitySum+=s;}
 }
 const assessed=clear+symptomatic;
 return {total,assessed,symptomatic,clear,unavailable,pending,incidence:assessed?100*symptomatic/assessed:null,nSeverity,missingSeverity:assessed-nSeverity,meanSeverity:nSeverity?severitySum/nSeverity:null};
}
return Object.freeze({key,latest,summary});
});
