(() => {
'use strict';
if(typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function')return;
const create=(tag,text='',cls='')=>{
 const el=document.createElement(tag);
 el.textContent=text;
 if(cls)el.className=cls;
 return el;
};
const button=(text,cls='',action)=>{
 const b=create('button',text,cls);b.type='button';
 if(action)b.addEventListener('click',action);
 return b;
};
const dlg=create('dialog','','cid-picker');
dlg.id='cid-picker';dlg.setAttribute('aria-labelledby','cid-picker-title');
const header=create('div','','cid-picker-head'), title=create('h2');
title.id='cid-picker-title';
header.append(title,button('Cancelar','',()=>dlg.close()));
const body=create('div','','cid-picker-body');
dlg.append(header,body);document.body.append(dlg);
const states=new Map();
const monthFmt=new Intl.DateTimeFormat('es-AR',{month:'long',year:'numeric',timeZone:'UTC'});
const dateFmt=new Intl.DateTimeFormat('es-AR',{dateStyle:'long',timeZone:'UTC'});
const pad=n=>String(n).padStart(2,'0');
const dateIso=d=>d.toISOString().slice(0,10);
function display(el){
 if(el.tagName==='SELECT')return el.selectedOptions[0]?.label||'Elegir';
 if(!el.value)return el.type==='time'?'Elegir hora':'Elegir fecha';
 if(el.type==='time')return el.value.slice(0,5);
 const [date,clock]=el.value.split('T');
 return date.split('-').reverse().join('/')+(clock?' · '+clock.slice(0,5):'');
}
function sync(el,b){
 b.querySelector('.cid-picker-value').textContent=display(el);
 b.hidden=el.hidden;b.disabled=el.disabled;
 b.setAttribute('aria-label',b.dataset.title+': '+display(el));
}
let active=null;
dlg.addEventListener('close',()=>{
 if(dlg.open)return;
 const prev=active;active=null;body.replaceChildren();
 if(prev?.btn.isConnected&&!prev.btn.hidden)prev.btn.focus({preventScroll:true});
});
function commit(v){
 const el=active?.el;
 if(!el?.isConnected||el.disabled||el.hidden){dlg.close();return;}
 el.value=v;
 el.dispatchEvent(new Event('input',{bubbles:true}));
 el.dispatchEvent(new Event('change',{bubbles:true}));
 sync(el,active.btn);dlg.close();
}
function calendar(el){
 const today=new Date();
 const fallback=new Date(Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()));
 const picked=el.value?new Date(el.value.slice(0,10)+'T00:00:00Z'):fallback;
 const month=new Date(picked);month.setUTCDate(1);
 function render(focus){
  const nav=create('div','','cid-picker-nav');
  const page=(offset,where)=>()=>{month.setUTCMonth(month.getUTCMonth()+offset);render(where);};
  const prev=button('‹','',page(-1,'prev')), next=button('›','',page(1,'next'));
  prev.setAttribute('aria-label','Mes anterior');next.setAttribute('aria-label','Mes siguiente');
  const heading=create('strong',monthFmt.format(month));heading.setAttribute('aria-live','polite');
  nav.append(prev,heading,next);
  const grid=create('div','','cid-picker-grid');
  for(const d of ['Lu','Ma','Mi','Ju','Vi','Sá','Do'])grid.append(create('span',d,'cid-picker-weekday'));
  const diff=(month.getUTCDay()+6)%7;
  for(let i=0;i<diff;i++)grid.append(create('span'));
  const cursor=new Date(month);let selected,first;
  while(cursor.getUTCMonth()===month.getUTCMonth()){
   const val=dateIso(cursor), b=button(String(cursor.getUTCDate()),'',()=>{
    if(el.type!=='datetime-local'){commit(val);return;}
    body.replaceChildren();hours(el,val).focus();
   });
   b.setAttribute('aria-label',dateFmt.format(cursor));b.setAttribute('aria-pressed',String(val===el.value.slice(0,10)));
   b.disabled=!!(el.min&&val<el.min||el.max&&val>el.max);
   if(val===dateIso(fallback))b.classList.add('cid-picker-today');
   if(!b.disabled){first??=b;if(val===(el.value.slice(0,10)||dateIso(fallback)))selected=b;}
   grid.append(b);cursor.setUTCDate(cursor.getUTCDate()+1);
  }
  body.replaceChildren(nav,grid);
  return focus==='prev'?prev:focus==='next'?next:selected||first||prev;
 }
 return render();
}
function hours(el,date){
 const row=create('div','','cid-picker-time'), fields=[];
 const val=(date?el.value.split('T')[1]||'':el.value).slice(0,5).split(':');
 const info=create('p','Formato de 24 horas.','muted');
 const form=create('form');
 for(const [i,part] of ['Hora','Minutos'].entries()){
   const label=create('label',part), field=create('input');
   field.type='number';field.inputMode='numeric';field.required=true;field.min='0';field.max=i?'59':'23';
   field.value=val[i]||'';
   label.append(field);row.append(label);fields.push(field);
 }
 const ok=button('Usar hora','cid-picker-primary');ok.type='submit';
 if(date)form.append(create('p','Fecha elegida: '+dateFmt.format(new Date(date+'T00:00:00Z'))),button('Cambiar fecha','',()=>{body.replaceChildren();calendar(el).focus();}));
 form.append(info,row,ok);form.addEventListener('submit',e=>{e.preventDefault();if(form.reportValidity())commit((date?date+'T':'')+fields.map(x=>pad(Number(x.value))).join(':'));});
 body.append(form);
 return fields[0];
}
function options(el){
 const list=create('div','','cid-picker-list');
 let focus;
 for(const option of el.options){
  const b=button(option.label,'',()=>commit(option.value));b.disabled=option.disabled||option.parentNode.disabled===true;
  b.setAttribute('aria-pressed',String(option.selected));list.append(b);
  if(!b.disabled&&(!focus||option.selected))focus=b;
 }
 if(!list.childElementCount)list.append(create('p','No hay opciones disponibles.','muted'));
 body.append(list);
 return focus;
}
function upgrade(el){
 if(states.has(el)||el.multiple)return;
 const label=el.getAttribute('aria-label')||el.labels?.[0]?.textContent.trim()||'Seleccionar';
 const titleText=el.tagName==='SELECT'&&el.labels?.length
  ?Array.from(el.labels[0].childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim()||label
  :label;
 const b=button('','cid-picker-trigger');
 const val=create('span','','cid-picker-value'), icon=create('span',el.tagName==='SELECT'?'⌄':el.type==='time'?'◷':'▦','cid-picker-icon');
 icon.setAttribute('aria-hidden','true');b.append(val,icon);
 b.dataset.title=titleText;b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-controls','cid-picker');
 el.after(b);el.classList.add('cid-picker-source');el.tabIndex=-1;el.setAttribute('aria-hidden','true');
 states.set(el,b);
 function open(e){
  e?.preventDefault();if(el.disabled||el.hidden||dlg.open)return;
  sync(el,b);title.textContent=titleText;body.replaceChildren();active={el,btn:b};
  const focus=el.tagName==='SELECT'?options(el):el.type==='time'?hours(el):calendar(el);
  dlg.showModal();focus?.focus({preventScroll:true});
 }
 b.addEventListener('click',open);
 el.addEventListener('click',open);
 el.addEventListener('focus',()=>{if(!b.hidden&&!b.disabled)b.focus({preventScroll:true});});
 el.addEventListener('change',()=>sync(el,b));
 el.addEventListener('input',()=>sync(el,b));
 sync(el,b);
}
const target='input[type=date],input[type=time],input[type=datetime-local],select';
document.querySelectorAll(target).forEach(upgrade);
let raf=0;
new MutationObserver(list=>{
 let needs=false;
 for(const m of list){
   if(dlg.contains(m.target))continue;
   if(m.target.nodeType===1&&m.target.closest('.cid-picker-trigger'))continue;
   for(const e of m.addedNodes)if(e.nodeType===1){
     if(e.matches(target))upgrade(e);
     e.querySelectorAll(target).forEach(upgrade);
   }
   needs=true;
 }
 if(needs&&!raf)raf=requestAnimationFrame(()=>{
  raf=0;for(const [el,b] of states)if(!el.isConnected){b.remove();states.delete(el);}else sync(el,b);
 });
}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','disabled','selected','value']});
})();
