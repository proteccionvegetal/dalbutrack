/* Motor común: R/WebAssembly corre en un iframe aislado, sin acceso al DOM ni a la sesión de la app. */
(() => {
  "use strict";
  const base = "https://webr.r-wasm.org/v0.5.8/";
  const label = "lemar-r-1";
  const escapeCsv = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const csv = (cols, rows) => [cols, ...rows].map(row => row.map(escapeCsv).join(";")).join("\n") + "\n";
  const worker = `
    let engine;
    const base = ${JSON.stringify(base)}, label = ${JSON.stringify(label)};
    const enc = new TextEncoder();
    const send = (event, id, data) => parent.postMessage({label, event, id, data}, "*");
    async function start() {
      // The pinned upstream module assumes location.origin is a valid URL.
      // In a sandbox with no allow-same-origin it is "null". Use its own
      // existing cross-origin worker path instead; do not relax the sandbox.
      const pkg = await fetch(base + "webr.mjs", {credentials:"omit", redirect:"error",
        integrity:"sha384-lQqs117421yCRNZ6r78tn9WChpFPyGj6I0ZyYuqYbZ9DQ8F7A7x/MAfS4RWEcXtn"});
      if(!pkg.ok) throw Error("el motor WebR no está disponible.");
      const original=await pkg.text();
      const before="function Se(r){if(h)return!1;";
      if(original.split(before).length!==2)throw Error("la versión de WebR no coincide.");
      const js=original.replace(before,before+'if(location.origin==="null")return!0;');
      const loader=URL.createObjectURL(new Blob([js],{type:"text/javascript"}));
      let mod;
      try{mod=await import(loader);}finally{URL.revokeObjectURL(loader);}
      const r = new mod.WebR({baseUrl: base, channelType: mod.ChannelType.PostMessage,
        interactive: false, downloadTimeout: 60000});
      await r.init();
      await r.evalRVoid('dir.create("/tmp/lemar", showWarnings=FALSE)');
      return r;
    }
    addEventListener("message", async event => {
      if (event.source !== parent || event.data?.label !== label || event.data.action !== "run") return;
      const {id, source, csv, code, outputs, survival} = event.data;
      try {
        if (!engine) engine = start();
        const r = await engine;
        if (survival) {
          const deps=["survival","survminer","ggplot2"];
          const available=await r.evalR('all(vapply(c("survival","survminer","ggplot2"),requireNamespace,logical(1),quietly=TRUE))');
          if (!(await available.toJs()).values[0]){
            send("progress", id, "Descargando e instalando survival, survminer y sus dependencias. La primera vez puede demorar varios minutos.");
            await r.installPackages(deps,{repos:"https://repo.r-wasm.org"});
            const installed=await r.evalR('all(vapply(c("survival","survminer","ggplot2"),requireNamespace,logical(1),quietly=TRUE))');
            if (!(await installed.toJs()).values[0]) throw Error("No se pudieron cargar los paquetes de supervivencia. Abbott permanece disponible.");
          }
        }
        await r.evalRVoid('unlink("/tmp/lemar/out", recursive=TRUE)');
        await r.FS.writeFile("/tmp/lemar/script.R", enc.encode(source));
        await r.FS.writeFile("/tmp/lemar/input.csv", enc.encode(csv));
        await r.evalRVoid('local({source("/tmp/lemar/script.R", local=TRUE, encoding="UTF-8");' + String.fromCharCode(10) + code + String.fromCharCode(10) + '})');
        const files = [];
        for (const x of outputs) {
          if (!/^[a-zA-Z0-9_.-]+$/.test(x.file) || x.file.startsWith(".")) throw Error("Nombre de salida no válido.");
          try {
            const bytes = await r.FS.readFile("/tmp/lemar/out/" + x.file);
            if (bytes.byteLength > 12 * 1024 * 1024) throw Error("El resultado supera el tamaño permitido.");
            files.push({file:x.file, bytes});
          } catch(e) { if (!x.optional) throw e; }
        }
        send("result", id, files);
      } catch(e) { send("error", id, String(e?.message || e).slice(0,1200)); }
    });
    send("ready", 0);
  `;
  function parseCsv(value) {
    value = value.replace(/^\uFEFF/, "");
    const header = value.split(/\r?\n/, 1)[0].replace(/"(?:[^"]|"")*"/g, "");
    const sep = header.includes(";") ? ";" : ",";
    const rows = []; let row = [], field = "", quoted = false;
    for (let i = 0; i < value.length; i++) {
      const c = value[i];
      if (quoted) {
        if (c === '"' && value[i+1] === '"') {field += '"'; i++;}
        else if (c === '"') quoted = false;
        else field += c;
      } else if (c === '"' && !field) quoted = true;
      else if (c === sep) {row.push(field); field = "";}
      else if (c === "\n") {row.push(field); rows.push(row); row=[]; field="";}
      else if (c !== "\r") field += c;
    }
    if (row.length || field) {row.push(field); rows.push(row);}
    return rows;
  }
  const make = (tag, text) => { const n = document.createElement(tag); if (text != null) n.textContent=text; return n; };
  function documentation(node, config, loadSource) {
    const url = new URL(config.scriptUrl, document.baseURI);
    if (url.origin !== location.origin) throw Error("El script debe pertenecer a la misma app.");
    const seed = /Espomero\.R$/i.test(url.pathname);
    let pending;
    const read = loadSource || (() => pending ||= fetch(url, {credentials:"same-origin",redirect:"error"})
      .then(r=>{if(!r.ok)throw Error("No se pudo leer el script.");return r.text();})
      .catch(e=>{pending=null;throw e;}));
    if(config.survival){
      const m=make("details");m.className="r-supervivencia-metodo";m.append(make("summary","Metodología de supervivencia"));
      m.append(make("p","Se estima supervivencia con survival::survfit y se grafica con survminer. Las muertes detectadas entre rondas están censuradas por intervalos; no se asigna una hora exacta ni se inventan insectos."));
      m.append(make("p","El análisis es descriptivo; se informa la auditoría de unidades, las exclusiones y las censuras. No sustituye Abbott ni prueba significancia."));
      m.append(make("p","El script también incluye agricolae (ANOVA, Tukey y Duncan) para una respuesta continua y unidades independientes de un diseño DCA o DBCA confirmado. No se aplica automáticamente a mortalidad ni lecturas repetidas."));
      for(const [title,href] of [["Surv · documentación de survival","https://stat.ethz.ch/R-manual/R-devel/library/survival/html/Surv.html"],["survminer · documentación","https://rpkgs.datanovia.com/survminer/"]]){const a=make("a",title);a.href=href;a.target="_blank";a.rel="noopener noreferrer";m.append(a,make("br"))}
      const d=make("a","Descargar script R completo");d.href=url.href;d.download=url.pathname.split("/").pop();m.append(d);node.append(m);return;
    }
    const method = make("details"); method.className="r-metodo";
    method.append(make("summary","Metodología de Abbott"));
    method.append(make("h4","Fundamento"));
    method.append(make("p","Abbott (1925) corrige la mortalidad observada del tratamiento por la mortalidad natural medida en un testigo no tratado comparable."));
    const formula=make("p","Abbott (%) = 100 × (Mt − Mc) / (100 − Mc)");
    formula.style.cssText="font-weight:700;overflow-wrap:anywhere";method.append(formula);
    method.append(make("p","Mt = mortalidad del tratamiento (%). Mc = mortalidad del testigo (%). Ejemplo ficticio: con Mt = 60 % y Mc = 20 %, Abbott = 50 %. Si Mc = 0 %, la mortalidad corregida coincide con Mt."));
    method.append(make("h4","Aplicación en este ensayo"));
    method.append(make("p", config.historical ? "Registro histórico: se conserva cada estado literal de las 15 macetas por ronda. Abbott compara mortalidad observada (no acumulada) contra su testigo del mismo estadio y tiempo relativo. Las reversiones no se recodifican; la supervivencia excluye trayectorias incompatibles y documenta la exclusión." : seed
      ? "Se analiza cada curasemillas y estadio (VE, V1, V2 o V3) por separado. R compara la misma hora de evaluación entre cada dosis y su testigo. Las muertes confirmadas de rondas anteriores se conservan una sola vez; la mortalidad acumulada se divide por las 15 macetas previstas en cada grupo. Los registros débiles siguen siendo vivos. Si faltan observaciones en cualquiera de los dos grupos, Abbott queda sin calcular."
      : "R suma vivos y muertos de las macetas registradas por tratamiento y minuto de evaluación. La mortalidad observada es 100 × muertos / (vivos + muertos). Los insectos no encontrados se informan aparte y no se incluyen como muertos ni en el denominador. Cada tratamiento se compara con el testigo identificado de la misma ronda; si no existe un testigo único o no hay observaciones válidas, Abbott queda sin calcular."));
    method.append(make("h4","Interpretación y límites"));
    method.append(make("p","Con un testigo de 100 % el denominador es cero y el resultado no es calculable. Los valores negativos se conservan: reflejan menor mortalidad observada en el tratamiento. Una mortalidad elevada del testigo requiere revisar la validez del ensayo de acuerdo con su protocolo; la corrección no reemplaza esa evaluación. Se redondea únicamente el resultado presentado."));
    method.append(make("p","El gráfico y la tabla se generan con R. Una ronda sin resultado válido no equivale a 0 %. Las observaciones repetidas no son réplicas independientes. Abbott es una corrección descriptiva; no es un modelo probit ni una estimación de DL50."));
    if(config.example)method.append(make("p","Este ejemplo emplea resultados precalculados en R a partir de lecturas ficticias. Cambiar fechas reubica las rondas, no modifica los valores de mortalidad."));
    const ref=make("a","Fuente original: W. S. Abbott (1925) · Journal of Economic Entomology, 18, 265–267");
    ref.href="https://doi.org/10.1093/jee/18.2.265a";ref.target="_blank";ref.rel="noopener noreferrer";method.append(ref);
    const code = make("details");code.className="r-codigo";code.append(make("summary","Ver código R"));
    code.append(make("p","Código fuente exacto del análisis: mortalidad y Abbott en R base, supervivencia con paquetes adicionales. No incluye datos, credenciales ni lecturas."));
    const download=make("a","Descargar script .R");download.href=url.href;download.download=seed?"DalbuSeed.R":"DalbuCidex-Abbott.R";code.append(download);
    const status=make("p","Abrí esta sección para consultar el código.");status.setAttribute("role","status");code.append(status);
    const pre=make("pre");pre.className="r-fuente";pre.tabIndex=0;pre.setAttribute("aria-label","Código del script R");
    pre.style.cssText="max-width:100%;max-height:42dvh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font-size:.79rem;line-height:1.5;padding:.55rem;border:1px solid currentColor;border-radius:.5rem;user-select:text";code.append(pre);
    const copy=make("button","Copiar código");copy.type="button";copy.disabled=true;code.append(copy);
    const retry=make("button","Reintentar cargar código");retry.type="button";retry.hidden=true;code.append(retry);
    let source,loading=false;
    async function show(){
      if(!code.open||source||loading)return;
      loading=true;retry.hidden=true;status.textContent="Cargando código R...";
      try{source=await read();pre.textContent=source;copy.disabled=false;status.textContent="Código del archivo utilizado por el análisis.";}
      catch(e){status.textContent="No se pudo cargar el código. Podés reintentar o descargarlo.";retry.hidden=false;}
      finally{loading=false;}
    }
    code.addEventListener("toggle",show);retry.addEventListener("click",show);
    copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(source);status.textContent="Código copiado.";}catch{status.textContent="Seleccioná el código o usá Descargar script .R.";}})
    if(config.runCode&&!config.example){
      const run=make("details");run.append(make("summary","Llamada que ejecuta la aplicación"));
      const body=make("pre",config.runCode);body.style.cssText=pre.style.cssText;run.append(body);code.append(run);
    }
    for(const d of [method,code]){
      d.style.cssText="min-width:0;max-width:100%;margin:.4rem 0;padding:.5rem;border:1px solid currentColor;border-radius:.6rem;overflow-wrap:anywhere";
      d.querySelector("summary").style.cssText="cursor:pointer;font-weight:650;padding:.3rem 0";
    }
    node.append(method,code);
  }
  function mount(node, config) {
    if (!node) throw Error("Falta el panel de análisis.");
    const sourceUrl = new URL(config.scriptUrl, document.baseURI);
    if (sourceUrl.origin !== location.origin) throw Error("El script de análisis debe estar en esta misma app.");
    const heading = make("h3", config.title || "Análisis automático en R");
    const state = make("p", config.manual ? "Ejecutá este análisis para comparar trayectorias de supervivencia. Requiere descargar paquetes R la primera vez." : config.survival ? "Al abrir se calcula supervivencia en R. La primera vez descarga los paquetes." : "Se calcula con los datos de esta vista.");
    if(config.seedLayout)state.className="r-seed-status";
    state.setAttribute("role","status"); state.setAttribute("aria-live","polite");
    const retry = make("button",config.manual?"Calcular supervivencia y gráficos":config.survival?"Reintentar supervivencia":"Reintentar análisis"); retry.type="button"; retry.hidden=!config.manual;
    const vistaFile=(f,tema)=>f.replace(/\.svg$/, "_vista_"+tema+".svg");
    const requestedOutputs=config.seedLayout?config.outputs.flatMap(x=>x.type==="svg"?[x,{file:vistaFile(x.file,"oscuro"),optional:true},{file:vistaFile(x.file,"claro"),optional:true}]:[x]):config.outputs;
    const contents = make("div");if(config.seedLayout)contents.className="r-seed-results";
    let frame, fetchScript, job, done, wanted, timer, seq=0, urls=[], started=!config.manual, disposed=false, cancelRun=null,failedCsv=null;
    const aplicarTema = () => {
      if(!config.seedLayout)return;
      const claro=false;
      for(const im of contents.querySelectorAll("img[data-r-original]")){
        const url=claro?im.dataset.rClaro:im.dataset.rOscuro;im.src=url||im.dataset.rOriginal;
      }
    };
    if(config.seedLayout)addEventListener("dalbu:chart-theme",aplicarTema);
    const loadSource = () => fetchScript ||= fetch(sourceUrl, {credentials:"same-origin", redirect:"error"})
      .then(r=>{if(!r.ok)throw Error("no se pudo leer el script.");return r.text();})
      .catch(e=>{fetchScript=null;throw e;});
    if(config.seedLayout){node.classList.add('r-seed-panel');heading.className='r-seed-heading';node.append(heading,state,retry,contents);documentation(node,config,loadSource);}else{documentation(node,config,loadSource);node.append(heading,state,retry,contents);}
    const clear = () => { urls.forEach(URL.revokeObjectURL); urls=[]; contents.replaceChildren(); };
    const visible = () => node.isConnected && Boolean(node.getClientRects().length) &&
      getComputedStyle(node).visibility !== "hidden";
    function showError(message) {
      state.textContent="No se pudo ejecutar R: " + (config.seedLayout&&/failed to fetch|networkerror|network request/i.test(message)?"No se pudo descargar el motor o los paquetes. Comprobá tu conexión y reintentá.":message);if(config.seedLayout)state.title=message;retry.hidden=false;
    }
    function discardFrame() { frame?.remove(); frame=null; }
    function getFrame() {
      if (frame?.isConnected) return frame.ready;
      const f = make("iframe");
      f.setAttribute("sandbox","allow-scripts");
      f.referrerPolicy="no-referrer"; f.title="Motor local de análisis"; f.hidden=true;
      f.srcdoc='<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' \'wasm-unsafe-eval\' \'unsafe-eval\' blob: https://webr.r-wasm.org; connect-src https://webr.r-wasm.org'+(config.survival?' https://repo.r-wasm.org':'')+'; worker-src blob: https://webr.r-wasm.org"><script>' + worker.replace(/<\/script/gi, "<\\/script") + '<\/script>';
      f.ready = new Promise((resolve,reject) => {
        const cleanup = () => {clearTimeout(limit); removeEventListener("message", open);};
        const open = e => { if (e.source === f.contentWindow && e.data?.label === label && e.data?.event === "ready") {cleanup(); resolve(f);} };
        const limit=setTimeout(()=>{cleanup();reject(Error("el navegador no inició el motor de análisis."));},12000);
        addEventListener("message",open);
      });
      frame=f; node.append(f);
      return f.ready;
    }
    function display(files) {
      clear();
      const decoder = new TextDecoder();
      for (const x of config.outputs) {
        const bytes=files.find(f=>f.file===x.file)?.bytes;
        if (!(bytes instanceof Uint8Array)) continue;
        const area = make("details"); area.open= x.open !== false;if(config.seedLayout)area.className='r-seed-result r-seed-'+x.type;
        area.append(make("summary", x.label));
        const mime = {pdf:"application/pdf",png:"image/png",svg:"image/svg+xml",csv:"text/csv",txt:"text/plain"}[x.type] || "application/octet-stream";
        const url=URL.createObjectURL(new Blob([bytes],{type:mime})); urls.push(url);
        const a=make("a", x.type==="pdf" ? "Ver o guardar PDF" : "Guardar " + x.type.toUpperCase());
        a.href=url; a.download=x.file; a.style.textDecoration="underline";
        if (x.type==="pdf") { a.removeAttribute("download"); a.target="_blank"; a.rel="noopener"; }
        if (x.type==="csv") {
          const rows=parseCsv(decoder.decode(bytes));
          const wrap=make("div"); wrap.style.cssText="overflow:auto;max-height:18rem;margin:.45rem 0";
          wrap.tabIndex=0; wrap.setAttribute("aria-label",x.label);
          const table=make("table"); table.style.width="100%";
          if(rows.length) {
            const h=make("thead"), tr=make("tr"), body=make("tbody");
            rows[0].forEach(value=>{const th=make("th",value); th.scope="col";tr.append(th);});
            h.append(tr); table.append(h);
            for(const row of rows.slice(1,101)) {const tr=make("tr"); row.forEach(v=>tr.append(make("td",v))); body.append(tr);}
            table.append(body);
          }
          wrap.append(table); area.append(wrap);
          if(rows.length>101)area.append(make("p","Se muestran 100 filas. El CSV incluye el resultado completo."));
          if(config.seedLayout&&window.DalbuSeedPNG&&rows.length)area.append(DalbuSeedPNG.button('Tabla PNG',(tema,progress)=>DalbuSeedPNG.table({title:x.label,subtitle:config.exportTitle?.()||'DalbuSeed · Resultados R',headers:rows[0],rows:rows.slice(1),filename:x.file.replace(/\.csv$/,'.png')},tema,progress),config.authorizeExport?.()));
        } else if (["png","svg"].includes(x.type)) {
          const im=make("img"); im.alt=x.label;im.src=url;
          if(config.seedLayout&&x.type==="svg"){
            im.dataset.rOriginal=url;
            for(const [tema,key] of [["oscuro","rOscuro"],["claro","rClaro"]]){
              const v=files.find(f=>f.file===vistaFile(x.file,tema))?.bytes;
              if(v instanceof Uint8Array){const themed=URL.createObjectURL(new Blob([v],{type:"image/svg+xml"}));urls.push(themed);im.dataset[key]=themed;}
            }
          }
          im.style.cssText=config.seedLayout?"display:block;width:100%;max-width:100%;height:auto":"display:block;width:100%;max-height:23rem;object-fit:contain;background:white"; area.append(im);
        } else if(x.type==="txt") {
          const p=make("pre",decoder.decode(bytes));p.style.whiteSpace="pre-wrap";area.append(p);
        }
        area.append(a);contents.append(area);
      }
      aplicarTema();
    }
    async function run(input) {
      if (disposed || job || !visible()) return;
      const id=++seq; job=id; retry.hidden=true;
      clear(); done=null;
      state.textContent=config.survival?"Calculando supervivencia en R…":"Calculando en R… La primera vez puede demorar.";
      let failed=false;
      try {
        const [f, source] = await Promise.all([getFrame(), loadSource()]);
        if(disposed)return;
        const files=await new Promise((resolve,reject)=>{
          const cleanup=()=>{clearTimeout(limit);removeEventListener("message",result);cancelRun=null;};
          const result=e=>{
            if(e.source!==f.contentWindow || e.data?.label!==label || e.data?.id!==id)return;
            if(e.data.event==="result"){cleanup();resolve(e.data.data);}
            else if(e.data.event==="error"){cleanup();reject(Error(e.data.data));}
            else if(e.data.event==="progress")state.textContent=e.data.data;
          };
          const limit=setTimeout(()=>{cleanup();reject(Error("el motor tardó más de lo esperado."));},config.survival?(config.seedLayout?600000:420000):100000);
          cancelRun=()=>{cleanup();reject(Error("Análisis cerrado"));};
          addEventListener("message",result);
          f.contentWindow.postMessage({label,action:"run",id,source,csv:input.csv,code:config.runCode,outputs:requestedOutputs,survival:!!config.survival}, "*");
        });
        if (!disposed && (visible()||config.retainHidden) && wanted?.csv === input.csv) {display(files);done=input.csv;
          state.textContent=config.survival&&!files.some(f=>["supervivencia.svg","supervivencia.pdf"].includes(f.file))?
            "Análisis realizado; no se generó curva. Consultá método y auditoría.":
            "Resultados calculados con los datos de esta vista.";}
      } catch(e) {
        failed=true;failedCsv=input.csv; discardFrame(); clear(); if (!disposed && (visible()||config.retainHidden)) showError(e.message);
      } finally {
        job=null;
        if (!disposed && (!failed || wanted?.csv !== input.csv)) update();
      }
    }
    function update() {
      if(disposed)return;
      if (!visible()) {if(config.retainHidden){clearTimeout(timer);return;}wanted=null;done=null;clearTimeout(timer);clear();return;}
      if(!started)return;
      try { wanted=config.getInput(); }
      catch (e) {clear();showError(e.message);return;}
      if (!wanted?.csv) {done=null;clear();state.textContent="Todavía no hay datos para analizar en esta vista.";retry.hidden=true;return;}
      if (wanted.csv===done || job || (config.seedLayout&&wanted.csv===failedCsv)) return;
      clearTimeout(timer); timer=setTimeout(()=>{if(wanted?.csv && wanted.csv!==done)run(wanted);},220);
    }
    retry.addEventListener("click",()=>{started=true;done=null;failedCsv=null;update();});
    return {update,dispose(){disposed=true;if(config.seedLayout)removeEventListener("dalbu:chart-theme",aplicarTema);wanted=null;done=null;clearTimeout(timer);cancelRun?.();discardFrame();clear();}};
  }
  function mountSurvival(parent,config){
    const section=make("section");section.className="r-supervivencia";section.style.cssText="min-width:0;margin-top:1rem;border-top:1px solid currentColor;padding-top:.7rem";
    parent.append(section);
    const engine=mount(section,{...config,manual:config.auto!==true,survival:true,title:"Supervivencia y gráficos científicos · survival + survminer + ggplot2",outputs:[
      ...(config.seedLayout?[{file:"supervivencia.svg",label:"Curvas de supervivencia (Turnbull)",type:"svg",optional:true},{file:"supervivencia_metodo.txt",label:"Método y estado de análisis",type:"txt",open:false}]:[{file:"supervivencia_metodo.txt",label:"Método y estado de análisis",type:"txt",open:false},{file:"supervivencia.svg",label:"Curvas de supervivencia (Turnbull)",type:"svg",optional:true}]),
      {file:"supervivencia.pdf",label:"Gráfico de supervivencia en PDF",type:"pdf",optional:true,open:false},
      {file:"ggplot_observada.svg",label:"Mortalidad observada · ggplot2",type:"svg",optional:true,open:false},
      {file:"ggplot_abbott.svg",label:"Abbott · ggplot2",type:"svg",optional:true,open:false},
      {file:"ggplot_matriz.svg",label:"Mapa de calor · ggplot2",type:"svg",optional:true,open:false},
      {file:"supervivencia_curvas.csv",label:"Estimaciones de supervivencia",type:"csv",optional:true,open:false},
      {file:"supervivencia_intervalos.csv",label:"Intervalos observados y censuras",type:"csv",open:false},
      {file:"supervivencia_auditoria.csv",label:"Auditoría de trayectorias por unidad",type:"csv",open:false},
      ...(config.historical?[{file:"historico_metodo.txt",label:"Método específico del registro histórico",type:"txt",optional:true,open:false},
        {file:"historico_comparacion_R.csv",label:"Comparación R base, Turnbull y Kaplan–Meier",type:"csv",optional:true,open:false},
        {file:"historico_km.svg",label:"Kaplan–Meier por detección (sensibilidad)",type:"svg",optional:true},
        {file:"historico_km.pdf",label:"Kaplan–Meier en PDF",type:"pdf",optional:true,open:false},
        {file:"historico_logrank.csv",label:"Log-rank global por detección",type:"csv",optional:true,open:false},
        {file:"historico_logrank_holm.csv",label:"Pares ajustados Holm cuando global significativo",type:"csv",optional:true,open:false},
        {file:"historico_eventos.csv",label:"Eventos y censuras de cohortes elegibles",type:"csv",optional:true,open:false}]:[])]});
    return engine;
  }
  window.LemarR=Object.freeze({mount,mountSurvival,csv,documentation});
})();
