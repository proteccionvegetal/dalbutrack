const $=id=>document.getElementById(id);
const dialog=$("seed-reloj"), face=$("seed-reloj-cara");
let hour=0,minute=0,mode="hour";
const pad=n=>String(n).padStart(2,"0");
function draw(){
 $("seed-reloj-horas").textContent=pad(hour)+" h";
 $("seed-reloj-min").textContent=pad(minute)+" min";
 $("seed-reloj-horas").setAttribute("aria-pressed",String(mode==="hour"));
 $("seed-reloj-min").setAttribute("aria-pressed",String(mode==="minute"));
 $("seed-reloj-ayuda").textContent=mode==="hour"?"Tocá la hora (24 h).":"Tocá los minutos; ajustá de a uno con + o −.";
 $("seed-reloj-ajuste").hidden=mode==="hour";
 face.replaceChildren();
 const center=document.createElement("span");center.className="reloj-centro";face.append(center);
 const values=mode==="hour"?Array.from({length:24},(_,i)=>i):Array.from({length:12},(_,i)=>i*5);
 for(const v of values){
  const b=document.createElement("button");b.type="button";b.textContent=pad(v);
  const a=(mode==="hour"?v%12:v/5)*Math.PI/6;
  const inner=mode==="hour"&&(v===0||v>12),radius=inner?25:42;
  b.style.left=(50+radius*Math.sin(a))+"%";b.style.top=(50-radius*Math.cos(a))+"%";
  b.className=inner?"reloj-num interno":"reloj-num";b.dataset.valor=v;
  b.setAttribute("aria-label",(mode==="hour"?"Hora ":"Minutos ")+pad(v));
  b.setAttribute("aria-pressed",String(v===(mode==="hour"?hour:minute)));
  b.onclick=()=>{if(mode==="hour"){hour=v;mode="minute";}else minute=v;draw();};
  face.append(b);
 }
}
face.addEventListener("click",e=>{
 if(mode!=="minute"||e.target.closest("button"))return;
 const r=face.getBoundingClientRect(),x=e.clientX-(r.left+r.width/2),y=e.clientY-(r.top+r.height/2);
 if(Math.hypot(x,y)<r.width*.18)return;
 minute=(Math.round(Math.atan2(x,-y)*30/Math.PI)+60)%60;draw();
});
$("seed-reloj-abrir").onclick=()=>{
 if($("seed-reloj-abrir").disabled)return;
 const now=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Argentina/Buenos_Aires",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date()).split(":");
 hour=Number($("seed-hora").value||now[0]);minute=Number($("seed-minutos").value||now[1]);mode="hour";draw();dialog.showModal();
};
$("seed-reloj-horas").onclick=()=>{mode="hour";draw();};
$("seed-reloj-min").onclick=()=>{mode="minute";draw();};
$("seed-reloj-resta").onclick=()=>{minute=(minute+59)%60;draw();};
$("seed-reloj-suma").onclick=()=>{minute=(minute+1)%60;draw();};
$("seed-reloj-cancel").onclick=()=>dialog.close();
$("seed-reloj-ok").onclick=()=>{
 if($("seed-reloj-abrir").disabled){dialog.close();return;}
 $("seed-hora").value=pad(hour);$("seed-minutos").value=pad(minute);
 $("seed-hora").dispatchEvent(new Event("input",{bubbles:true}));dialog.close();
};
