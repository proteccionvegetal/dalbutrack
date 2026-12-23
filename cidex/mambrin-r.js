(() => {
  "use strict";
  const scriptUrl = new URL("mambrin-analisis.R?v=survival1", document.currentScript.src);
  const cols=["tratamiento_id","tratamiento","unidad","tiempo_min","tiempo","vivos","muertos","total_archivo","control_pct_archivo","fila_origen","reloj_archivo","alerta","total_analitico","motivo_ajuste"];
  const graphNames=[
    ["mortalidad_8_series.svg","Curvas de mortalidad de los ocho tratamientos"],
    ["mortalidad_paneles.svg","Comparación de curvas (sin / con coadyuvante)"],
    ["mortalidad_final.svg","Mortalidad final: unidades y media"],
    ["abbott.svg","Curvas de mortalidad corregida por Abbott"],
    ["controles.svg","Mortalidad de los controles"],
    ["comparacion_nugem.svg","Comparaciones nominales con / sin coadyuvante"],
    ["matriz_unidades.svg","Matriz de mortalidad por unidad experimental"]
  ];
  const outputs=[
    {file:"conclusiones.txt",type:"txt",label:"Síntesis automática y límites (R)"},
    {file:"resumen_final_7d.csv",type:"csv",label:"Resultados finales a 7 días"},
    ...graphNames.map(([file,label])=>({file,label,type:"svg",open:true})),
    {file:"resumen_por_tiempo.csv",type:"csv",label:"Resultados por momento, Abbott y DE",open:false},
    {file:"incidencias.csv",type:"csv",label:"Auditoría de inconsistencias",open:false},
    {file:"sensibilidad.csv",type:"csv",label:"Sensibilidad: escenarios alternativos sin cambiar registros",open:false},
    {file:"contrastes_exploratorios.csv",type:"csv",label:"Contrastes descriptivos entre grupos nominales",open:false},
    {file:"datos_auditados.csv",type:"csv",label:"Todas las lecturas auditadas, con procedencia",open:false}
  ];
  const runCode='d <- read.csv2("/tmp/lemar/input.csv", dec=".", check.names=FALSE, colClasses="character", fileEncoding="UTF-8"); mambrin_run(d, "/tmp/lemar/out", supervivencia=FALSE)';
  const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el};
  const active=new WeakMap();
  const link=(text,url)=>{const a=make("a",text);a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a;};
  function methods(){
    const el=make("details");el.className="mr-metodo";el.append(make("summary","Método de análisis · fuentes y precauciones"));
    const p=[
      "R base calcula desde los conteos recibidos en la repetición seleccionada. La mortalidad agrupada usa suma de muertos / suma de insectos validados, con cinco nominales salvo ajuste confirmado. Se informa también media y DE entre unidades. Los momentos se presentan como categorías nominales; no como observaciones independientes ni horas reconstruidas.",
      "Abbott (%) = 100 × (Mt − Mc) / (100 − Mc). Los tratamientos sin coadyuvante se comparan con el agua; los combinados con agua + coadyuvante; el coadyuvante solo, con agua. Sin control válido o si éste llega al 100 %, el resultado queda vacío; no se recortan valores negativos. Las sensibilidades se muestran separadas y jamás modifican el registro.",
      "Se excluyen conteos sin total válido. Un ajuste de total confirmado válido y documentado se aplica sólo a la lectura correspondiente; se conservan conteos y campos de archivo originales. Un descenso entre las muertes registradas en tiempos sucesivos se señala y sólo se interpreta como lectura puntual; no se asume mortalidad acumulada. El porcentaje archivado nunca sustituye automáticamente los conteos. El análisis de supervivencia es exploratorio y separado; excluye únicamente las trayectorias incompatibles con una cohorte estable. No se aplican pruebas de significancia sin validar diseño e independencia.",
      "Una mortalidad elevada del control requiere revisar el protocolo, el material y las condiciones de ensayo. La mortalidad no implica eficacia de campo, prevención de transmisión ni sinergia. Confirmar la etiqueta y la formulación efectivamente utilizada antes de atribuir un efecto a un ingrediente activo; no se presupone identidad entre el tercer par nominal."
    ];
    p.forEach(t=>el.append(make("p",t)));
    const refs=make("ul");
    for (const [title,url] of [
      ["Abbott (1925), método de corrección — Journal of Economic Entomology","https://doi.org/10.1093/jee/18.2.265a"],
      ["Machado et al. (2024), susceptibilidad de poblaciones de D. maidis — Pest Management Science","https://doi.org/10.1002/ps.8237"],
      ["Dias et al. (2025), resistencia a bifentrina — Pest Management Science","https://doi.org/10.1002/ps.8848"],
      ["IRAC, clasificación oficial de mecanismos de acción","https://irac-online.org/mode-of-action/"],
      ["Piepho et al. (2024), consideraciones estadísticas para Abbott","https://doi.org/10.1007/s41348-024-00968-0"]]){
      const li=make("li");li.append(link(title,url));refs.append(li);
    }
    el.append(refs);return el;
  }
  function mount(container,{registros,repeticion,metadata}={}){
    if(!(container instanceof Element))throw Error("Falta el panel privado de análisis.");
    active.get(container)?.destroy();
    container.replaceChildren();
    const wrap=make("section");wrap.className="mr-shell";
    const title=make("h3","Análisis R · Repetición "+String(repeticion??"seleccionada"));wrap.append(title);
    const hint=make("p","Cálculo local en WebR a partir de las lecturas autorizadas. No modifica ni publica datos.");hint.className="mr-help";wrap.append(hint);
    const method=methods();wrap.append(method);
    const actions=make("div");actions.className="mr-actions";
    const source=make("a","Descargar código fuente R");source.href=scriptUrl.href;source.download="Mambrin-analisis.R";actions.append(source);
    const execute=make("button","Ejecutar / actualizar análisis R");execute.type="button";actions.append(execute);
    wrap.append(actions);
    const target=make("div");target.className="mr-result";wrap.append(target);container.append(wrap);
    let engine=null,survivalEngine=null, observer=null, rows=Array.isArray(registros)?registros:null, disposed=false, started=false, encoded=null;
    const ensure=()=>{
      if(disposed)return;
      if(!rows?.length){target.textContent="No hay datos disponibles para esta repetición.";return;}
      if(!window.LemarR?.mount || !window.LemarR?.csv){
        target.textContent="No se ha cargado el motor WebR. Descargá el código R para ejecutarlo localmente o volvé a abrir el módulo.";return;
      }
      // La única representación de las lecturas queda en memoria del panel privado.
      encoded ||= window.LemarR.csv(cols,rows.map(row=>cols.map(key=>row[key]??"")));
      if(!engine){
        target.replaceChildren();
        engine=window.LemarR.mount(target,{
          title:"Resultados reproducibles en R",
          scriptUrl:scriptUrl.href,outputs,runCode,
          getInput:()=>disposed?null:{csv:encoded}
        });
        // El motor genérico también sirve para otras pantallas con fórmulas distintas.
        // Reemplazar su explicación de la vista estándar por la específica de Mambrin.
        target.querySelector(".r-metodo")?.remove();
        const code=target.querySelector(".r-codigo");
        if(code){const a=code.querySelector("a[download]");if(a)a.download="Mambrin-analisis.R";}
        survivalEngine=window.LemarR.mountSurvival?.(target,{scriptUrl:scriptUrl.href,
          runCode:'d <- read.csv2("/tmp/lemar/input.csv",dec=".",check.names=FALSE,colClasses="character",fileEncoding="UTF-8"); mambrin_supervivencia(d,"/tmp/lemar/out")',
          getInput:()=>disposed?null:{csv:encoded}});
      }
      engine.update();survivalEngine?.update();
    };
    execute.addEventListener("click",()=>{started=true;ensure();});
    if(rows?.length && typeof IntersectionObserver==="function"){
      observer=new IntersectionObserver(entries=>{
        if(!started&&entries.some(e=>e.isIntersecting)){started=true;observer.disconnect();ensure();}
      });
      observer.observe(wrap);
    }else if(rows?.length){started=true;setTimeout(ensure,0);}
    else{ensure();execute.disabled=true;}
    const handle={
      update:ensure,
      destroy(){
        if(disposed)return;
        disposed=true;observer?.disconnect();rows=null;encoded=null;
        // La eliminación del panel termina su iframe aislado; update revoca salidas Blob.
        wrap.remove();engine?.update();survivalEngine?.update();active.delete(container);
      }
    };
    active.set(container,handle);
    return handle;
  }
  window.MambrinR=Object.freeze({mount});
})();
