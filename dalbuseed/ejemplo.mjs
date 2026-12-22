const m=globalThis.Espomero, $=id=>document.getElementById(id);
const nombre='Curasemillas de ejemplo (SIMULADO)';
const plan=m.init().plan;
const campos=['Principio activo','Estado fenológico','Día','Horas desde inicio','Tratamiento','Maceta','Estado del insecto','Origen'];
// Calendario y categorías de DalbuSeed; estados arbitrarios, sin ajuste a ningún insecticida.
const eventos={testigo:[48,96,144],baja:[8,14,24,36,48,72,96,120],alta:[4,6,10,16,22,28,40,48,60,72,90]};
const salida=[];
for(const [i,estadio] of m.stages.entries())for(const [grupo,etiqueta] of Object.entries(m.groups)){
 const bajas=new Set();
 for(const {d,h} of plan[estadio])for(const n of m.pots){
  if(bajas.has(n))continue;
  const orden=(n*7+3*i)%15;
  const limite=eventos[grupo][orden];
  const muere=limite!=null&&h>=limite+(grupo==='testigo'?i*9:i*12);
  const estado=muere?'Muerta':limite!=null&&h>=limite*.65?((n+i)%2?'Viva en planta · débil':'Viva fuera de planta · débil'):((n+i+h)%3?'Viva en planta':'Viva fuera de planta');
  if(muere)bajas.add(n);
  salida.push({estadio,d,h,etiqueta,n,estado});
 }
}
const csv=r=>LemarR.csv(campos,r.map(x=>[nombre,x.estadio,x.d,x.h,x.etiqueta,x.n,x.estado,'SIMULADO']));
const etiqueta=x=>'Día '+x.d+' · +'+x.h+' h';
let pagina=0;
const porPagina=()=>innerHeight<360?3:innerHeight<530?5:8;
const analisis=LemarR.mount($('resultados'),{
 title:'Resultados del ejemplo (R)',scriptUrl:'./Espomero.R?v=abbott2',
 getInput:()=>({csv:csv(salida.filter(x=>x.estadio===$('estadio').value))}),
 runCode:'analizar_espomero("/tmp/lemar/input.csv","/tmp/lemar/out",usar_calendario=FALSE)',
 outputs:[{file:'mortalidad_corregida_abbott.csv',label:'Tabla de Abbott · datos simulados',type:'csv'},
  {file:'mortalidad_corregida_abbott.svg',label:'Gráfico de Abbott · datos simulados',type:'svg'},
  {file:'resumen_por_ronda.csv',label:'Mortalidad observada · datos simulados',type:'csv',open:false}]
});
function fila(x){const tr=document.createElement('tr');for(const valor of [x.etiqueta,x.n,x.estado]){const td=document.createElement('td');td.textContent=valor;tr.append(td)}return tr;}
function pintarTabla(){
 const rows=salida.filter(x=>x.estadio===$('estadio').value&&x.h===Number($('ronda').value));
 const limite=porPagina(), total=Math.max(1,Math.ceil(rows.length/limite));
 pagina=Math.max(0,Math.min(pagina,total-1));
 $('registros').replaceChildren(...rows.slice(pagina*limite,(pagina+1)*limite).map(fila));
 $('resumen').textContent=(pagina+1)+' / '+total+' · '+rows.length+' lecturas';
 $('anterior').disabled=pagina===0;$('siguiente').disabled=pagina+1===total;
}
function pintar(){
 const rondas=plan[$('estadio').value];
 $('rondas').replaceChildren(...rondas.map(x=>{const li=document.createElement('li');li.textContent='D'+x.d+' · +'+x.h+' h';li.setAttribute('aria-label',etiqueta(x));return li}));
 $('ronda').replaceChildren(...rondas.map(x=>new Option(etiqueta(x),x.h)));
 pagina=0;pintarTabla();analisis.update();
}
for(const b of document.querySelectorAll('[data-vista]'))b.addEventListener('click',()=>{
 const vista=b.dataset.vista;
 for(const id of ['plan','tabla','r','fuentes'])$(id).hidden=id!==vista;
 for(const otro of document.querySelectorAll('[data-vista]'))otro.setAttribute('aria-pressed',String(otro===b));
 analisis.update();
});
$('estadio').onchange=pintar;$('ronda').onchange=()=>{pagina=0;pintarTabla();};
$('anterior').onclick=()=>{pagina--;pintarTabla();};$('siguiente').onclick=()=>{pagina++;pintarTabla();};
window.addEventListener('resize',pintarTabla);
$('csv').onclick=()=>{const url=URL.createObjectURL(new Blob(['\uFEFF'+csv(salida)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='DalbuSeed-EJEMPLO-SIMULADO.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)};
pintar();
