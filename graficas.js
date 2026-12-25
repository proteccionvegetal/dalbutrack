(() => {
 'use strict';
 const NS='http://www.w3.org/2000/svg';
 const node=(tag,txt)=>{const x=document.createElement(tag);if(txt!=null)x.textContent=txt;return x};
 const svg=(tag,attrs={},txt)=>{
  const x=document.createElementNS(NS,tag);
  for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);
  if(txt!=null)x.textContent=txt;return x;
 };
 const button=(text,fn)=>{const b=node('button',text);b.type='button';b.onclick=fn;return b};
 const palettes={
  Campo:['#165943','#b15218','#614792','#1e7798','#ad385d','#887333'],
  Ciruela:['#71366d','#c43c68','#267971','#3757a4','#985b28','#486437'],
  Contraste:['#0072b2','#d55e00','#009e73','#cc79a7','#785aa1','#222222']
 };
 const label=(n)=>Number(n.toFixed(3)).toLocaleString('es-AR');
 function draw(series,style){
  const W=1100,H=650+Math.ceil(series.length/2)*42;
  const left=112,top=107,bottom=525,right=1044;
  const root=svg('svg',{viewBox:'0 0 '+W+' '+H,width:W,height:H,role:'img','aria-label':style.title,
    'font-family':style.font,'font-size':style.size,fill:style.ink});
  root.append(svg('rect',{width:W,height:H,fill:style.bg}));
  const text=(x,y,value,attrs={})=>{
   const obj=svg('text',{x,y,'text-anchor':'middle',...attrs},value);
   root.append(obj);return obj;
  };
  text(550,42,style.title,{'font-weight':700,'font-size':+style.size+10});
  text(550,76,style.subtitle,{'font-size':style.size});
  const points=series.flatMap(s=>s.values),xs=[...new Set(points.map(p=>p.x))].sort((a,b)=>a-b);
  const max=style.percent?100:Math.max(1,...points.map(p=>p.y??0))*1.06;
  const dx=xs.at(-1)-xs[0]||1;
  const x=n=>xs.length===1?(left+right)/2:left+(n-xs[0])*(right-left)/dx;
  const y=n=>bottom-n/max*(bottom-top);
  const line=(x1,y1,x2,y2,stroke,width=1)=>root.append(svg('line',{x1,y1,x2,y2,stroke,'stroke-width':width}));
  for(let i=0;i<=4;i++){
   const v=max*i/4;
   if(style.grid)line(left,y(v),right,y(v),style.ink+'33');
   text(left-14,y(v)+6,label(v),{'text-anchor':'end'});
  }
  line(left,top,left,bottom,style.ink,1.5);line(left,bottom,right,bottom,style.ink,1.5);
  let last=-Infinity;
  for(const t of xs){
   if(x(t)-last<120||t!==xs.at(-1)&&x(xs.at(-1))-x(t)<120)continue;
   last=x(t);text(x(t),bottom+31,label(t));
  }
  const unit=(axis,u)=>axis+(u?' ('+u+')':'');
  text(570,607,unit(style.x,style.xunit),{'font-weight':600});
  text(0,0,unit(style.y,style.yunit),{transform:'translate(28 316) rotate(-90)','font-weight':600});
  series.forEach((s,i)=>{
   const color=style.colors[i],name=style.labels[i];
   const lx=86+(i%2)*510,ly=655+Math.floor(i/2)*42;
   if(style.legend){
    line(lx-30,ly-6,lx-6,ly-6,color,5);
    const item=text(lx,ly,name,{'text-anchor':'start'});
    if(name.length>32){item.setAttribute('textLength','440');item.setAttribute('lengthAdjust','spacingAndGlyphs')}
   }
   let prev=null;
   for(const [j,p] of s.values.entries()){
    if(!Number.isFinite(p.y)){prev=null;continue}
    const a=x(p.x),b=y(p.y),r=+style.radius;
    if(prev&&style.kind!=='Puntos')line(prev[0],prev[1],a,b,color,style.width);
    if(style.kind!=='Líneas'||!prev&&!Number.isFinite(s.values[j+1]?.y)){
     const symbol=style.symbol==='Círculo'?svg('circle',{cx:a,cy:b,r}):
      style.symbol==='Cuadrado'?svg('rect',{x:a-r,y:b-r,width:2*r,height:2*r}):
      svg('polygon',{points:[a+','+(b-r),a+r+','+b,a+','+(b+r),a-r+','+b].join(' ')});
     symbol.setAttribute('fill',color);symbol.append(svg('title',{},name+' · '+label(p.x)+' · '+label(p.y)));root.append(symbol);
    }
    prev=[a,b];
   }
  });
  return root;
 }
 // Una página PDF con la misma imagen de alta resolución. El SVG se exporta por separado.
 function pdf(jpeg,w,h){
  const enc=new TextEncoder(),chunks=[],offset=[0];let size=0;
  function put(value){const bytes=typeof value==='string'?enc.encode(value):value;chunks.push(bytes);size+=bytes.length}
  function obj(id,body){offset[id]=size;put(id+' 0 obj\n'+body+'\nendobj\n')}
  put('%PDF-1.4\n');
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  const W=792,H=Math.round(792*h/w);
  obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /XObject << /Image 4 0 R >> >> /Contents 5 0 R >>');
  offset[4]=size;
  put('4 0 obj\n<< /Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n');
  put(jpeg);put('\nendstream\nendobj\n');
  const stream='q '+W+' 0 0 '+H+' 0 0 cm /Image Do Q\n';
  obj(5,'<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
  const xref=size;put('xref\n0 6\n0000000000 65535 f \n');
  for(const pos of offset.slice(1))put(String(pos).padStart(10,'0')+' 00000 n \n');
  put('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
  return new Blob(chunks,{type:'application/pdf'});
 }
 async function exportPlot(root,format){
  const source=new Blob([new XMLSerializer().serializeToString(root)],{type:'image/svg+xml;charset=utf-8'});
  if(format==='SVG')return source;
  const url=URL.createObjectURL(source);
  try{
   const img=new Image();img.src=url;await img.decode();
   const canvas=node('canvas');
   const scale=Math.min(3,Math.sqrt(24000000/(img.naturalWidth*img.naturalHeight)));
   canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale);
   canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,format==='PNG'?'image/png':'image/jpeg',.98));
   if(!blob)throw Error('Exportación incompleta');
   return format==='PNG'?blob:pdf(new Uint8Array(await blob.arrayBuffer()),canvas.width,canvas.height);
  }finally{URL.revokeObjectURL(url)}
 }
 function open(model){
  const dialog=node('dialog');dialog.className='plot-editor';dialog.setAttribute('aria-label','Editar gráfica');
  const bar=node('header'),controls=node('div'),preview=node('div'),status=node('span');
  bar.className='plot-header';controls.className='plot-controls';preview.className='plot-preview';
  status.setAttribute('role','status');
  const series=model.series.filter(s=>s.values.some(v=>Number.isFinite(v.y)));
  const style={...model,kind:'Líneas y puntos',palette:model.palette||'Campo',grid:true,legend:true,font:'Arial',size:17,radius:6,width:3,
    ink:model.theme?.ink||'#25354a',bg:model.theme?.bg||'#ffffff',colors:[],labels:series.map(s=>s.name)};
  const key='dalbutrack-grafica-v1-'+model.id;
  const redraw=()=>preview.replaceChildren(draw(series,style));
  const fields={};
  function field(title,k,opts='text',target=style){
   const l=node('label',title),x=node(Array.isArray(opts)?'select':'input');
   if(Array.isArray(opts))for(const value of opts)x.append(new Option(value,value));
   else if(typeof opts==='object'){x.type='range';Object.assign(x,opts)}
   else{x.type=opts;x.maxLength=opts==='text'?54:100;}
   if(x.type==='checkbox')x.checked=target[k];else x.value=target[k]??'';
   x.setAttribute('aria-label',title);
   x.oninput=x.onchange=()=>{
    target[k]=x.type==='checkbox'?x.checked:x.value;
    if(k==='palette')applyPalette();
    redraw();
   };
   if(target===style)fields[k]=x;
   l.append(x);controls.append(l);return x;
  }
  const colors=[];
  function applyPalette(){colors.forEach((input,i)=>{const p=palettes[style.palette];input.value=style.colors[i]=p[i%p.length]})}
  function heading(t){controls.append(node('h3',t))}
  const save=button('Guardar estilo',()=>{
   try{
    const {kind,palette,font,size,radius,width,grid,legend,ink,bg,symbol,colors}=style;
    localStorage.setItem(key,JSON.stringify({kind,palette,font,size,radius,width,grid,legend,ink,bg,symbol,colors}));
    status.textContent='Estilo guardado en este equipo';
   }catch{status.textContent='Almacenamiento local no disponible'}
  });
  const load=button('Aplicar estilo',()=>{
   try{
    const data=JSON.parse(localStorage.getItem(key));
    if(!data)throw Error();
    for(const k of ['kind','palette','font','size','radius','width','grid','legend','ink','bg','symbol']){
     const x=fields[k];
     if(x.type==='checkbox')x.checked=data[k]===true;
     else if(x.tagName!=='SELECT'||[...x.options].some(o=>o.value===data[k]))x.value=data[k];
     x.oninput();
    }
    colors.forEach((x,i)=>{if(data.colors?.[i]){x.value=data.colors[i];x.oninput()}});
    status.textContent='Estilo aplicado';
   }catch{status.textContent='No hay estilo disponible'}
  });
  heading('Presentación');
  field('Tipo','kind',['Líneas y puntos','Puntos','Líneas']);
  field('Título','title');field('Subtítulo','subtitle');
  field('Eje X','x');field('Unidad X','xunit');field('Eje Y','y');field('Unidad Y','yunit');
  field('Leyenda','legend','checkbox');field('Cuadrícula','grid','checkbox');
  heading('Trazado');
  field('Tipografía','font',['Arial','Georgia','Verdana','Courier New']);
  field('Tamaño','size',{min:12,max:24});field('Grosor','width',{min:1,max:8});
  field('Radio','radius',{min:2,max:12});style.symbol='Círculo';
  field('Símbolo','symbol',['Círculo','Cuadrado','Rombo']);
  field('Fondo','bg','color');field('Texto','ink','color');field('Paleta','palette',Object.keys(palettes));
  heading('Series');
  series.forEach((s,i)=>{field('Nombre '+(i+1),i,'text',style.labels);colors.push(field('Color '+(i+1),i,'color',style.colors))});
  applyPalette();if(model.theme?.colors)colors.forEach((x,i)=>{const c=Array.isArray(model.theme.colors)?model.theme.colors[i]:model.theme.colors[series[i].name];if(c)x.value=style.colors[i]=c;});controls.append(save,load);
  let entered=false;
  const full=button('Ampliar',async()=>{
   try{if(entered&&document.fullscreenElement){await document.exitFullscreen();entered=false}
    else if(!document.fullscreenElement&&!dialog.classList.contains('plot-wide')){await document.documentElement.requestFullscreen();entered=true}}
   catch{/* El navegador puede restringir pantalla completa en un marco. */}
   dialog.classList.toggle('plot-wide');full.textContent=dialog.classList.contains('plot-wide')?'Restaurar':'Ampliar';
  });
  bar.append(node('strong','Editar gráfica'),full);
  for(const type of ['SVG','PNG','PDF'])bar.append(button(type,async()=>{
   try{
    if(type==='PNG'&&model.id==='DalbuSeed'&&window.DalbuSeedPNG){
     const guard=window.DalbuSeedCaptura?.exportGuard?.();
     return DalbuSeedPNG.choose(async tema=>{
      const light=tema==='light',recolor=new Map([['#e5b5ff','#75449f'],['#ff7eac','#b63570'],['#ffd2b1','#ab571d']]);
      const output=draw(series,{...style,bg:light?'#faf5ff':'#251832',ink:light?'#382443':'#f4e6fa',colors:style.colors.map(c=>light?(recolor.get(c.toLowerCase())||c):c)});
      return {blob:await exportPlot(output,'PNG'),filename:model.id+'-grafica.png'};
     },guard);
    }
    status.textContent='Preparando '+type+'…';
    const blob=await exportPlot(preview.firstChild,type);
    const a=node('a');a.href=URL.createObjectURL(blob);a.download=model.id+'-grafica.'+type.toLowerCase();
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);status.textContent=type+' preparado';
   }catch{status.textContent='No se pudo exportar '+type}
  }));
  bar.append(button('Cerrar',()=>dialog.close()));
  dialog.onclose=()=>{if(entered&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});dialog.remove()};dialog.append(bar,controls,preview,status);(document.getElementById("programa")||document.body).append(dialog);redraw();dialog.showModal();
 }
 window.DalbuGraficas={mount(host,model){
   if(!host)return;
   const b=host.querySelector('.plot-edit')||button('Editar gráfica',null);b.className='plot-edit';
   b.disabled=!model.series.some(s=>s.values.some(v=>Number.isFinite(v.y)));
   b.title=b.disabled?'No hay datos suficientes':'Personalizar y descargar';
   b.onclick=()=>open(structuredClone(model));if(!b.isConnected)host.append(b);
 }};
})();
