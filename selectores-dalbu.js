(() => {
 'use strict';
 if(typeof HTMLElement.prototype.showPopover!=='function')return;
 const controles=[];
 let abierto=null;
 const opciones=s=>[...s.options].filter(o=>!o.hidden);
 const habilitada=o=>!o.disabled&&!o.parentElement?.disabled;
 const visibles=p=>[...p.lista.querySelectorAll('[role=option]:not(:disabled)')];
 function cambiar(p){
  p.s.dispatchEvent(new Event('input',{bubbles:true}));
  p.s.dispatchEvent(new Event('change',{bubbles:true}));
  actualizar(p);
 }
 function ubicar(p){
  const z=Number(getComputedStyle(document.documentElement).zoom)||1,rect=p.b.getBoundingClientRect();
  const r={width:rect.width/z,left:rect.left/z,top:rect.top/z,bottom:rect.bottom/z},alto=(window.visualViewport?.height||innerHeight)/z,ancho=(window.visualViewport?.width||innerWidth)/z;
  const abajo=alto-r.bottom-9,arriba=r.top-9,haciaArriba=abajo<210&&arriba>abajo;
  let w=Math.min(Math.max(r.width,245),ancho-16);
  p.caja.style.width=w+'px';
  p.caja.style.left=Math.max(8,Math.min(r.left,ancho-w-8))+'px';
  p.caja.style.maxHeight=Math.max(104,Math.min(350,haciaArriba?arriba:abajo))+'px';
  p.caja.style.top=haciaArriba?'auto':Math.min(r.bottom+5,alto-109)+'px';
  p.caja.style.bottom=haciaArriba?(alto-r.top+5)+'px':'auto';
 }
 function actualizar(p){
  const elegidas=[...p.s.selectedOptions].filter(o=>!o.hidden&&o.value!=='');
  const valor=p.s.multiple?(elegidas.length===1?elegidas[0].text:elegidas.length?elegidas.length+' ensayos elegidos':'Elegí uno o varios ensayos'):
   p.s.selectedOptions[0]?.text||'Sin opciones';
  p.valor.textContent=valor;p.b.setAttribute('aria-label',p.nombre+': '+valor);
  p.b.disabled=p.s.disabled||!opciones(p.s).some(habilitada);
  if(p.b.disabled&&abierto===p)cerrar(false);
  for(const [o,boton] of p.botones)boton.setAttribute('aria-selected',String(o.selected));
  for(const lote of p.lotes){
   const todas=lote.rows.every(o=>o.selected);
   lote.b.setAttribute('aria-pressed',String(todas));
   lote.b.querySelector('.dal-picker-cuenta').textContent=lote.rows.filter(o=>o.selected).length+'/'+lote.rows.length;
  }
  if(abierto===p)ubicar(p);
 }
 function cerrar(foco){
  if(!abierto)return;const p=abierto;abierto=null;
  p.b.setAttribute('aria-expanded','false');
  if(p.caja.matches(':popover-open'))p.caja.hidePopover();
  if(foco&&p.b.isConnected&&!p.b.disabled)p.b.focus();
 }
 function bloque(p,lista,op,etiqueta,soloGrupo=false){
  const filas=op.filter(habilitada);
  if(filas.length<2)return;
  const b=document.createElement('button'),t=document.createElement('span'),n=document.createElement('span');
  b.className='dal-picker-lote';b.type='button';
  t.textContent=etiqueta;n.className='dal-picker-cuenta';
  b.append(t,n);b.setAttribute('aria-label',etiqueta);
  b.onclick=()=>{
   const marcar=!filas.every(o=>o.selected)||soloGrupo&&opciones(p.s).some(o=>o.selected&&!filas.includes(o));
   if(marcar&&soloGrupo)opciones(p.s).forEach(o=>{if(!filas.includes(o))o.selected=false;});
   filas.forEach(o=>{o.selected=marcar;});cambiar(p);
  };
  p.lotes.push({rows:filas,b});lista.append(b);
 }
 function dibujar(p){
  p.lista.replaceChildren();p.lotesBar.replaceChildren();p.botones=new Map();p.lotes=[];
  const ops=opciones(p.s);
  if(p.s.multiple){
   bloque(p,p.lotesBar,ops.filter(o=>o.dataset.noGlobal!=='true'),'Todos los ensayos');
   for(const grupo of p.s.querySelectorAll('optgroup[data-lote]')){
    bloque(p,p.lotesBar,ops.filter(o=>o.parentElement===grupo),grupo.dataset.lote,true);
   }
  }
  let grupoAnterior=null,destino=p.lista;
  for(const o of ops){
   const grupo=o.parentElement?.tagName==='OPTGROUP'?o.parentElement:null;
   if(grupo!==grupoAnterior){
    grupoAnterior=grupo;
    if(grupo){
     destino=document.createElement('div');destino.className='dal-picker-grupo';destino.setAttribute('role','group');destino.setAttribute('aria-label',grupo.label);
     const t=document.createElement('span');t.className='dal-picker-cabecera';t.setAttribute('aria-hidden','true');t.textContent=grupo.label;
     destino.append(t);p.lista.append(destino);
    }else destino=p.lista;
   }
   const item=document.createElement('button'),texto=document.createElement('span'),marca=document.createElement('span');
   item.type='button';item.className='dal-picker-opcion';item.setAttribute('role','option');item.tabIndex=-1;
   item.disabled=!habilitada(o);texto.textContent=o.text;marca.textContent='✓';marca.className='dal-picker-marca';marca.setAttribute('aria-hidden','true');
   item.append(texto,marca);
   item.onclick=()=>{
    if(p.s.multiple)o.selected=!o.selected;else{p.s.value=o.value;cerrar(true);}
    cambiar(p);
   };
   destino.append(item);p.botones.set(o,item);
  }
  actualizar(p);
 }
 function abrir(p,ultima=false){
  if(p.b.disabled||!p.b.getClientRects().length)return;
  if(abierto===p){cerrar(true);return;}
  cerrar(false);dibujar(p);abierto=p;p.caja.showPopover();p.b.setAttribute('aria-expanded','true');ubicar(p);
  const filas=visibles(p);const elegida=filas.find(b=>b.getAttribute('aria-selected')==='true');
  const destino=ultima?filas.at(-1):elegida||filas[0];
  if(destino){destino.focus({preventScroll:true});destino.scrollIntoView({block:'nearest'});}
 }
 for(const s of document.querySelectorAll('select[data-dal-picker]')){
  if(s.required||s.disabled&&s.hasAttribute('data-sin-mejora'))continue;
  const b=document.createElement('button'),valor=document.createElement('span'),flecha=document.createElement('span'),
   caja=document.createElement('div'),lista=document.createElement('div'),lotesBar=document.createElement('div'),pie=document.createElement('div');
  const nombre=s.dataset.dalPicker;
  b.type='button';b.className='dal-picker-trigger';b.id=s.id+'-disparador';b.dataset.selector=s.id;
  b.setAttribute('aria-haspopup','listbox');b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls',s.id+'-opciones');
  flecha.textContent='⌄';flecha.className='dal-picker-flecha';flecha.setAttribute('aria-hidden','true');b.append(valor,flecha);
  caja.className='dal-picker-panel';caja.setAttribute('popover','manual');
  lista.id=s.id+'-opciones';lista.className='dal-picker-lista';lista.setAttribute('role','listbox');lista.setAttribute('aria-label',nombre);lista.setAttribute('aria-multiselectable',String(s.multiple));
  lotesBar.className='dal-picker-lotes';pie.className='dal-picker-pie';
  if(s.multiple){const listo=document.createElement('button');listo.type='button';listo.textContent='Listo';listo.onclick=()=>cerrar(true);pie.append(listo);}
  caja.append(lotesBar,lista,pie);document.body.append(caja);
  const p={s,b,valor,caja,lista,nombre,lotesBar,botones:new Map(),lotes:[]};controles.push(p);
  b.onclick=()=>abrir(p);
  b.onkeydown=e=>{if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();abrir(p,e.key==='ArrowUp');}};
  caja.addEventListener('keydown',e=>{
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cerrar(true);return;}
   if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
   const filas=visibles(p);if(!filas.length)return;
   e.preventDefault();const i=filas.indexOf(document.activeElement),n=filas.length;
   const pos=e.key==='Home'?0:e.key==='End'?n-1:i<0?(e.key==='ArrowDown'?0:n-1):(i+n+(e.key==='ArrowDown'?1:-1))%n;
   filas[pos].focus({preventScroll:true});filas[pos].scrollIntoView({block:'nearest'});
  });
  caja.addEventListener('focusout',e=>{if(abierto===p&&e.relatedTarget&&!caja.contains(e.relatedTarget)&&!b.contains(e.relatedTarget))cerrar(false);});
  s.insertAdjacentElement('afterend',b);s.classList.add('dal-picker-nativo');
  s.addEventListener('change',()=>actualizar(p));s.addEventListener('dal:seleccion-refresco',()=>actualizar(p));
  for(const etiqueta of s.labels||[])etiqueta.addEventListener('click',e=>{if(e.target!==b&&!b.contains(e.target)){e.preventDefault();b.focus();}});
  new MutationObserver(m=>{
   if(abierto===p&&m.some(x=>x.type==='childList'||x.target!==s))dibujar(p);else actualizar(p);
  }).observe(s,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','selected','hidden','label']});
  actualizar(p);
 }
 document.addEventListener('pointerdown',e=>{if(abierto&&!abierto.caja.contains(e.target)&&!abierto.b.contains(e.target))cerrar(false);},true);
 document.addEventListener('keydown',e=>{if(abierto&&e.key==='Escape'){e.preventDefault();cerrar(true);}});
 document.addEventListener('click',()=>{if(abierto&&!abierto.b.getClientRects().length)cerrar(false);});
 window.addEventListener('resize',()=>{if(abierto)ubicar(abierto);});
 document.addEventListener('scroll',e=>{if(abierto&&!abierto.lista.contains(e.target))ubicar(abierto);},true);
 document.addEventListener('dal:refrescar-selectores',()=>controles.forEach(actualizar));
})();
