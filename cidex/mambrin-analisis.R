# Análisis privado de la tesis Mambrin — R base.
# Sólo se ejecuta con las lecturas entregadas por la vista autorizada.
# CLI: Rscript -e 'source("mambrin-analisis.R"); mambrin_run(read.csv("registros.csv"), "salida")'
# Los identificadores de tratamiento corresponden al diseño de este módulo:
# 1 referencia agua, 2 referencia agua+coadyuvante, 3:5 sin, 6:8 con.
# No se presupone equivalencia de formulaciones ni se fabrican lecturas.
mambrin_tiempos <- c(30,60,120,180,1440,2880,4320,10080)
mambrin_etiquetas <- c("30 min","60 min","120 min","180 min","24 h","48 h","72 h","7 d")
mambrin_abbott <- function(mt, mc) {
  ifelse(is.finite(mt) & is.finite(mc) & mt>=0 & mt<=100 & mc>=0 & mc<100,
         100*(mt-mc)/(100-mc),NA_real_)
}
mambrin_preparar <- function(d) {
  claves <- c("tratamiento_id","unidad","tiempo_min")
  necesarios <- c(claves,"tratamiento","vivos","muertos","total_archivo","control_pct_archivo")
  stopifnot(is.data.frame(d),all(necesarios%in%names(d)),nrow(d)>0L)
  for(k in c(claves,"vivos","muertos","total_archivo","control_pct_archivo")) {
    d[[k]] <- suppressWarnings(as.numeric(d[[k]]))
  }
  stopifnot(!anyNA(d[claves]),all(d$tratamiento_id%in%1:8),
    all(d$unidad%in%1:5),all(d$tiempo_min%in%mambrin_tiempos),!anyDuplicated(d[claves]))
  d <- d[order(d$tratamiento_id,d$unidad,d$tiempo_min),,drop=FALSE]
  d$tratamiento <- as.character(d$tratamiento)
  nombres <- sapply(1:8,function(i) {
    x <- unique(d$tratamiento[d$tratamiento_id==i])
    x <- x[!is.na(x)&nzchar(x)]
    if(length(x)>1L) stop("Identidad de tratamiento inconsistente.")
    if(length(x)) x[1] else paste("Tratamiento",i,"sin lectura")
  })
  d$tiempo <- mambrin_etiquetas[match(d$tiempo_min,mambrin_tiempos)]
  d$nominal <- 5L
  # A confirmed contemporaneous adjustment does not edit the source Excel count.
  # The backend supplies the independently confirmed total and its explanation.
  if(!"total_analitico"%in%names(d)) d$total_analitico <- rep(NA_real_,nrow(d))
  if(!"motivo_ajuste"%in%names(d)) d$motivo_ajuste <- rep(NA_character_,nrow(d))
  d$total_analitico <- suppressWarnings(as.numeric(d$total_analitico))
  d$motivo_ajuste <- as.character(d$motivo_ajuste)
  razon <- !is.na(d$motivo_ajuste)&nzchar(trimws(d$motivo_ajuste))
  ajuste_intentado <- !is.na(d$total_analitico)|razon
  d$ajuste_confirmado <- with(d, razon&is.finite(total_analitico)&total_analitico>0&
        total_analitico==floor(total_analitico)&is.finite(vivos)&is.finite(muertos)&
        vivos>=0&muertos>=0&vivos==floor(vivos)&muertos==floor(muertos)&
        vivos+muertos==total_analitico)
  d$conteo_ok <- with(d, ajuste_confirmado|(!ajuste_intentado&is.finite(vivos)&is.finite(muertos)&is.finite(total_archivo)&
        vivos>=0&muertos>=0&vivos==floor(vivos)&muertos==floor(muertos)&
        vivos+muertos==total_archivo&total_archivo==nominal))
  d$total_validado <- ifelse(d$conteo_ok,ifelse(d$ajuste_confirmado,d$total_analitico,d$total_archivo),NA_real_)
  d$porcentaje_ok <- with(d, is.finite(control_pct_archivo)&is.finite(muertos)&is.finite(total_archivo)&
       total_archivo>0&abs(control_pct_archivo-100*muertos/total_archivo)<1e-6)
  d$mortalidad_pct <- ifelse(d$conteo_ok,100*d$muertos/d$total_validado,NA_real_)
  d$muertes_disminuyen <- FALSE
  for(i in unique(interaction(d$tratamiento_id,d$unidad,drop=TRUE))) {
    ix <- which(interaction(d$tratamiento_id,d$unidad,drop=TRUE)==i)
    if(length(ix)>1L) {
      dif <- diff(d$muertos[ix])
      d$muertes_disminuyen[ix] <- c(FALSE,is.finite(dif)&dif<0)
    }
  }
  d$auditoria_R <- ifelse(!d$conteo_ok,"ERROR de conteo; excluido",
    ifelse(d$muertes_disminuyen,"Muertos disminuyen; solo observación puntual",
      ifelse(d$ajuste_confirmado,"Total analítico confirmado; se conserva total y porcentaje archivados",
        ifelse(!d$porcentaje_ok,"Porcentaje de archivo no concuerda (se usa conteo válido)","OK"))))
  list(d=d,nombres=nombres)
}
mambrin_resumir <- function(d,nombres,variante="principal") {
  z <- do.call(rbind,lapply(1:8,function(i) do.call(rbind,lapply(seq_along(mambrin_tiempos),function(j) {
    orig <- d[d$tratamiento_id==i&d$tiempo_min==mambrin_tiempos[j],,drop=FALSE]
    a <- orig[is.finite(orig$mortalidad_pct),,drop=FALSE]
    n <- nrow(a); v <- a$mortalidad_pct
    data.frame(variante=variante,tratamiento_id=i,tratamiento=nombres[i],
      tiempo_min=mambrin_tiempos[j],tiempo=mambrin_etiquetas[j],
      unidades_validas=n,unidades_excluidas=nrow(orig)-n,unidades_sin_lectura=5L-nrow(orig),
      n_insectos=if(n) sum(a$total_validado) else 0,muertos_total=if(n) sum(a$muertos) else NA_real_,
      mortalidad_pct=if(n) 100*sum(a$muertos)/sum(a$total_validado) else NA_real_,
      media_unidad_pct=if(n) mean(v) else NA_real_,DE_pct=if(n>1L) sd(v) else NA_real_,
      min_pct=if(n) min(v) else NA_real_,max_pct=if(n) max(v) else NA_real_,
      descenso=any(orig$muertes_disminuyen),stringsAsFactors=FALSE)
  }))))
  z$control_id <- ifelse(z$tratamiento_id>=6,2L,1L)
  z$control <- nombres[z$control_id]
  ref <- function(i,m) z$mortalidad_pct[z$tratamiento_id==i & z$tiempo_min==m]
  refn <- function(i,m) z$unidades_validas[z$tratamiento_id==i & z$tiempo_min==m]
  z$control_mortalidad_pct <- mapply(ref,z$control_id,z$tiempo_min)
  z$control_unidades_validas <- mapply(refn,z$control_id,z$tiempo_min)
  refN <- function(i,m) z$n_insectos[z$tratamiento_id==i & z$tiempo_min==m]
  z$control_insectos <- mapply(refN,z$control_id,z$tiempo_min)
  z$abbott_pct <- mambrin_abbott(z$mortalidad_pct,z$control_mortalidad_pct)
  z$abbott_pct[z$tratamiento_id==1] <- NA_real_
  z$abbott_vs_agua_pct <- mambrin_abbott(z$mortalidad_pct,mapply(ref,1,z$tiempo_min))
  z$abbott_vs_agua_pct[z$tratamiento_id==1] <- NA_real_
  z
}
mambrin_contrastes <- function(s) do.call(rbind,lapply(seq_along(mambrin_tiempos),function(j) {
  z <- s[s$tiempo_min==mambrin_tiempos[j],,drop=FALSE]
  v <- function(i) z$mortalidad_pct[z$tratamiento_id==i]
  n <- function(i) z$tratamiento[z$tratamiento_id==i]
  do.call(rbind,lapply(3:5,function(i) data.frame(tiempo_min=mambrin_tiempos[j],tiempo=mambrin_etiquetas[j],
    sin=n(i),con=n(i+3),sin_pct=v(i),con_pct=v(i+3),diferencia_pp=v(i+3)-v(i),
    diferencia_controles_pp=v(2)-v(1),diferencia_en_diferencias_pp=(v(i+3)-v(i))-(v(2)-v(1)),
    nota=if(i==5) "Comparación nominal; comprobar identidad de formulaciones" else "Contraste descriptivo; no prueba sinergia")))
}))
# SVG base R sin dispositivo Cairo ni paquetes externos.
mambrin_xml <- function(s) {
 s <- as.character(s); s <- gsub("&","&amp;",s,fixed=TRUE);s <- gsub("<","&lt;",s,fixed=TRUE)
 s <- gsub(">","&gt;",s,fixed=TRUE);s <- gsub('"',"&quot;",s,fixed=TRUE);s
}
mambrin_colores <- c("#566F72","#81938D","#BC3E50","#3267A3","#8659AC","#DD875A","#189C92","#C47CD3")
mambrin_svg <- function(file,title,draw,foot="Datos de la repetición seleccionada — análisis descriptivo.") {
  svg <- c('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 620" role="img">',
    sprintf('<title>%s</title>',mambrin_xml(title)), '<rect width="1000" height="620" fill="#fff"/>',
    '<g font-family="system-ui,sans-serif" fill="#173533">',
    sprintf('<text x="500" y="31" text-anchor="middle" font-size="21" font-weight="700">%s</text>',mambrin_xml(title)),
    draw,sprintf('<text x="35" y="598" font-size="12">%s</text>',mambrin_xml(foot)),'</g></svg>')
  writeLines(enc2utf8(svg),file,useBytes=TRUE)
}
mambrin_text <- function(x,y,t,extra='') sprintf('<text x="%g" y="%g" %s>%s</text>',x,y,extra,mambrin_xml(t))
mambrin_line <- function(x,y,x2,y2,col='#DDE6E7',extra='') sprintf('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" %s/>',x,y,x2,y2,col,extra)
mambrin_point <- function(x,y,col,t,r=4) sprintf('<circle cx="%g" cy="%g" r="%g" fill="%s"><title>%s</title></circle>',x,y,r,col,mambrin_xml(t))
mambrin_fmt <- function(v) ifelse(is.finite(v),paste0(format(round(v,2),trim=TRUE,nsmall=0),"%"),"Sin cálculo")
mambrin_grafico_curvas <- function(s,ids,field,yr,x0=75,x1=920,y0=115,y1=505,legend=TRUE,ylab="Mortalidad (%)") {
  xx <- seq(x0,x1,length.out=8)
  yy <- function(v) y1-(v-yr[1])*(y1-y0)/diff(yr)
  g <- c(mambrin_line(x0,y0,x0,y1,"#526866"),mambrin_line(x0,y1,x1,y1,"#526866"),
         mambrin_text(x0,y0-10,ylab,'font-size="12"'))
  for(v in pretty(yr,5)[pretty(yr,5)>=yr[1]&pretty(yr,5)<=yr[2]]) g <- c(g,
    mambrin_line(x0,yy(v),x1,yy(v),if(v==0)"#637F7B" else "#E1E8E7"),
    mambrin_text(x0-9,yy(v)+4,format(v,trim=TRUE),'font-size="12" text-anchor="end"'))
  for(j in seq_along(xx))g<-c(g,mambrin_text(xx[j],y1+20,mambrin_etiquetas[j],'font-size="11" text-anchor="middle"'))
  for(i in ids) {
    a <- s[s$tratamiento_id==i,,drop=FALSE]; v <- a[[field]][match(mambrin_tiempos,a$tiempo_min)]
    col <- mambrin_colores[i]; estilo <- paste0('stroke-width="2.6"',if(i<=2)' stroke-dasharray="6 4"' else '')
    for(j in 1:7) if(all(is.finite(v[c(j,j+1)]))) g <- c(g,mambrin_line(xx[j],yy(v[j]),xx[j+1],yy(v[j+1]),col,estilo))
    for(j in which(is.finite(v)))g<-c(g,mambrin_point(xx[j],yy(v[j]),col,
      paste(a$tratamiento[1],mambrin_etiquetas[j],mambrin_fmt(v[j]))))
  }
  if(legend) {
    for(k in seq_along(ids)) {
      i<-ids[k]; col<-mambrin_colores[i]; a<-s$tratamiento[s$tratamiento_id==i][1]
      lx<-x0 + ((k-1)%%4)*((x1-x0+30)/4); ly<-52+((k-1)%/%4)*22
      short <- if(nchar(a)>29)paste0(substr(a,1,27),"…") else a
      g<-c(g,mambrin_line(lx,ly,lx+15,ly,col,'stroke-width="3"'),mambrin_text(lx+20,ly+4,short,'font-size="10.8"'))
    }
  }
  c(g,mambrin_text((x0+x1)/2,y1+43,"Momentos nominales (eje categórico)",'font-size="12" text-anchor="middle"'))
}
mambrin_figuras <- function(d,s,f,out) {
  rango <- range(c(0,100,s$abbott_pct[is.finite(s$abbott_pct)]))
  if(rango[1]<0) rango[1]<-floor(rango[1]/10)*10
  mambrin_svg(file.path(out,"mortalidad_8_series.svg"),"Mortalidad observada por tiempo",mambrin_grafico_curvas(s,1:8,"mortalidad_pct",c(0,100)),
    "Denominador: suma de insectos validados por momento. Sin dato válido no equivale a cero.")
  # Paneles independientes, cada eje usa los mismos límites.
  p<-c(mambrin_text(265,55,"Sin coadyuvante",'font-size="15" font-weight="700" text-anchor="middle"'),
       mambrin_text(750,55,"Con coadyuvante",'font-size="15" font-weight="700" text-anchor="middle"'),
       mambrin_grafico_curvas(s,c(1,3,4,5),"mortalidad_pct",c(0,100),x0=62,x1=475,y0=120,y1=495,legend=FALSE),
       mambrin_grafico_curvas(s,c(2,6,7,8),"mortalidad_pct",c(0,100),x0=545,x1=958,y0=120,y1=495,legend=FALSE))
  for(k in 1:8) {
    i<-c(1,3,4,5,2,6,7,8)[k];lx<-if(k<=4)62 else 545; ly<-76+((k-1)%%4)%/%2*14; lx<-lx+((k-1)%%2)*205
    n<-s$tratamiento[s$tratamiento_id==i][1];n<-if(nchar(n)>27)paste0(substr(n,1,25),"…") else n
    p<-c(p,mambrin_line(lx,ly,lx+14,ly,mambrin_colores[i],'stroke-width="2.5"'),mambrin_text(lx+18,ly+4,n,'font-size="10"'))
  }
  mambrin_svg(file.path(out,"mortalidad_paneles.svg"),"Dinámica según coadyuvante",p)
  # Final: puntos de unidad + media; las unidades ausentes no se dibujan.
  z<-s[s$tiempo_min==10080,,drop=FALSE]; yy<-function(v)480-v*3.8
  x<-seq(125,910,length.out=8); g<-c(mambrin_line(72,90,72,480,"#526866"))
  for(v in seq(0,100,20))g<-c(g,mambrin_line(72,yy(v),966,yy(v)),mambrin_text(63,yy(v)+4,v,'font-size="12" text-anchor="end"'))
  for(i in 1:8) {
    a<-d[d$tratamiento_id==i&d$tiempo_min==10080&is.finite(d$mortalidad_pct),,drop=FALSE]
    for(j in seq_len(nrow(a)))g<-c(g,mambrin_point(x[i]+(a$unidad[j]-3)*9,yy(a$mortalidad_pct[j]),mambrin_colores[i], paste("Unidad",a$unidad[j],mambrin_fmt(a$mortalidad_pct[j])),4.5))
    m<-z$mortalidad_pct[z$tratamiento_id==i]
    if(is.finite(m))g<-c(g,mambrin_line(x[i]-26,yy(m),x[i]+26,yy(m),mambrin_colores[i],'stroke-width="4"'),mambrin_text(x[i],yy(m)-13,mambrin_fmt(m),'font-weight="700" font-size="12" text-anchor="middle"'))
    lab<-z$tratamiento[z$tratamiento_id==i]; lab<-if(nchar(lab)>27)paste0(substr(lab,1,25),"…") else lab
    g<-c(g,sprintf('<g transform="translate(%g 493) rotate(37)">%s</g>',x[i]-22,mambrin_text(0,0,lab,'font-size="9.6" text-anchor="start"')))
  }
  mambrin_svg(file.path(out,"mortalidad_final.svg"),"Mortalidad final a 7 días (%)",g,"Puntos: unidades válidas. Línea gruesa: mortalidad agrupada; media/DE por unidad en tabla.")
  mambrin_svg(file.path(out,"abbott.svg"),"Mortalidad corregida por Abbott (%)",mambrin_grafico_curvas(s,2:8,"abbott_pct",rango,ylab="Abbott (%)"),
    "Combinaciones: agua + coadyuvante. Otros: agua. Negativos se conservan.")
  mambrin_svg(file.path(out,"controles.svg"),"Mortalidad observada en los dos controles",mambrin_grafico_curvas(s,1:2,"mortalidad_pct",c(0,100)),
    "Una mortalidad elevada del control requiere verificar el protocolo; Abbott no la valida.")
  # Comparación final sin/con (sin presumir identidad en el tercer par).
  z<-f[f$tiempo_min==10080,,drop=FALSE];g<-c(mambrin_line(65,90,65,480,"#526866"))
  for(v in seq(0,100,20))g<-c(g,mambrin_line(65,yy(v),960,yy(v)),mambrin_text(57,yy(v)+4,v,'font-size="12" text-anchor="end"'))
  for(i in 1:3) {
    cx<-c(220,500,780)[i]
    for(j in 1:2){
      value<-c(z$sin_pct[i],z$con_pct[i])[j]; x0<-cx+if(j==1)-55 else 5
      if(is.finite(value)) g<-c(g,sprintf('<rect x="%g" y="%g" width="50" height="%g" fill="%s"/>',x0,yy(value),480-yy(value),c("#527A85","#DAA36F")[j]),mambrin_text(x0+25,yy(value)-9,mambrin_fmt(value),'font-size="12" text-anchor="middle"'))
    }
    g<-c(g,mambrin_text(cx,509,paste("Par",i),'font-size="13" text-anchor="middle"'))
  }
  g<-c(g,mambrin_text(130,58,"Sin coadyuvante",'font-size="12" fill="#527A85"'),mambrin_text(400,58,"Con coadyuvante",'font-size="12" fill="#AF7738"'))
  mambrin_svg(file.path(out,"comparacion_nugem.svg"),"Comparaciones nominales a 7 días (%)",g,
    "Pares definidos por IDs del diseño. Nombres completos y diferencia en CSV; verificar formulaciones.")
  # Cuadrícula de 40 unidades por 8 tiempos. Sin medición gris, error marcado con X.
  g<-c(); cols<-colorRampPalette(c("#F0F7EF","#90C6A4","#175D4C"))(101)
  for(i in 1:8) {
    nam<-s$tratamiento[s$tratamiento_id==i][1];nam<-if(nchar(nam)>27)paste0(substr(nam,1,25),"…") else nam
    g<-c(g,mambrin_text(17,91+(i-1)*54,nam,'font-size="11"'))
    for(u in 1:5)for(j in 1:8) {
      a<-d[d$tratamiento_id==i&d$unidad==u&d$tiempo_min==mambrin_tiempos[j],,drop=FALSE]
      xx<-215+(j-1)*94; y<-61+((i-1)*5+u-1)*10.8
      val<-if(nrow(a))a$mortalidad_pct[1] else NA_real_; color<-if(is.finite(val))cols[round(val)+1] else "#E3E5E7"
      t<-paste(nam,"Unidad",u,mambrin_etiquetas[j],mambrin_fmt(val))
      g<-c(g,sprintf('<rect x="%g" y="%g" width="92" height="9.5" fill="%s"><title>%s</title></rect>',xx,y,color,mambrin_xml(t)))
      if(nrow(a)&&!a$conteo_ok[1])g<-c(g,mambrin_text(xx+46,y+8,"X",'fill="#A42323" text-anchor="middle" font-size="10"'))
    }
  }
  for(j in 1:8)g<-c(g,mambrin_text(261+(j-1)*94,518,mambrin_etiquetas[j],'font-size="11" text-anchor="middle"'))
  for(i in seq(0,100,20))g<-c(g,sprintf('<rect x="%g" y="545" width="28" height="12" fill="%s"/>',215+i*3,cols[i+1]),mambrin_text(229+i*3,573,paste0(i,"%"),'font-size="10" text-anchor="middle"'))
  mambrin_svg(file.path(out,"matriz_unidades.svg"),"Matriz de unidades",g,
    "Cinco filas por tratamiento. Gris: sin dato válido. X: conteo inválido. Verde: mortalidad creciente.")
}
mambrin_run <- function(d,out,supervivencia=TRUE) {
  x<-mambrin_preparar(d);d<-x$d;nombres<-x$nombres;s<-mambrin_resumir(d,nombres)
  dir.create(out,recursive=TRUE,showWarnings=FALSE)
  w<-function(a,n)write.csv(a,file.path(out,n),row.names=FALSE,na="",fileEncoding="UTF-8")
  w(d,"datos_auditados.csv");w(d[d$auditoria_R!="OK",,drop=FALSE],"incidencias.csv")
  w(s,"resumen_por_tiempo.csv");w(s[s$tiempo_min==10080,],"resumen_final_7d.csv")
  f<-mambrin_contrastes(s);w(f,"contrastes_exploratorios.csv")
  # Sensibilidades no cambian los resultados principales ni el archivo original.
  b<-d; b$mortalidad_pct[b$muertes_disminuyen]<-NA_real_
  affected<-unique(d$tiempo_min[d$muertes_disminuyen])
  variants<-list(s[s$tiempo_min%in%affected,])
  if(any(d$muertes_disminuyen))variants[[length(variants)+1]]<-mambrin_resumir(b,nombres,"alternativa_omitir_descensos")
  se<-do.call(rbind,variants);w(se[se$tiempo_min%in%affected,],"sensibilidad.csv")
  final<-s[s$tiempo_min==10080&s$tratamiento_id>2&is.finite(s$mortalidad_pct),,drop=FALSE]
  top<-if(nrow(final)) {
    maxv<-max(final$mortalidad_pct);p<-final[final$mortalidad_pct==maxv,]
    paste("Mayor mortalidad puntual observada a 7 días entre tratados:",paste(p$tratamiento,collapse=" / "),mambrin_fmt(maxv),".")
  } else "Todavía no hay lecturas válidas finales entre tratados."
  conclusion<-c(paste("Motor:",R.version.string),
    paste(nrow(d),"lecturas recibidas de",nrow(unique(d[c("tratamiento_id","unidad")])),"unidades; válidas:",sum(d$conteo_ok),
      "| descartadas:",sum(!d$conteo_ok),"| descensos de muertos:",sum(d$muertes_disminuyen)),
    paste("Ajustes de total confirmados:",sum(d$ajuste_confirmado),"; conservan el dato de archivo y se aplican sólo al momento registrado."),
    top,"No se modificó ninguna lectura; las sensibilidades son escenarios de auditoría, no correcciones.",
    "Este resultado puntual no prueba eficacia de campo, significancia ni sinergia. Confirmar formulaciones, dosis, protocolo y aleatorización.",
    "El análisis principal no usa ANOVA sobre las lecturas repetidas; supervivencia se calcula por separado sólo en trayectorias compatibles. Mortalidad y Abbott usan sumas de muertos / totales validados; media y DE por unidad se informan aparte.",
    "Abbott conserva negativos y deja vacío si no hay control comparable o éste es del 100%.",
    "Los tiempos son nominales. No se deducen fechas ni horarios; un descenso de muertos debe verificarse en el registro original.")
  writeLines(enc2utf8(conclusion),file.path(out,"conclusiones.txt"),useBytes=TRUE)
  mambrin_figuras(d,s,f,out)
  if(supervivencia) mambrin_supervivencia(d,out)
  invisible(s)
}

# BEGIN DALBU_SUPERVIVENCIA — motor común, sin imputar identidades ni tiempos.
# Requisitos adicionales sólo para este análisis: survival, survminer, ggplot2.
# La carga de paquetes se hace antes de recibir los registros en la interfaz web.
dalbu_intervalos_vacios <- function() data.frame(Grupo=character(), Unidad=character(),
  Desde=numeric(), Hasta=numeric(), Peso=integer(), stringsAsFactors=FALSE)
dalbu_intervalo <- function(grupo,unidad,desde,hasta,peso) data.frame(
  Grupo=as.character(grupo),Unidad=as.character(unidad),Desde=as.numeric(desde),
  Hasta=as.numeric(hasta),Peso=as.integer(peso),stringsAsFactors=FALSE)
dalbu_auditoria <- function(grupo,unidad,estado,observaciones,peso=NA_integer_) data.frame(
  Grupo=as.character(grupo),Unidad=as.character(unidad),Estado=estado,
  Lecturas=observaciones,Insectos=peso,stringsAsFactors=FALSE)
# De conteos agregados se derivan frecuencias por intervalo, NO individuos.
# Sólo cohortes con tamaño constante, sin no encontrados, y muertos no decrecientes.
dalbu_cohortes <- function(x, inicio_conocido=FALSE, n_previsto=NULL) {
  intervalos <- dalbu_intervalos_vacios()
  audit <- dalbu_auditoria(character(),character(),character(),integer(),integer())
  for (ix in split(seq_len(nrow(x)), interaction(x$Grupo,x$Unidad,drop=TRUE))) {
    z <- x[ix, ,drop=FALSE]; z <- z[order(z$Hora),]
    g <- z$Grupo[1]; u <- z$Unidad[1]; n <- z$Vivos+z$Muertos
    razon <- if (anyNA(z[c("Hora","Vivos","Muertos","Faltan")]) ||
      any(!is.finite(as.matrix(z[c("Hora","Vivos","Muertos","Faltan")])))) "Conteo incompleto"
    else if(any(z$Hora<0)|anyDuplicated(z$Hora)|any(n<=0)|any(z$Vivos<0|z$Muertos<0)) "Conteo o ronda inválida"
    else if(any(z$Faltan!=0)) "Hay insectos no encontrados"
    else if(any(n!=n[1]) || (!is.null(n_previsto)&&any(n!=n_previsto))) "Tamaño de cohorte variable"
    else if(any(diff(z$Muertos)<0)) "Muertes decrecientes"
    else "Incluida"
    audit <- rbind(audit,dalbu_auditoria(g,u,razon,nrow(z),if(length(n)&&all(is.finite(n))&&all(n==n[1])) n[1] else NA_integer_))
    if (razon!="Incluida") next
    anteriores <- c(0,head(z$Muertos,-1)); eventos <- z$Muertos-anteriores
    desde <- c(if(inicio_conocido) 0 else NA_real_,head(z$Hora,-1))
    for(j in which(eventos>0)) intervalos <- rbind(intervalos,dalbu_intervalo(g,u,desde[j],z$Hora[j],eventos[j]))
    vivos <- tail(z$Vivos,1)
    if(vivos>0)intervalos <- rbind(intervalos,dalbu_intervalo(g,u,tail(z$Hora,1),NA_real_,vivos))
  }
  list(intervalos=intervalos,auditoria=audit)
}
dalbu_supervivencia <- function(preparado,salida,metodo) {
  dir.create(salida,recursive=TRUE,showWarnings=FALSE)
  d <- preparado$intervalos; a <- preparado$auditoria
  guardar <- function(obj,n) write.csv(obj,file.path(salida,n),row.names=FALSE,na="",fileEncoding="UTF-8")
  guardar(d,"supervivencia_intervalos.csv");guardar(a,"supervivencia_auditoria.csv")
  nota <- c(metodo,
    "Supervivencia descriptiva por censura de intervalo: se desconoce el instante exacto de muerte.",
    "Límite superior vacío = censura derecha; inferior vacío = censura izquierda.",
    "Peso es la frecuencia de eventos o censuras del intervalo, no una nueva observación ni un insecto identificado.",
    "No se calculan pruebas log-rank, Cox, significancias ni intervalos de confianza individuales: las unidades pueden estar agrupadas y las réplicas deben validarse.",
    "No reemplaza Abbott, no imputa lecturas y no extrapola a eficacia de campo.",
    paste("Unidades con trayectoria utilizable:",sum(a$Estado=="Incluida"),"de",nrow(a),". Consultá auditoría para exclusiones."))
  info <- file.path(salida,"supervivencia_metodo.txt")
  writeLines(enc2utf8(nota),info,useBytes=TRUE)
  if(!nrow(d)) {writeLines(enc2utf8(c(nota,"No hay trayectorias compatibles para ajustar curvas.")),info,useBytes=TRUE);return(invisible(NULL))}
  faltan <- c("survival","survminer","ggplot2")
  faltan <- faltan[!vapply(faltan,requireNamespace,logical(1),quietly=TRUE)]
  if(length(faltan)) {writeLines(enc2utf8(c(nota,paste("No se ejecutó: faltan paquetes",paste(faltan,collapse=", "),
    ". En R local: install.packages(c('survival','survminer','ggplot2'))."))),info,useBytes=TRUE);return(invisible(NULL))}
  etapa <- "ajuste Turnbull"
  tryCatch({
    # Turnbull: supervivencia::survfit permite eventos censurados por intervalos.
    curvas <- lapply(split(d,d$Grupo), function(z) {
      fit <- survival::survfit(survival::Surv(Desde,Hasta,type="interval2")~1,
                              data=z,weights=Peso,conf.int=FALSE)
      data.frame(time=fit$time,surv=as.numeric(fit$surv),strata=z$Grupo[1],
                 n.censor=if(is.null(fit$n.censor)) rep(0,length(fit$time)) else fit$n.censor,
                 stringsAsFactors=FALSE)
    })
    s <- do.call(rbind,curvas);s <- s[is.finite(s$time)&is.finite(s$surv),,drop=FALSE]
    if(!nrow(s))stop("No se pudieron estimar puntos de supervivencia.")
    s$strata <- factor(s$strata,levels=unique(s$strata))
    guardar(data.frame(Grupo=s$strata,Hora=s$time,Supervivencia_pct=100*s$surv),"supervivencia_curvas.csv")
    # No usar ggsurvplot_df(): agrega automáticamente (0,1), que no es
    # identificable para una cohorte con censura izquierda. Usar la temática
    # de survminer en un gráfico ggplot2 de los puntos de Turnbull sin imputar.
    etapa <- "construcción ggplot2"
    p <- ggplot2::ggplot(s,ggplot2::aes(x=time,y=surv,colour=strata,group=strata)) +
      ggplot2::geom_step(linewidth=0.9,direction="hv") + ggplot2::geom_point(size=2.1) +
      ggplot2::scale_y_continuous(labels=scales::label_percent(),limits=c(0,1)) +
      ggplot2::labs(x="Horas de seguimiento",y="Supervivencia estimada",colour="Tratamiento",
        title="Supervivencia (censura por intervalos)",
        subtitle="Turnbull: puntos estimados; no indican el instante exacto de muerte") +
      survminer::theme_survminer(base_size=12) +
      ggplot2::theme(legend.position="bottom") +
      ggplot2::guides(colour=ggplot2::guide_legend(ncol=2))
    etapa <- "exportación PDF"
    ggplot2::ggsave(file.path(salida,"supervivencia.pdf"),plot=p,device="pdf",width=10,height=6)
    etapa <- "exportación SVG"
    dalbu_svg_ggplot(p,file.path(salida,"supervivencia.svg"),10,6)
    writeLines(enc2utf8(c(nota,"Motor: survival::survfit (Turnbull) + ggplot2 con tema de survminer. No se agrega supervivencia de 100 % al origen.",
      paste("Versiones:",as.character(packageVersion("survival")),as.character(packageVersion("survminer"))))),info,useBytes=TRUE)
    invisible(s)
  },error=function(e){writeLines(enc2utf8(c(nota,paste("No se pudo ajustar o graficar (",etapa,"):",conditionMessage(e)))),info,useBytes=TRUE);invisible(NULL)})
}
# END DALBU_SUPERVIVENCIA

mambrin_supervivencia <- function(d,salida) {
  prep <- mambrin_preparar(d); d <- prep$d
  x <- data.frame(Grupo=d$tratamiento,Unidad=paste(d$tratamiento_id,d$unidad,sep="/"),
     Hora=d$tiempo_min/60,Vivos=ifelse(d$conteo_ok,d$vivos,NA_real_),
     Muertos=ifelse(d$conteo_ok,d$muertos,NA_real_),Faltan=0L)
  dalbu_supervivencia(dalbu_cohortes(x,inicio_conocido=TRUE,n_previsto=5L),salida,
    "Tesis Mambrin: tiempos nominales desde inicio; frecuencias por unidad experimental. Las trayectorias con total ajustado que cambia el tamaño o descenso de muertes quedan fuera únicamente del análisis de supervivencia; se conservan en mortalidad puntual y Abbott. Sólo una repetición: interpretación exploratoria.")
  s<-mambrin_resumir(d,prep$nombres)
  try(dalbu_graficas_ggplot(data.frame(Grupo=s$tratamiento,Hora=s$tiempo_min/60,
      Observada=s$mortalidad_pct,Abbott=s$abbott_pct),salida),silent=TRUE)
  if(requireNamespace("ggplot2",quietly=TRUE))try({
    d$Unidad_grafico<-factor(paste(d$tratamiento_id,d$unidad,sep="."),levels=rev(unique(paste(d$tratamiento_id,d$unidad,sep="."))))
    p<-ggplot2::ggplot(d,ggplot2::aes(x=factor(tiempo,levels=mambrin_etiquetas),y=Unidad_grafico,fill=mortalidad_pct))+
      ggplot2::geom_tile(colour="white",linewidth=.15)+
      ggplot2::scale_fill_gradient(low="#e8f5ef",high="#0a5941",limits=c(0,100),na.value="#c5c5c5")+
      ggplot2::labs(title="Matriz de mortalidad por unidad experimental",x="Momento",y="Tratamiento · unidad",fill="Mortalidad (%)")+
      ggplot2::theme_minimal(base_size=11)
    dalbu_svg_ggplot(p,file.path(salida,"ggplot_matriz.svg"),10,9)
  },silent=TRUE)

}


# Gráficos alternativos ggplot2: se conservan los resultados y SVG originales.
# WebR dispone del dispositivo Cairo de R, que evita la incompatibilidad de
# systemfonts/svglite en determinadas versiones WebAssembly.
dalbu_svg_ggplot <- function(p,ruta,w=10,h=6) {
  if(capabilities("cairo")){
    grDevices::svg(filename=ruta,width=w,height=h,bg="white")
    on.exit(grDevices::dev.off(),add=TRUE)
    print(p)
  } else if(requireNamespace("svglite",quietly=TRUE)){
    ggplot2::ggsave(ruta,p,device=svglite::svglite,width=w,height=h)
  } else stop("Dispositivo SVG no disponible; el PDF vectorial sigue disponible.")
}
dalbu_graficas_ggplot <- function(x,salida) {
  if(!requireNamespace("ggplot2",quietly=TRUE))return(invisible(NULL))
  stopifnot(all(c("Grupo","Hora","Observada","Abbott")%in%names(x)))
  for(k in c("Observada","Abbott")){
    z<-x[is.finite(x[[k]]),,drop=FALSE]
    if(!nrow(z))next
    z$Porcentaje<-z[[k]]
    p<-ggplot2::ggplot(z,ggplot2::aes(x=Hora,y=Porcentaje,colour=Grupo))+
      ggplot2::geom_point(size=2.4,alpha=.92)+
      ggplot2::labs(title=if(k=="Abbott")"Mortalidad corregida (Abbott)" else "Mortalidad observada",
        subtitle="Puntos: rondas calculables; sin completar observaciones faltantes",
        x="Horas de seguimiento",y="Mortalidad (%)",colour="Tratamiento")+
      ggplot2::theme_bw(base_size=12)+ggplot2::theme(legend.position="bottom")+
      ggplot2::guides(colour=ggplot2::guide_legend(ncol=2))
    if(k=="Abbott")p<-p+ggplot2::geom_hline(yintercept=0,colour="grey55",linetype=2)
    dalbu_svg_ggplot(p,file.path(salida,paste0("ggplot_",tolower(k),".svg")),10,6)
  }
  invisible(NULL)
}

# Comparación de medias (agricolae), exclusivamente para otro diseño validado.
# No se ejecuta automáticamente sobre mortalidad, conteos ni rondas repetidas.
# datos: una fila por unidad independiente y respuesta continua (Unidad,
# Tratamiento, Respuesta; Bloque si corresponde). Confirmar diseño/aleatorización.
dalbu_medias_agricolae <- function(datos,salida="resultados-medias",diseno=c("DCA","DBCA"),
                                   prueba=c("Tukey","Duncan"),confirmar_independencia=FALSE) {
  diseno<-match.arg(diseno);prueba<-match.arg(prueba)
  if(!isTRUE(confirmar_independencia)) stop("Confirmá unidades independientes y respuesta continua antes del ANOVA.")
  if(!requireNamespace("agricolae",quietly=TRUE)) stop("Instalá agricolae: install.packages('agricolae')")
  cols<-c("Unidad","Tratamiento","Respuesta",if(diseno=="DBCA")"Bloque")
  stopifnot(is.data.frame(datos),all(cols%in%names(datos)),!anyNA(datos[cols]),
            !anyDuplicated(datos$Unidad),is.numeric(datos$Respuesta),all(is.finite(datos$Respuesta)),
            length(unique(datos$Respuesta))>2)
  d<-datos[cols];d$Tratamiento<-factor(d$Tratamiento)
  stopifnot(nlevels(d$Tratamiento)>=2L,all(table(d$Tratamiento)>=2L))
  if(diseno=="DBCA"){
    d$Bloque<-factor(d$Bloque)
    stopifnot(nlevels(d$Bloque)>=2L,all(table(d$Bloque,d$Tratamiento)==1L))
    modelo<-aov(Respuesta~Bloque+Tratamiento,data=d)
  }else modelo<-aov(Respuesta~Tratamiento,data=d)
  stopifnot(df.residual(modelo)>0L,all(is.finite(residuals(modelo))),var(residuals(modelo))>0)
  dir.create(salida,recursive=TRUE,showWarnings=FALSE)
  ns<-length(residuals(modelo))
  normalidad<-if(ns>=3L&&ns<=5000L) shapiro.test(residuals(modelo)) else NULL
  homogeneidad<-fligner.test(residuals(modelo),d$Tratamiento)
  capture.output(summary(modelo),normalidad,homogeneidad,file=file.path(salida,"ANOVA_supuestos.txt"))
  pdf(file.path(salida,"diagnostico_residuos.pdf"));par(mfrow=c(2,2));plot(modelo);dev.off()
  # No presentar letras sin revisar el modelo. Una prueba no significativa no
  # prueba supuestos; si se rechaza alguno, se detiene la comparación automática.
  if(is.null(normalidad)||normalidad$p.value<0.05||homogeneidad$p.value<0.05)
    stop("Revisá los supuestos y el diagnóstico antes de comparar medias.")
  comparacion<-if(prueba=="Tukey")agricolae::HSD.test(modelo,"Tratamiento",group=TRUE,console=FALSE)
    else agricolae::duncan.test(modelo,"Tratamiento",group=TRUE,console=FALSE)
  write.csv(comparacion$groups,file.path(salida,"comparacion_medias.csv"))
  capture.output(comparacion,file=file.path(salida,"resultado.txt"))
  invisible(list(modelo=modelo,comparacion=comparacion,normalidad=normalidad,homogeneidad=homogeneidad))
}
