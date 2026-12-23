# DalbuCidex: mortalidad corregida (Abbott 1925) en R base; supervivencia opcional con survival y survminer.
abbott_pct <- function(tratado, testigo) {
  stopifnot(is.numeric(tratado), is.numeric(testigo), length(tratado) == length(testigo))
  resultado <- rep(NA_real_, length(tratado))
  valido <- is.finite(tratado) & is.finite(testigo) & tratado >= 0 & tratado <= 100 &
    testigo >= 0 & testigo < 100
  resultado[valido] <- 100 * (tratado[valido] - testigo[valido]) / (100 - testigo[valido])
  resultado
}

cidex_abbott <- function(d) {
  keys <- c("Id", "Tratamiento", "Ronda", "Minuto", "Rol")
  counts <- c("Vivos", "Muertos", "No_encontrados")
  schema <- c(keys, "Maceta", counts)
  stopifnot(is.data.frame(d), all(schema %in% names(d)), nrow(d) > 0L,
            !anyNA(d[schema]), !anyDuplicated(d[c("Id", "Minuto", "Maceta")]),
            is.numeric(d$Minuto), all(is.finite(d$Minuto) & d$Minuto >= 0),
            all(vapply(d[counts], is.numeric, logical(1))))
  n <- as.matrix(d[counts])
  stopifnot(all(is.finite(n) & n >= 0 & n == floor(n)),
            all(d$Rol %in% c("testigo", "tratado", "sin_testigo", "ambiguo")))
  m <- aggregate(d[counts], d[keys], sum)
  m$Observada <- ifelse(m$Vivos + m$Muertos > 0, 100 * m$Muertos / (m$Vivos + m$Muertos), NA_real_)
  control <- m[m$Rol == "testigo", ]
  stopifnot(!anyDuplicated(control$Minuto))
  cual <- match(m$Minuto, control$Minuto)
  ref <- control$Observada[cual]
  corregida <- abbott_pct(m$Observada, ref)
  corregida[m$Rol != "tratado"] <- NA_real_
  estado <- rep("Calculada", nrow(m))
  estado[is.na(cual)] <- "Sin lectura del testigo en esta ronda"
  estado[!is.na(cual) & is.na(ref)] <- "Testigo sin insectos encontrados"
  estado[!is.na(ref) & ref == 100] <- "Testigo con 100 % de mortalidad"
  estado[is.na(m$Observada)] <- "Tratamiento sin insectos encontrados"
  estado[m$Rol == "testigo"] <- "Testigo (referencia)"
  estado[m$Rol == "sin_testigo"] <- "No hay testigo identificado"
  estado[m$Rol == "ambiguo"] <- "Hay más de un testigo identificado"
  out <- data.frame(Tratamiento=m$Tratamiento, Ronda=m$Ronda, Vivos=m$Vivos,
    Muertos=m$Muertos, "No encontrados"=m$No_encontrados,
    "Observada (%)"=round(m$Observada, 2), "Testigo (%)"=round(ref, 2),
    "Abbott (%)"=round(corregida, 2), Estado=estado, check.names=FALSE)
  orden <- order(m$Minuto, m$Rol != "testigo", m$Tratamiento)
  out <- out[orden, , drop=FALSE]
  attr(out,"minuto") <- m$Minuto[orden]
  attr(out,"abbott") <- corregida[orden]
  out
}

# SVG nativo desde R, sin Cairo ni dependencias del sistema (también en WebR).
cidex_abbott_svg <- function(out, archivo) {
  minute <- attr(out,"minuto")
  value <- attr(out,"abbott")
  times <- sort(unique(minute))
  labels <- unique(out$Tratamiento[is.finite(value)])
  colors <- c("#096f54","#794dc4","#ae4203","#2060a4","#845500","#9c2552")
  escape <- function(s) {
    s <- gsub("&","&amp;",s,fixed=TRUE)
    s <- gsub("<","&lt;",s,fixed=TRUE)
    gsub(">","&gt;",s,fixed=TRUE)
  }
  svg <- c('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 910 510" role="img" aria-label="Mortalidad corregida por Abbott">',
           '<rect width="910" height="510" fill="white"/>',
           '<g font-family="system-ui,sans-serif" fill="#142b22">',
           '<text x="455" y="32" text-anchor="middle" font-size="23" font-weight="bold">Mortalidad corregida por ronda (Abbott)</text>')
  if (!length(labels)) {
    svg <- c(svg,'<text x="455" y="240" text-anchor="middle" font-size="18">No hay resultados corregidos para graficar.</text>','</g></svg>')
    writeLines(enc2utf8(svg),archivo,useBytes=TRUE)
    return(invisible(NULL))
  }
  yr <- range(c(0,100,value[is.finite(value)]))
  y <- function(v) 381 - (v-yr[1])*323/diff(yr)
  x <- function(m) if(length(times)>1) 78+(m-minute[which.min(minute)])*556/diff(range(times)) else rep(356,length(m))
  tx <- function(x,y,s,attrs='') sprintf('<text x="%.2f" y="%.2f" %s>%s</text>',x,y,attrs,escape(s))
  line <- function(x1,y1,x2,y2,color,more='') sprintf('<line x1="%.2f" y1="%.2f" x2="%.2f" y2="%.2f" stroke="%s" %s/>',x1,y1,x2,y2,color,more)
  ytick <- pretty(yr,5); ytick <- sort(unique(c(0,ytick[ytick>=yr[1] & ytick<=yr[2]])))
  for (i in ytick) svg <- c(svg,line(78,y(i),634,y(i),if(i==0)"#66786d" else "#d3ddd6"),
    tx(71,y(i)+5,format(i,trim=TRUE), 'text-anchor="end" font-size="12"'))
  take <- if(length(times)==1L) 1L else unique(round(seq(1,length(times),length.out=min(6,length(times)))))
  for (i in take) svg <- c(svg,tx(x(times[i]),405,format(round((times[i]-min(times))/60,2),trim=TRUE),'text-anchor="middle" font-size="11"'))
  svg <- c(svg,tx(355,437,"Horas desde la primera ronda registrada",'text-anchor="middle" font-size="14"'),
           tx(20,73,"Abbott (%)",'font-size="12"'))
  for (i in seq_along(labels)) {
    l <- labels[i]; ref <- which(out$Tratamiento==l)
    z <- value[ref][match(times,minute[ref])]
    col <- colors[(i-1)%%length(colors)+1]
    if(length(z)>1L) for(j in seq_len(length(z)-1L)) if(all(is.finite(z[c(j,j+1L)]))) {
       svg <- c(svg,line(x(times[j]),y(z[j]),x(times[j+1L]),y(z[j+1L]),col,'stroke-width="2.4"'))
    }
    for (j in which(is.finite(z))) svg <- c(svg,
      sprintf('<circle cx="%.2f" cy="%.2f" r="4" fill="%s"><title>%s</title></circle>',
      x(times[j]),y(z[j]),col,escape(paste(l,"·",format(round(z[j],2),trim=TRUE),"%"))))
    # Keep all data series; the table/CSV identify the complete catalogue.
    if(i<=12L) svg <- c(svg,line(653,57+25*i,668,57+25*i,col,'stroke-width="3"'),
                       tx(675,61+25*i,if(nchar(l)>28L)paste0(substr(l,1,25),"…") else l,'font-size="12"'))
  }
  if(length(labels)>12L) svg <- c(svg,tx(650,393,"Nombres completos en tabla/CSV",'font-size="12"'))
  svg <- c(svg,tx(42,476,"Un hueco indica una ronda sin resultado comparable, no una mortalidad de cero.",'font-size="13"'),
           '</g></svg>')
  writeLines(enc2utf8(svg),archivo,useBytes=TRUE)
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

cidex_supervivencia <- function(d,salida) {
  # La escala de Cidex puede ser de reloj; cero representa primera ronda observada.
  o<-cidex_abbott(d) # valida esquema, duplicados y conteos sin modificar datos
  x <- data.frame(Grupo=d$Tratamiento, Unidad=paste(d$Id,d$Maceta,sep="/"),
                  Hora=(d$Minuto-min(d$Minuto))/60,Vivos=d$Vivos,Muertos=d$Muertos,Faltan=d$No_encontrados)
  dalbu_supervivencia(dalbu_cohortes(x, n_previsto=5L),salida,
    "DalbuCidex: frecuencias por maceta, cohorte de cinco insectos, sin identificar insectos ni reconstruir estados. Hora cero = primera ronda registrada. Sólo se incluyen cohortes completas compatibles con mortalidad acumulada; no encontrados y cambios de tamaño excluyen la trayectoria del análisis de supervivencia (los registros originales se conservan).")
  try(dalbu_graficas_ggplot(data.frame(Grupo=o$Tratamiento,Hora=(attr(o,"minuto")-min(d$Minuto))/60,
      Observada=o[["Observada (%)"]],Abbott=o[["Abbott (%)"]]),salida),silent=TRUE)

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
