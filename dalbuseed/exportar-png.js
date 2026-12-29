/* Exportación PNG local, sin dependencias ni transmisión de registros. */
(() => {
  "use strict";
  const palette = {
    dark: {bg:"#251832",panel:"#31203d",stripe:"#2c1c38",ink:"#f4e6fa",muted:"#dfd2e7",line:"#755174",accent:"#f1a8d9",alive:"#a8e4b5",dead:"#ffc3ca",weak:"#ade4f4",pending:"#dfd2e7",retired:"#baa8c6"},
    light:{bg:"#faf5ff",panel:"#eee3f6",stripe:"#f4ecfa",ink:"#382443",muted:"#594b62",line:"#b5a0c3",accent:"#75449f",alive:"#176133",dead:"#a02745",weak:"#155c76",pending:"#594b62",retired:"#6c5b74"}
  };
  const themeKey=v=>["light","claro"].includes(v)?"light":"dark", colors=v=>palette[themeKey(v)];
  const str=v=>v==null?"":String(v);
  const stem=(v="DalbuSeed-exportacion")=>str(v).replace(/\.(png|zip)$/i,"").replace(/[^a-zA-Z0-9_.-]/g,"-").replace(/^-+|-+$/g,"")||"DalbuSeed-exportacion";
  const font=(ctx,size,bold=false)=>ctx.font=(bold?"700 ":"400 ")+size+"px Arial, sans-serif";
  const rect=(ctx,x,y,w,h,fill,stroke)=>{if(fill){ctx.fillStyle=fill;ctx.fillRect(x,y,w,h)}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.strokeRect(x+.75,y+.75,w-1.5,h-1.5)}};
  const text=(ctx,value,x,y,color,size=24,bold=false,align="left")=>{font(ctx,size,bold);ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="top";ctx.fillText(str(value),x,y);};
  // Break long words as necessary; retain all characters and explicit newlines.
  function wrap(ctx,value,maxWidth,size=23,bold=false){
    font(ctx,size,bold);
    const result=[];
    for(const part of str(value).split(/\r\n|\r|\n/)){
      let line="";
      for(const word of part.match(/\S+|[^\S\r\n]+/g)||[]){
        if(ctx.measureText(line+word).width<=maxWidth){line+=word;continue;}
        if(line){result.push(line);line="";}
        if(ctx.measureText(word).width<=maxWidth){line=word;continue;}
        for(const ch of Array.from(word)){if(line&&ctx.measureText(line+ch).width>maxWidth){result.push(line);line="";}line+=ch;}
      }
      result.push(line);
    }
    return result.length?result:[""];
  }
  const drawLines=(ctx,lines,x,y,color,size=23,bold=false,lineH=Math.ceil(size*1.35),align="left")=>{lines.forEach((line,i)=>text(ctx,line,x,y+i*lineH,color,size,bold,align));return lines.length*lineH;};
  function canvas(w,h,theme,many=false){
    const c=document.createElement("canvas");const scale=Math.min(many?1.2:2,(many?3000:4096)/w,Math.sqrt((many?8500000:18000000)/(w*h)));
    if(scale<.65)throw Error("La imagen excede el tamaño permitido. Reducí el rango o exportá en páginas.");
    c.width=Math.ceil(w*scale);c.height=Math.ceil(h*scale);
    const ctx=c.getContext("2d");if(!ctx)throw Error("No se pudo preparar la imagen.");
    ctx.scale(scale,scale);rect(ctx,0,0,w,h,colors(theme).bg);return {c,ctx};
  }
  function measure(){const c=document.createElement("canvas");return c.getContext("2d");}
  function topInfo(ctx,title,subtitle,w){
    const a=wrap(ctx,title||"DalbuSeed",w-96,42,true),b=subtitle?wrap(ctx,subtitle,w-96,26):[];
    return {a,b,h:84+a.length*56+b.length*36};
  }
  function header(ctx,info,w,theme){
    const p=colors(theme);text(ctx,"DALBUSEED",48,28,p.accent,23,true);
    let y=63;y+=drawLines(ctx,info.a,48,y,p.ink,42,true,56);
    if(info.b.length)drawLines(ctx,info.b,48,y,p.muted,26,false,36);
    rect(ctx,48,info.h-8,w-96,2,p.line);
  }
  function png(c){
    return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error("No se pudo crear el PNG.")),"image/png"));
  }
  const next=()=>new Promise(resolve=>setTimeout(resolve,0));
  const notify=(p,msg)=>{if(typeof p==="function")p(msg);};

  // ZIP almacenado, sin compresión: cada PNG conserva sus bytes. Los nombres son ASCII.
  const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let k=0;k<8;k++)i=(i&1)?0xedb88320^(i>>>1):i>>>1;return i>>>0;});
  function crc32(bytes){let crc=0xffffffff;for(const b of bytes)crc=crcTable[(crc^b)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
  async function zip(files,progress){
    const chunks=[],central=[],enc=new TextEncoder();let offset=0,centralSize=0;
    for(const [i,f] of files.entries()){
      notify(progress,"Preparando archivo ZIP "+(i+1)+"/"+files.length+"…");
      const name=enc.encode(f.name),data=new Uint8Array(await f.blob.arrayBuffer()),crc=crc32(data);
      if(offset+data.length+30+name.length>0xffffffff||files.length>65535)throw Error("El archivo excede el límite ZIP. Exportá un rango menor.");
      const a=new Uint8Array(30+name.length),av=new DataView(a.buffer);
      av.setUint32(0,0x04034b50,true);av.setUint16(4,20,true);av.setUint16(6,0x0800,true);av.setUint16(12,33,true);av.setUint32(14,crc,true);av.setUint32(18,data.length,true);av.setUint32(22,data.length,true);av.setUint16(26,name.length,true);a.set(name,30);
      const b=new Uint8Array(46+name.length),bv=new DataView(b.buffer);
      bv.setUint32(0,0x02014b50,true);bv.setUint16(4,20,true);bv.setUint16(6,20,true);bv.setUint16(8,0x0800,true);bv.setUint16(14,33,true);bv.setUint32(16,crc,true);bv.setUint32(20,data.length,true);bv.setUint32(24,data.length,true);bv.setUint16(28,name.length,true);bv.setUint32(42,offset,true);b.set(name,46);
      chunks.push(a,f.blob);central.push(b);offset+=a.length+data.length;centralSize+=b.length;
      if(i%8===0)await next();
    }
    const end=new Uint8Array(22),ev=new DataView(end.buffer);
    if(offset+centralSize>0xffffffff)throw Error("El ZIP es demasiado grande.");
    ev.setUint32(0,0x06054b50,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);ev.setUint32(12,centralSize,true);ev.setUint32(16,offset,true);
    return new Blob([...chunks,...central,end],{type:"application/zip"});
  }
  function manifest(fileLines,total,label="filas"){return new Blob(["DalbuSeed · Exportación PNG\nTotal de "+label+": "+total+"\n"+fileLines.join("\n")+"\n"],{type:"text/plain;charset=utf-8"});}
  async function packPages(pages,name,lines,total,progress,label,pageRanges=[]){
    if(pages.length===1)return {blob:pages[0].blob,filename:name+".png"};
    const files=pages.concat({name:"indice.txt",blob:manifest(lines,total,label)},{name:"manifest.json",blob:new Blob([JSON.stringify({totalRows:total,total,unit:label||"filas",pageCount:pages.length,pages:pageRanges.length?pageRanges:pages.map((p,i)=>({filename:p.name,page:i+1}))},null,2)],{type:"application/json;charset=utf-8"})});
    return {blob:await zip(files,progress),filename:name+".zip"};
  }

  async function table(spec,theme,progress){
    const headers=Array.from(spec.headers||[],str),rows=Array.from(spec.rows||[],r=>Array.from(r||[],str));
    const n=Math.max(headers.length,...rows.map(r=>r.length),1);
    while(headers.length<n)headers.push("");
    const m=measure(),themeName=themeKey(theme),p=colors(themeName),name=stem(spec.filename||"DalbuSeed-tabla");
    // Width based on sampled cells, with full wrapping for every cell on every page.
    const widths=headers.map((h,i)=>{
      font(m,23,true);let width=m.measureText(h).width+38;
      font(m,23);for(const row of rows.slice(0,80))width=Math.max(width,Math.min(460,m.measureText(row[i]||"").width+38));
      return Math.max(148,Math.min(470,width));
    });
    const sum=widths.reduce((a,b)=>a+b,0),target=Math.min(3900,Math.max(1450,sum));
    widths.forEach((v,i)=>widths[i]=v*target/sum);
    const w=Math.ceil(target+96),info=topInfo(m,spec.title||"Tabla",spec.subtitle,w),lineH=31,pad=14;
    const hs=headers.map((h,i)=>wrap(m,h,widths[i]-2*pad,23,true)),hh=Math.max(...hs.map(a=>a.length))*lineH+2*pad;
    const available=Math.max(500,Math.min(2300,3900-info.h-hh-135));
    const maxLines=Math.max(1,Math.floor((available-2*pad)/lineH));
    // Slice a pathological multi-line cell across pages; never truncate its text.
    const plans=[];let page=[],pageH=0;
    const flush=()=>{if(page.length){plans.push(page);page=[];pageH=0}};
    for(let ri=0;ri<rows.length;ri++){
      const row=widths.map((v,i)=>wrap(m,rows[ri][i]||"",v-2*pad,23)),count=Math.max(...row.map(a=>a.length));
      for(let ln=0;ln<count;ln+=maxLines){
        const slice=row.map(a=>a.slice(ln,ln+maxLines)),rh=Math.max(...slice.map(a=>a.length))*lineH+2*pad;
        if(page.length&&(pageH+rh>available||page.length>=30))flush();
        page.push({row:ri,lines:slice,height:rh,continuation:ln>0});pageH+=rh;
      }
      if(ri%200===0){notify(progress,"Preparando filas "+(ri+1)+"/"+rows.length+"…");await next();}
    }
    flush();if(!plans.length)plans.push([]);
    const files=[],indexLines=[],ranges=[];
    for(const [i,entries] of plans.entries()){
      notify(progress,"Renderizando página "+(i+1)+"/"+plans.length+" · "+rows.length+" filas…");
      const height=info.h+hh+entries.reduce((a,b)=>a+b.height,0)+132;
      const {c,ctx}=canvas(w,height,themeName,rows.length>=500);header(ctx,info,w,themeName);
      let x=48,y=info.h+18;
      for(let col=0;col<n;col++){rect(ctx,x,y,widths[col],hh,p.panel,p.line);drawLines(ctx,hs[col],x+pad,y+pad,p.ink,23,true,lineH);x+=widths[col];}
      y+=hh;
      for(const entry of entries){
        x=48;for(let col=0;col<n;col++){rect(ctx,x,y,widths[col],entry.height,entry.row%2?p.stripe:p.bg,p.line);drawLines(ctx,entry.lines[col],x+pad,y+pad,p.ink,23,false,lineH);x+=widths[col];}y+=entry.height;
      }
      const first=entries[0]?.row+1||0,last=entries.at(-1)?.row+1||0;
      text(ctx,"Página "+(i+1)+"/"+plans.length+" · "+(entries.length?"Filas "+first+"–"+last+" de "+rows.length:"Sin filas")+" · "+(themeName==="dark"?"Oscuro":"Claro"),48,y+30,p.muted,23);
      const fn=name+"-"+String(i+1).padStart(3,"0")+".png";files.push({name:fn,blob:await png(c)});
      indexLines.push(fn+": "+(entries.length?"filas "+first+"–"+last:"sin filas")+(entries.some(r=>r.continuation)?" (incluye continuación de texto)":""));ranges.push({filename:fn,page:i+1,firstRow:first,lastRow:last,continuation:entries.some(r=>r.continuation)});
      c.width=c.height=1;await next();
    }
    return packPages(files,name,indexLines,rows.length,progress,"filas",ranges);
  }

  const potStyle=(state,status,p)=>{
    const s=str(state).toLowerCase(),k=str(status).toLowerCase();
    if(k==="missing")return ["#35343c","#9994a3","#dedbe3",true];
    if(k==="retired"||k==="retirada")return [p.panel,p.retired,p.retired,true];
    if(s==="muerta"||k==="dead")return ["#9e211d","#ff6255","#fff4ed",false];
    if(s==="debil"||s.startsWith("debil_")||k==="weak")return ["#273643","#57a39f","#cdfffb",false];
    if(s==="viva_fuera")return ["#645b70","#bbb1c8","#fbf7ff",false];
    if(s==="viva_planta")return ["#2d3d35","#98b892","#e4ffdb",false];
    if(s==="viva"||k==="alive")return ["#334c31","#a0ca8c","#e4f8d7",false];
    return [p.bg,p.line,p.pending,false];
  };
  function circle(ctx,x,y,r,pot,p){
    const [bg,border,ink,dashed]=potStyle(pot.state,pot.status,p);
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=bg;ctx.fill();
    ctx.lineWidth=3;ctx.strokeStyle=border;ctx.setLineDash(dashed?[8,6]:[]);ctx.stroke();ctx.setLineDash([]);
    text(ctx,pot.n,x,y-17,ink,33,true,"center");
    if(dashed&&pot.status!=="missing"){ctx.beginPath();ctx.moveTo(x-r*.45,y+1);ctx.lineTo(x+r*.45,y+1);ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.stroke();}
    if(pot.saved)text(ctx,"✓",x+r*.58,y-r*.75,ink,22,true,"center");
  }
  async function pots(spec,theme){
    const p=colors(theme),groups=Array.from(spec.groups||[]),m=measure(),w=Math.max(1700,groups.length*500+96),info=topInfo(m,spec.title||"Macetas por tratamiento",spec.subtitle,w);
    const cw=(w-96-(groups.length-1)*16)/Math.max(1,groups.length),gap=16,inner=cw-48;
    const prepared=groups.map(g=>{
      const names=wrap(m,g.name,inner,32,true),d=g.date?wrap(m,g.date,inner,21):[];
      const stats=Array.from(g.stats||[]).map(s=>({...s,labelLines:wrap(m,s.label,Math.max(46,inner/Math.max(1,g.stats.length)-12),21)}));
      const sh=stats.length?50+Math.max(...stats.map(s=>s.labelLines.length))*27:0;
      return {g,names,d,stats,sh,rows:Math.ceil((g.pots||[]).length/5)};
    });
    const r=Math.min(49,(inner-4*12)/10),step=2*r+12;
    const cardH=Math.max(300,...prepared.map(o=>48+o.names.length*42+o.sh+o.rows*step+o.d.length*29+28));
    const h=info.h+cardH+160,{c,ctx}=canvas(w,h,theme);header(ctx,info,w,theme);
    prepared.forEach((o,i)=>{
      const x=48+i*(cw+gap),top=info.h+18;
      rect(ctx,x,top,cw,cardH,p.panel,p.line);
      let y=top+23;y+=drawLines(ctx,o.names,x+24,y,p.ink,32,true,42);
      const sw=inner/Math.max(1,o.stats.length);
      for(const [j,s] of o.stats.entries()){
        const color=p[s.status]||p.ink,mid=x+24+(j+.5)*sw;
        text(ctx,s.value,mid,y+4,color,33,true,"center");drawLines(ctx,s.labelLines,mid,y+42,color,21,false,27,"center");
      }
      y+=o.sh+8;
      const gridW=5*step-12,left=x+(cw-gridW)/2+r;
      for(const [j,pot] of (o.g.pots||[]).entries())circle(ctx,left+(j%5)*step,y+r+Math.floor(j/5)*step,r,pot,p);
      y+=o.rows*step+8;drawLines(ctx,o.d,x+24,y,p.muted,21,false,29);
    });
    let y=info.h+cardH+45,x=48;
    const legend=spec.historicoLiteral?[["viva","alive","Viva registrada"],["muerta","dead","Muerta registrada"],["","missing","Sin medición"]]:[["viva_planta","alive","Viva"],["viva_fuera","alive","Viva fuera"],["debil","weak","Débil"],["muerta","dead","Muerta"],["","pending","Pendiente"],["","retired","Retirada"]];
    for(const [state,status,label] of legend){
      const [bg,border]=potStyle(state,status,p);ctx.beginPath();ctx.arc(x+13,y+16,11,0,Math.PI*2);ctx.fillStyle=bg;ctx.fill();ctx.strokeStyle=border;ctx.lineWidth=2;ctx.setLineDash(status==="retired"?[4,3]:[]);ctx.stroke();ctx.setLineDash([]);text(ctx,label,x+31,y+3,p.ink,22);font(ctx,22);x+=ctx.measureText(label).width+58;
    }
    text(ctx,spec.historicoLiteral?"✓ Observación literal":"✓ Guardada",x,y+3,p.ink,22,true);
    return {blob:await png(c),filename:stem(spec.filename||"DalbuSeed-macetas")+".png"};
  }
  async function calendar(spec,theme,progress){
    const p=colors(theme),m=measure(),w=1700,name=stem(spec.filename||"DalbuSeed-calendario");
    const info=topInfo(m,spec.title||"Calendario",spec.subtitle,w);
    const days=Array.from(spec.days||[]);while(days.length%7)days.push({day:""});
    const cw=(w-96)/7,markerText=v=>typeof v==="object"&&v!==null?str(v.text??v.label??v.name??v.stage??v.estadio):str(v);
    const stageInk=themeKey(theme)==='dark'?{VE:'#d1bbe9',V1:'#8ad9b4',V2:'#ffc07a',V3:'#ff9cbd'}:{VE:'#75449f',V1:'#176133',V2:'#ab571d',V3:'#b63570'};
    const grid=days.map(d=>({day:str(d?.day),selected:!!d?.selected,lines:(Array.isArray(d?.markers)?d.markers:[d?.markers]).filter(v=>v!=null&&v!=="").concat(d?.hasData?["● Con datos"]:[]).flatMap(v=>wrap(m,markerText(v),cw-30,21).map(line=>({line,color:stageInk[markerText(v).split(' ')[0]]||p.muted})))}));
    const rowHeights=[];for(let j=0;j<grid.length;j+=7)rowHeights.push(Math.max(100,...grid.slice(j,j+7).map(d=>58+29*d.lines.length)));
    const extraTitle=wrap(m,spec.month||"",w-96,35,true);
    const stageLines=Array.from(spec.stages||[]).flatMap(v=>wrap(m,str(v),w-96,24));
    const noteLines=spec.note?wrap(m,spec.note,w-96,21):[];
    const details=Array.from(spec.details||[],str),detailTitle=spec.detailTitle||"Detalle de rondas";
    const detailHead=wrap(m,detailTitle,w-96,28,true);
    const dlines=details.map(v=>wrap(m,v,w-120,23));
    const fixed=info.h+extraTitle.length*45+42+rowHeights.reduce((a,b)=>a+b,0)+stageLines.length*32+noteLines.length*29+detailHead.length*40+140;
    // Preserve month on first image. Follow-up PNG pages contain overflow details.
    let first=0,used=0;
    while(first<dlines.length&&used+dlines[first].length*31+9<Math.max(0,3350-fixed)){used+=dlines[first].length*31+9;first++;}
    const {c,ctx}=canvas(w,Math.max(450,fixed+used+20),theme);header(ctx,info,w,theme);
    let y=info.h+18;y+=drawLines(ctx,extraTitle,48,y,p.ink,35,true,45);
    const week=["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"];week.forEach((d,i)=>text(ctx,d,48+(i+.5)*cw,y,p.accent,24,true,"center"));y+=42;
    for(let row=0;row<rowHeights.length;row++){
      const rh=rowHeights[row];for(let col=0;col<7;col++){
        const d=grid[row*7+col],x=48+col*cw;
        rect(ctx,x,y,cw,rh,d.selected?p.panel:d.day?p.bg:p.stripe,d.selected?p.accent:p.line);
        if(d.day){text(ctx,d.day,x+15,y+12,d.selected?p.accent:p.ink,29,true);d.lines.forEach((v,j)=>text(ctx,v.line,x+15,y+52+j*29,v.color,21));}
      }y+=rh;
    }
    y+=24;y+=drawLines(ctx,stageLines,48,y,p.ink,24,false,32);
    y+=drawLines(ctx,noteLines,48,y,p.muted,21,false,29);
    y+=18;y+=drawLines(ctx,detailHead,48,y,p.ink,28,true,40);
    for(let j=0;j<first;j++){y+=drawLines(ctx,dlines[j],60,y,p.ink,23,false,31)+9;}
    if(first<details.length)text(ctx,"El resto del detalle está en las páginas PNG del ZIP.",48,y+12,p.accent,23,true);
    else if(!details.length)text(ctx,"Sin rondas o detalles en esta selección.",48,y+12,p.muted,23);
    const monthBlob=await png(c);c.width=c.height=1;
    if(first===details.length)return {blob:monthBlob,filename:name+".png"};
    const out=[{name:name+"-mes.png",blob:monthBlob}],idx=[name+"-mes.png: mes completo · "+first+" detalles"];
    const continuation=await table({title:detailTitle,subtitle:[spec.month,spec.subtitle].filter(Boolean).join(" · "),headers:["Detalle"],rows:details.slice(first).map(d=>[d]),filename:name+"-detalle"},theme,progress);
    // Keep PNGs in the outer ZIP (no nested ZIP). Generate continuation as bounded
    // individual images rather than reusing a packed table when it spans pages.
    if(continuation.blob.type==="image/png"){out.push({name:name+"-detalle-001.png",blob:continuation.blob});idx.push(name+"-detalle-001.png: detalles "+(first+1)+"–"+details.length);}
    else {
      // The table ZIP stores files uncompressed; unwrap each local-file record.
      const b=new Uint8Array(await continuation.blob.arrayBuffer()),v=new DataView(b.buffer),decoder=new TextDecoder();let a=0;
      while(a+30<=b.length&&v.getUint32(a,true)===0x04034b50){
        const size=v.getUint32(a+18,true),nl=v.getUint16(a+26,true),extra=v.getUint16(a+28,true),fn=decoder.decode(b.slice(a+30,a+30+nl)),start=a+30+nl+extra;
        if(fn.endsWith(".png"))out.push({name:fn,blob:new Blob([b.slice(start,start+size)],{type:"image/png"})});
        else if(fn==="indice.txt")idx.push(decoder.decode(b.slice(start,start+size)));
        a=start+size;
      }
    }
    return packPages(out,name,idx,details.length,progress,"detalles");
  }

  function hasExternalCss(value){return /@import/i.test(value)||Array.from(value.matchAll(/url\s*\(\s*([^)]*)\)/gi),m=>m[1].trim().replace(/^['"]|['"]$/g,"")).some(u=>!u.startsWith("#")&&!/^data:image\/(?:png|jpeg|gif);base64,/i.test(u));}
  function cleanSvg(value){
    const doc=new DOMParser().parseFromString(str(value),"image/svg+xml"),svg=doc.documentElement;
    if(svg.localName!=="svg"||svg.namespaceURI!=="http://www.w3.org/2000/svg"||doc.querySelector("parsererror"))throw Error("La gráfica SVG no es válida.");
    if(doc.querySelector("script,foreignObject,iframe,object,embed,link"))throw Error("La gráfica contiene componentes no permitidos.");
    for(const node of doc.querySelectorAll("*"))for(const attr of [...node.attributes]){
      const val=attr.value.trim();
      if(/^on/i.test(attr.name)||(/^(?:href|src|xlink:href)$/i.test(attr.name)&&val&&!val.startsWith("#")&&!/^data:image\/(?:png|jpeg|gif);base64,/i.test(val)))throw Error("La gráfica contiene recursos externos.");
      if(hasExternalCss(val))throw Error("La gráfica contiene referencias externas.");
    }
    if([...doc.querySelectorAll("style")].some(n=>hasExternalCss(n.textContent)))throw Error("La gráfica utiliza estilos externos.");
    return new XMLSerializer().serializeToString(svg);
  }
  async function graph(spec,theme){
    let raw=spec.svgText;
    if(!raw&&spec.svgUrl){
      const u=new URL(spec.svgUrl,document.baseURI);
      if(u.origin!==location.origin||(!["blob:","http:","https:"].includes(u.protocol)))throw Error("Solo se permite una gráfica de esta aplicación.");
      const r=await fetch(u.href,{credentials:"same-origin",redirect:"error"});if(!r.ok)throw Error("No se pudo leer la gráfica.");raw=await r.text();
    }
    const svg=cleanSvg(raw),url=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"}));
    try{
      const im=new Image();im.src=url;await im.decode();
      if(!im.naturalWidth||!im.naturalHeight)throw Error("La gráfica no tiene dimensiones válidas.");
      const p=colors(theme),w=1800,m=measure(),info=topInfo(m,spec.title||"Gráfica",spec.subtitle,w);
      const dW=Math.min(w-96,(w-96)*im.naturalWidth/Math.max(im.naturalWidth,im.naturalHeight*.62)),dH=dW*im.naturalHeight/im.naturalWidth;
      const legend=Array.from(spec.legend||[]).map(v=>({text:str(v.text),color:str(v.color)}));
      const legendLines=[];let line=[],lineW=0;
      font(m,25);for(const item of legend){const lines=wrap(m,item.text,w-160,25),iw=Math.max(...lines.map(s=>m.measureText(s).width))+58;if(lineW+iw>w-96&&line.length){legendLines.push(line);line=[];lineW=0;}line.push({...item,lines,width:iw});lineW+=iw;}if(line.length)legendLines.push(line);
      const lH=legendLines.reduce((a,l)=>a+Math.max(...l.map(i=>i.lines.length))*34+12,0);
      const caption=spec.caption?wrap(m,spec.caption,w-96,21):[],h=info.h+dH+lH+caption.length*29+100;
      const {c,ctx}=canvas(w,h,theme);header(ctx,info,w,theme);
      ctx.drawImage(im,(w-dW)/2,info.h+20,dW,dH);
      let y=info.h+dH+40;for(const row of legendLines){let x=48;for(const item of row){ctx.fillStyle=item.color||p.accent;ctx.fillRect(x,y+7,24,24);drawLines(ctx,item.lines,x+34,y,p.ink,25,false,34);x+=item.width;}y+=Math.max(...row.map(i=>i.lines.length))*34+12;}
      drawLines(ctx,caption,48,y,p.muted,21,false,29);
      return {blob:await png(c),filename:stem(spec.filename||"DalbuSeed-grafica")+".png"};
    }finally{URL.revokeObjectURL(url);}
  }

  function download(result){
    if(!(result?.blob instanceof Blob)||!result.filename)throw Error("El archivo no se generó correctamente.");
    const url=URL.createObjectURL(result.blob),a=document.createElement("a");a.href=url;a.download=result.filename;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function choose(producer,authorize,notice){
    return new Promise(resolve=>{
      const d=document.createElement("dialog");d.setAttribute("aria-label","Exportar imagen PNG");d.style.cssText="box-sizing:border-box;width:min(94vw,420px);max-width:94vw;padding:1rem;border:1px solid #aa72bb;border-radius:14px;background:#251832;color:#f4e6fa;box-shadow:0 12px 48px #0009;";
      const title=document.createElement("h2");title.textContent="Descargar PNG";title.style.cssText="font-size:1.15rem;margin:0 0 .65rem";d.append(title);
      const info=document.createElement("p");info.textContent="Elegí el fondo del archivo. La vista de DalbuSeed permanece oscura.";info.style.cssText="font-size:.86rem;line-height:1.35;margin:.4rem 0 .8rem;color:#dfd2e7";d.append(info);
      const field=document.createElement("fieldset");field.style.cssText="display:flex;gap:1rem;border:1px solid #755174;border-radius:8px;padding:.7rem;margin:0 0 .7rem";const lg=document.createElement("legend");lg.textContent="Tema de exportación";field.append(lg);
      for(const [value,label] of [["dark","Oscuro"],["light","Claro"]]){
        const l=document.createElement("label"),radio=document.createElement("input");radio.type="radio";radio.name="seed-png-theme";radio.value=value;radio.checked=value==="dark";radio.style.cssText="margin-right:.4rem";l.append(radio,document.createTextNode(label));field.append(l);
      }d.append(field);
      const status=document.createElement("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");status.textContent=notice||"Si la tabla es extensa, se descargará un ZIP con todas las páginas PNG.";status.style.cssText="font-size:.78rem;line-height:1.35;color:#dfd2e7;min-height:2.3em";d.append(status);
      const buttons=document.createElement("div");buttons.style.cssText="display:flex;gap:.5rem;justify-content:flex-end;flex-wrap:wrap";const go=document.createElement("button"),cancel=document.createElement("button");go.type=cancel.type="button";go.textContent="Descargar";cancel.textContent="Cancelar";for(const b of [cancel,go])b.style.cssText="padding:.45rem .8rem;min-height:42px;color:#f4e6fa;border:1px solid #9f6caf;background:#413052;border-radius:8px";buttons.append(cancel,go);d.append(buttons);
      let cancelled=false,running=false,done=false;const focus=document.activeElement;
      const close=(ok=false)=>{if(done)return;done=true;cancelled=!ok;d.close();d.remove();focus?.focus?.();resolve(ok);};
      const guard=()=>{if(cancelled||!d.isConnected)throw Error("Exportación cancelada.");};
      const permission=async()=>{guard();if(typeof authorize==="function"&&!await authorize())throw Error("La sesión o el permiso de lectura ya no está disponible.");guard();};
      cancel.onclick=()=>close(false);
      d.addEventListener("cancel",e=>{e.preventDefault();close(false);});
      go.onclick=async()=>{
        if(running)return;
        running=true;go.disabled=true;field.disabled=true;status.textContent="Preparando exportación…";go.setAttribute("aria-busy","true");
        try{
          await permission();
          const theme=d.querySelector("input:checked")?.value||"dark";
          const result=await producer(theme,msg=>{guard();status.textContent=str(msg);});
          await permission();
          download(result);close(true);
        }catch(e){if(!cancelled){status.textContent=e?.message||"No se pudo generar el archivo.";running=false;go.disabled=false;field.disabled=false;go.removeAttribute("aria-busy");}}
      };
      document.body.append(d);d.showModal();go.focus();
    });
  }
  function button(label,producer,authorize){const b=document.createElement("button");b.type="button";b.textContent=label||"Descargar PNG";b.addEventListener("click",()=>choose(producer,authorize));return b;}
  globalThis.DalbuSeedPNG=Object.freeze({button,choose,table,pots,calendar,graph});
})();
