(function(root){
 'use strict';
 const header=['Tratamiento','Ronda','Horas desde la primera ronda','Macetas leídas (n)','Macetas previstas','Cobertura (%)','Insectos encontrados (n)','Vivos','Muertos confirmados','No encontrados','Mortalidad entre encontrados (%)','Estado'];
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const pct=v=>v===null?null:Math.round(v*100)/100;
 function snapshot(o,planned=[]){
  const roundMap=new Map(o.rounds);
  if(o.scale==='clock'||!roundMap.size)for(const [t,label] of planned)if(!roundMap.has(t))roundMap.set(t,label);
  const rounds=[...roundMap].sort((a,b)=>a[0]-b[0]),base=rounds[0]?.[0]??0;
  const labels=[...o.labels], testigo=labels.findIndex(([id])=>id===o.controlId);
  if(testigo>0)labels.unshift(labels.splice(testigo,1)[0]);
  const groups=new Map(o.summary.map(x=>[JSON.stringify([x.id,x.minute]),x]));
  const series=labels.map(([id,label])=>({id,label,points:rounds.map(([t,when])=>{
   const g=groups.get(JSON.stringify([id,t])), common=[label,when,(t-base)/60];
   return g?[...common,g.pots,5,20*g.pots,g.seen,g.alive,g.dead,g.missing,pct(g.pct),g.seen===0?'Ningún insecto encontrado':g.pots<5?'Lectura parcial':'Completa']:[...common,0,5,0,null,null,null,null,null,'Sin lectura'];
  })}));
  return {rows:[header,...series.flatMap(x=>x.points)],series,controlId:o.controlId,excluded:o.excluded};
 }
 function plot(series,control){
  const items=control&&control!==series?[control,series]:[series], max=series.points.at(-1)?.[2]||1;
  const x=t=>45+520*t/max,y=p=>165-1.4*p;
  let graph=[0,25,50,75,100].map(p=>'<path stroke="#c8d9ce" d="M45 '+y(p)+'H565"/><text x="39" y="'+(y(p)+4)+'" text-anchor="end">'+p+'%</text>').join('');
  for(const l of items){
   let previous=null;
   const color=l===control?'#333':'#14674a';
   for(const r of l.points){
    if(r[10]===null){previous=null;continue;}
    const xx=x(r[2]),yy=y(r[10]);
    if(previous)graph+='<path fill="none" stroke="'+color+'" stroke-width="2" '+(l===control?'stroke-dasharray="6 4"':'')+'d="M'+previous.join(' ')+'L'+xx+' '+yy+'"/>';
    graph+='<circle fill="'+color+'" cx="'+xx+'" cy="'+yy+'" r="3"><title>'+esc(l.label+' · '+r[1]+' · '+r[10]+'% · '+r[3]+'/5 macetas')+'</title></circle>';
    previous=[xx,yy];
   }
  }
  return '<figure><h3>'+esc(series.label)+(control&&series!==control?' frente a '+esc(control.label):'')+'</h3><svg viewBox="0 0 600 204" role="img" aria-label="Mortalidad entre encontrados por hora"><g fill="#26372e" font-size="11">'+graph+'<text x="45" y="181">0 h</text><text x="565" y="181" text-anchor="end">'+max+' h</text><text x="300" y="198" text-anchor="middle">Horas desde la primera ronda incluida</text></g></svg></figure>';
 }
 function report(d,{scope='',simulated=false,created=''}={}){
  const [head,...rows]=d.rows, control=d.series.find(x=>x.id===d.controlId), others=d.series.filter(x=>x!==control&&x.points.some(r=>r[3]>0));
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MambrinCidex · Informe para tesis</title><style>body{font:15px system-ui,sans-serif;color:#22342b;max-width:1100px;margin:auto;padding:1rem}h1,h2,h3{color:#154c36}figure{margin:1rem 0;padding:.5rem;border:1px solid #dbe7df;break-inside:avoid}svg{display:block;width:min(100%,680px)}.scroll{overflow:auto}table{font-size:.84rem;border-collapse:collapse}th,td{padding:.3rem;border:1px solid #cbd8cf}th{background:#e6f0e9;text-align:left}@media print{@page{size:A4 landscape;margin:10mm}thead{display:table-header-group}tr{break-inside:avoid}.scroll{overflow:visible}}</style></head><body>'+
   '<h1>MambrinCidex · Resumen para tesis</h1><p>'+esc(scope)+(simulated?' · DATOS FICTICIOS, NO USAR COMO RESULTADOS':'')+'</p><p>'+esc(created)+'</p>'+
   '<p>Incluye lecturas confirmadas de horarios comparables. Excluye borradores, perfiles, notas, fotos e insectos extra.'+(d.excluded?' Lecturas excluidas por horario no comparable: '+d.excluded+'.':'')+'</p>'+
   '<p>«—» indica dato faltante o mortalidad no calculable, no un cero. Mortalidad descriptiva: muertos confirmados ÷ (vivos + muertos). Los no encontrados se informan aparte. Testigo: gris punteado; tratamiento: verde.</p>'+
   '<h2>Curvas por tratamiento</h2>'+((others.length?others:control?[control]:[]).map(x=>plot(x,control)).join('')||'<p>Sin puntos calculables.</p>')+
   '<h2>Cobertura y observaciones por ronda</h2><div class="scroll"><table><thead><tr>'+head.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x===null?'—':x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></body></html>';
 }
 const api={snapshot,report};if(typeof module==='object'&&module.exports)module.exports=api;else root.MambrinThesisReport=Object.freeze(api);
})(globalThis);
