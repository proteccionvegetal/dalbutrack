/* Viewer for the actual chart produced by the study or R. No calculation or data writes. */
(() => {
  "use strict";
  if (window.DalbuGrafica) return;
  const mounted = new WeakSet(), NS = "http://www.w3.org/2000/svg";
  let dialog, plot, heading, caption, scale, zoom, download, current, releaseUrl;
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const button = (text, action) => {
    const b = el("button", text); b.type = "button"; b.addEventListener("click", action); return b;
  };
  const safeUrl = src => {
    try {const u = new URL(src, document.baseURI); return (
      (u.protocol === "blob:" && u.origin === location.origin) ||
      (/^https?:$/.test(u.protocol) && u.origin === location.origin)
    ) ? u.href : null;} catch {return null;}
  };
  const titleOf = node => node.getAttribute("aria-label") || node.getAttribute("alt") || "Gráfica";
  const sanitize = name => String(name || "DalbuSeed-grafica.svg").replace(/[^a-zA-Z0-9_.-]/g, "-");
  const serialize = source => {
    const copy = source.cloneNode(true);
    copy.setAttribute("xmlns", NS);
    copy.removeAttribute("id"); copy.removeAttribute("class"); copy.removeAttribute("style");
    const box = copy.viewBox.baseVal;
    // Preserve the actual drawing, with its original background and readable vector text.
    if (box.width && box.height) {
      copy.setAttribute("width", String(box.width));
      copy.setAttribute("height", String(box.height));
      const bg = document.createElementNS(NS, "rect");
      bg.setAttribute("x", String(box.x)); bg.setAttribute("y", String(box.y));
      bg.setAttribute("width", String(box.width)); bg.setAttribute("height", String(box.height));
      const color = getComputedStyle(source).backgroundColor;
      bg.setAttribute("fill", !color || color === "rgba(0, 0, 0, 0)" || color === "transparent" ? "#251732" : color);
      copy.insertBefore(bg, copy.firstChild);
      // Add the source title as vector metadata without modifying plotted values.
      const title = document.createElementNS(NS, "title"); title.textContent = titleOf(source); copy.prepend(title);
    }
    copy.setAttribute("font-family", "system-ui, sans-serif");
    return new Blob([new XMLSerializer().serializeToString(copy)], {type:"image/svg+xml;charset=utf-8"});
  };
  const objectFor = (source, options) => {
    if (source.namespaceURI === NS && source.localName === "svg") {
      return {url:URL.createObjectURL(serialize(source)), owned:true, filename:sanitize(options.filename || "DalbuSeed-mortalidad-observada.svg")};
    }
    const url = safeUrl(source.getAttribute("src") || "");
    if (!url || !source.getAttribute("src")) return null;
    // The R panel supplies the original download URL; reuse it byte-for-byte.
    // Only use SVG for SVG assets, never relabel photographs/PNG as vector files.
    const original=safeUrl(source.dataset.rOriginal||url)||url;
    const link = [...(source.parentElement?.querySelectorAll("a[download]") || [])].find(a => a.href === original);
    const name = options.filename || link?.download || (url.endsWith(".png") ? "DalbuSeed-grafica.png" : "DalbuSeed-Abbott.svg");
    return {url,downloadUrl:original,owned:false,filename:sanitize(name)};
  };
  const lightColors = new Map([["#251832","#faf5ff"],["#f4e6fa","#382443"],["#715779","#ded1e9"],["#e5b5ff","#75449f"],["#ff7eac","#b63570"],["#ffd2b1","#ab571d"]]);
  function exportPNG(source,options={}){
    if(!window.DalbuSeedPNG)return;
    const guard=window.DalbuSeedCaptura?.exportGuard?.();
    const check=async()=>source.isConnected&&(!guard||await guard());
    return DalbuSeedPNG.choose(async tema=>{
      let svgText,svgUrl;
      const legends=typeof options.legend==='function'?options.legend():[];
      if(source.namespaceURI===NS){
        svgText=await serialize(source).text();
        if(tema==='light'){
          // Only replace the exact native color palette. No global filter or change of data.
          svgText=svgText.replace(/rgb\(37, 24, 50\)/g,'#251832').replace(/#[0-9a-f]{6}/gi,c=>lightColors.get(c.toLowerCase())||c);
        }
      }else{
        svgUrl=source.dataset.rOriginal?(tema==='light'?source.dataset.rClaro:source.dataset.rOscuro):source.getAttribute('src');
        if(!svgUrl)throw Error('No se generó esa variante en R. Reintentá el análisis.');
      }
      return DalbuSeedPNG.graph({title:options.title?.()||titleOf(source),subtitle:document.getElementById('dalbuseed-actual')?.textContent?.trim()||'',svgText,svgUrl,caption:typeof options.caption==='function'?options.caption():'',legend:legends.map(l=>({...l,color:tema==='light'?(lightColors.get(l.color?.trim().toLowerCase())||l.color):l.color})),filename:(source.namespaceURI===NS?(options.filename||'DalbuSeed-mortalidad-observada.svg'):(objectFor(source,options)?.filename||'DalbuSeed-grafica.svg')).replace(/\.[^.]+$/,'.png')},tema);
    },check);
  }
  const sendDownload = obj => {
    const a = el("a"); a.href = obj.downloadUrl||obj.url; a.download = obj.filename;
    document.body.append(a); a.click(); a.remove();
    if (obj.owned) setTimeout(() => URL.revokeObjectURL(obj.url), 1000);
  };
  const resetZoom = value => {
    scale = value; zoom.textContent = Math.round(scale*100)+"%";
    const img = plot.querySelector("img");
    if(img) {img.style.width = (scale*100)+"%"; img.style.maxWidth = scale === 1 ? "100%" : "none";
      img.style.maxHeight = "none"; img.style.minWidth = scale > 1 ? (scale*100)+"%" : "0";}
  };
  const ensureDialog = () => {
    if (dialog) return;
    const st = el("style");
    st.textContent = ".dalbu-graf-actions{display:flex;flex-wrap:wrap;align-items:center;gap:.3rem;margin:.32rem 0}.dalbu-graf-actions button{padding:.3rem .65rem;min-height:34px;font-size:.8rem}.dalbu-graf-view{box-sizing:border-box;width:min(98vw,72rem);height:94dvh;max-width:none;max-height:none;padding:.6rem;margin:auto;border:1px solid #9a689f;border-radius:1rem;background:radial-gradient(ellipse at top,#442753,#22152d 60%);color:#f6e7f9;box-shadow:0 1rem 3rem #110a18cc;overflow:hidden}.dalbu-graf-view[open]{display:grid;grid-template-rows:auto auto minmax(0,1fr);gap:.4rem}.dalbu-graf-view::backdrop{background:#12091dd9}.dalbu-graf-heading{margin:0;font-size:1.03rem;line-height:1.15}.dalbu-graf-header{display:flex;justify-content:space-between;align-items:center;gap:.4rem}.dalbu-graf-view button{padding:.35rem .6rem;border:1px solid #9867a0;border-radius:.55rem;background:#3d264b;color:#faeaff;min-height:38px;font-weight:700}.dalbu-graf-view button:focus-visible{outline:2px solid #ffb8d8;outline-offset:2px}.dalbu-graf-toolbar{display:flex;align-items:center;gap:.3rem;flex-wrap:wrap;font-size:.8rem}.dalbu-graf-caption{font-size:.75rem;line-height:1.2;padding:.2rem 0;margin:0}.dalbu-graf-pane{min-height:0;min-width:0;overflow:auto;background:#1e1129;border:1px solid #68426b;border-radius:.65rem;display:flex;flex-direction:column;align-items:start;overscroll-behavior:contain}.dalbu-graf-pane img{display:block;flex:none;object-fit:contain;object-position:top left;margin:0;width:100%;max-width:100%;max-height:none;height:auto}.dalbu-graf-legend{display:flex;flex-wrap:wrap;gap:.4rem;font-size:.75rem}.dalbu-graf-legend span{border-radius:.35rem;padding:.2rem .4rem;border:1px solid currentColor}@media(max-width:430px){.dalbu-graf-view{padding:.4rem;width:98vw;height:96dvh}.dalbu-graf-toolbar button{font-size:.75rem;min-height:40px}.dalbu-graf-heading{font-size:.87rem}}";
    document.head.append(st);
    dialog = el("dialog",null,"dalbu-graf-view");
    heading = el("h3", "Gráfica", "dalbu-graf-heading");
    heading.id = "dalbu-graf-title";
    dialog.setAttribute("aria-labelledby", heading.id);
    const head = el("div",null,"dalbu-graf-header");
    head.append(heading, button("Cerrar",()=>dialog.close()));
    const toolbar = el("div",null,"dalbu-graf-toolbar");
    zoom = el("output","100%"); zoom.setAttribute("aria-live","polite");
    const minus=button("−",()=>resetZoom(Math.max(1,scale-.25)));
    minus.setAttribute("aria-label","Alejar gráfica");
    const plus=button("+",()=>resetZoom(Math.min(4,scale+.25)));
    plus.setAttribute("aria-label","Acercar gráfica");
    download=button("Descargar",()=>{if(current)sendDownload(current.source.namespaceURI===NS?objectFor(current.source,current.options):current.object)});
    toolbar.append(minus,zoom,plus,button("Ajustar",()=>resetZoom(1)),download);if(window.DalbuSeedPNG)toolbar.append(button("Descargar PNG",()=>{if(current)exportPNG(current.source,current.options);}));
    caption=el("div",null,"dalbu-graf-caption");
    const tools=el("div");tools.append(toolbar,caption);
    plot=el("div",null,"dalbu-graf-pane");plot.tabIndex=0;plot.setAttribute("aria-label","Gráfica ampliada; desplazar dentro del visor");
    dialog.append(head,tools,plot);document.body.append(dialog);
    dialog.addEventListener("close",()=>{if(releaseUrl)URL.revokeObjectURL(releaseUrl);releaseUrl=null;plot.replaceChildren();current=null;});
  };
  function open(source, options={}) {
    const obj=objectFor(source,options); if(!obj) return false;
    ensureDialog();
    if(releaseUrl)URL.revokeObjectURL(releaseUrl);
    releaseUrl=obj.owned?obj.url:null;
    current={source,options,object:obj};
    heading.textContent=options.title?.() || titleOf(source);
    const img=el("img");img.src=obj.url;img.alt=titleOf(source);plot.replaceChildren(img);
    caption.replaceChildren();
    const notes=typeof options.caption==="function"?options.caption():"";
    if(notes)caption.append(el("p",notes));
    const legends=typeof options.legend==="function"?options.legend():[];
    if(legends?.length){const legend=el("div",null,"dalbu-graf-legend");for(const item of legends){const span=el("span",item.text);if(item.color)span.style.color=item.color;legend.append(span);}caption.append(legend);}
    download.textContent=obj.filename.toLowerCase().endsWith(".svg")?"Descargar SVG":"Descargar gráfica";
    resetZoom(1);if(!dialog.open)dialog.showModal();return true;
  }
  function mount(source,options={}) {
    if(!source || mounted.has(source)) return;
    ensureDialog();mounted.add(source);
    const actions=el("div",null,"dalbu-graf-actions");
    const expand=button("Ampliar gráfica",()=>open(source,options));
    const save=button("Descargar SVG",()=>{const obj=objectFor(source,options);if(obj)sendDownload(obj);});
    actions.append(expand,save);const png=window.DalbuSeedPNG?button("Descargar PNG",()=>exportPNG(source,options)):null;if(png)actions.append(png);
    const update=()=>{
      const isSvg=source.namespaceURI===NS;
      const hasSrc=isSvg||Boolean(source.getAttribute("src")&&safeUrl(source.getAttribute("src")));
      expand.disabled=save.disabled=!hasSrc;if(png)png.disabled=!hasSrc;
      const original=[...(source.parentElement?.querySelectorAll("a[download]")||[])].find(a=>a.href===source.src);
      if(!isSvg&&(original?.download.toLowerCase().endsWith(".png")||source.src?.endsWith(".png")))save.textContent="Descargar PNG";
    };
    source.insertAdjacentElement(source.closest(".r-seed-result")?"beforebegin":"afterend",actions);update();
    if(source.localName==="img")new MutationObserver(update).observe(source,{attributes:true,attributeFilter:["src"]});
  }
  function observe(root,selector="img",options={}) {
    if(!root)return;
    const scan=()=>root.querySelectorAll(selector).forEach(n=>mount(n,options));
    const observer=new MutationObserver(scan);observer.observe(root,{childList:true,subtree:true});scan();return observer;
  }
  function auto() {
    const chart=document.getElementById("chart");
    if(chart)mount(chart,{title:()=>document.getElementById("report-title")?.textContent,caption:()=>document.getElementById("chart-note")?.textContent,legend:()=>[...document.querySelectorAll("#legend span")].map(n=>({text:n.textContent,color:n.style.getPropertyValue("--ink")}))});
    const demo=document.getElementById("r-imagen");if(demo)mount(demo,{filename:"DalbuSeed-SIMULADO-Abbott.svg",caption:()=>"Ejemplo simulado: resultados calculados en R."});
    observe(document.getElementById("esp-analisis-r"),"img");
    observe(document.getElementById("stats-abbott"),"img");
  }
  window.DalbuGrafica=Object.freeze({mount,open,observe,auto});
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",auto,{once:true});else auto();
})();