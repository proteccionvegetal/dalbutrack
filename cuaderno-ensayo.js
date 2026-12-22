// Notas de la edición. No se convierten en lecturas ni se asocian a macetas o plantas.
window.cuadernoEnsayo=function(id,guardar,mensaje){
 const dialog=document.createElement('dialog');
 dialog.className='dt-journal';
 dialog.innerHTML=`<h2>Cuaderno de la edición</h2>
 <p>Estas notas se conservan aparte de las lecturas.</p>
 <button type="button" name="close">Cerrar</button>
 <button type="button" name="new">Nueva nota</button>
 <form hidden>
 <label>Fecha <input type="date" required name="fecha"></label>
 <label>Referencia <input required maxlength="120" name="referencia"></label>
 <label>Observación <textarea maxlength="2000" name="observacion"></textarea></label>
 <button type="submit">Guardar nota</button><button type="button" name="cancel">Cancelar</button>
 </form><p role="status"></p><ul></ul>`;
 const panel=document.querySelector('#programa');
 panel.append(dialog);
 const el=s=>dialog.querySelector(s),form=el('form'),list=el('ul'),status=el('[role=status]');
 const button=document.createElement('button');
 button.type='button';button.textContent='Cuaderno';
 panel.querySelector('.dt-time').append(button);
 let edit=null,role,enabled=false,pending=false,baseline='',signature;
 const values=()=>Object.fromEntries(new FormData(form));
 const dirty=()=>!form.hidden&&JSON.stringify(values())!==baseline;
 function close(){
   if(pending||dirty()&&!confirm('¿Descartar la nota sin guardar?'))return false;
   form.hidden=true;edit=null;form.reset();status.textContent='';return true;
 }
 function open(row){
   if(!enabled||!close())return;
   edit=row;
   if(row)for(const k of ['fecha','referencia','observacion'])form.elements[k].value=row[k]||'';
   form.hidden=false;baseline=JSON.stringify(values());form.elements.fecha.focus();
 }
 button.onclick=()=>dialog.showModal();
 el('[name=new]').onclick=()=>open(null);
 el('[name=cancel]').onclick=close;
 el('[name=close]').onclick=()=>{if(close())dialog.close()};
 dialog.oncancel=e=>{if(!close())e.preventDefault()};
 form.oninput=()=>status.textContent='Borrador sin guardar';
 async function send(row,data){
   const ok=await guardar(data?'dalbu_real_guardar':'dalbu_real_archivar',{
     p_ensayo:id,p_id:row?.id??null,p_revision:row?.revision??null,...data
   },res=>data?!!res?.id&&Number.isInteger(res.revision):res===true);
   if(ok){form.hidden=true;edit=null;}
   status.textContent=document.querySelector('#conexion').textContent;
 }
 form.onsubmit=e=>{
   e.preventDefault();
   if(!enabled||!(edit?role.editar:role.cargar))return;
   const v=values();
   void send(edit,{p_fecha:v.fecha,p_referencia:v.referencia.trim(),p_observacion:v.observacion.trim()});
 };
 function action(li,label,fn){
   const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;li.append(b);
 }
 return {dirty,controls(ready,busy){
   enabled=ready;pending=busy;
   list.inert=!ready;form.inert=busy;
   el('[name=new]').disabled=!ready;
   el('form button[type=submit]').disabled=!ready||!(edit?role?.editar:role?.cargar);
   if(busy&&dialog.open)status.textContent='Pendiente de confirmación…';
 },render(rows,r){
   role=r;const next=JSON.stringify([rows,r]);
   if(next===signature)return;signature=next;
   el('[name=new]').hidden=!r.cargar;
   list.replaceChildren();
   for(const row of rows){
     const li=document.createElement('li');
     li.textContent=[row.fecha,row.referencia,row.observacion].filter(Boolean).join(' · ');
     if(r.editar)action(li,'Corregir',()=>open(row));
     if(r.borrar)action(li,'Archivar',()=>{
       if(enabled&&form.hidden&&confirm('¿Archivar esta nota?'))void send(row,null);
       else if(!form.hidden)status.textContent='Terminá la nota abierta antes de archivar.';
     });
     list.append(li);
   }
 }};
};
