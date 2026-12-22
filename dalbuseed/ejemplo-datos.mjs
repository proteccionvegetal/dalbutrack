function serializar(cols,rows){return [cols,...rows].map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(";")).join("\n")+"\n";}
export function datosEjemplo(m){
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
const csv=r=>serializar(campos,r.map(x=>[nombre,x.estadio,x.d,x.h,x.etiqueta,x.n,x.estado,'SIMULADO']));
return {plan,salida,csv};
}
