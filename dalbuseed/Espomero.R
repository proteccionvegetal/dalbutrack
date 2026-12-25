#!/usr/bin/env Rscript
# Espomero | Resumen descriptivo de curasemillas por ronda.
# Mortalidad y Abbott: R base. Supervivencia: survival, survminer, ggplot2 (opcional). Exportá la Planilla de Espomero como CSV.
# Rscript Espomero.R espomero-lecturas.csv [carpeta_salida]
# Rscript Espomero.R --demo [carpeta_salida]
# Si ajustaste las rondas: Rscript Espomero.R datos.csv salida --solo-rondas-registradas
# También: source("Espomero.R"); analizar_espomero("espomero-lecturas.csv")

abbott_pct <- function(tratado, testigo) {
  stopifnot(is.numeric(tratado), is.numeric(testigo), length(tratado) == length(testigo))
  resultado <- rep(NA_real_, length(tratado))
  valido <- is.finite(tratado) & is.finite(testigo) & tratado >= 0 & tratado <= 100 &
    testigo >= 0 & testigo < 100
  resultado[valido] <- 100 * (tratado[valido] - testigo[valido]) / (100 - testigo[valido])
  resultado
}

calendario_espomero <- function() {
  horario <- list(VE = c(seq(2, 24, 2), seq(28, 48, 4), seq(72, 168, 24)),
                  V1 = c(seq(4, 24, 4), seq(48, 168, 24)),
                  V2 = seq(24, 168, 24), V3 = seq(24, 168, 24))
  do.call(rbind, lapply(names(horario), function(s) {
    h <- horario[[s]]
    data.frame(Estadio = s, Horas = h, Dia = ceiling(h / 24))
  }))
}

demo_espomero <- function() {
  p <- subset(calendario_espomero(), (Estadio == "VE" & Horas %in% c(2,4,24,28,48,168)) |
                                    (Estadio == "V1" & Horas %in% c(4,24,168)))
  d <- merge(p, expand.grid(Tratamiento = c("Testigo","Dosis baja","Dosis alta"),
                            Maceta = 1:15, stringsAsFactors = FALSE))
  d <- subset(d, !(Estadio == "VE" & Horas == 4 & Tratamiento == "Testigo" & Maceta == 15))
  limite <- c(Testigo=175, "Dosis baja"=75, "Dosis alta"=38)
  tiempo <- as.numeric(limite[d$Tratamiento]) * (0.3 + d$Maceta / 10)
  data.frame("Principio activo" = "Curasemillas SIMULADO", "Estado fenológico" = d$Estadio,
             "Día" = d$Dia, "Horas desde inicio" = d$Horas, Tratamiento = d$Tratamiento,
             Maceta = d$Maceta, "Estado del insecto" = ifelse(d$Horas >= tiempo, "Muerta", ifelse(d$Horas >= .8*tiempo, "Débil", ifelse(d$Maceta %% 2, "Viva en planta", "Viva fuera de planta"))),
             check.names = FALSE)
}

leer_espomero <- function(ruta) {
  lineas <- readLines(ruta, encoding="UTF-8", warn=FALSE)
  if (!length(lineas)) stop("El archivo está vacío.")
  lineas[1] <- sub("^\ufeff", "", lineas[1], perl=TRUE)
  sep <- if (grepl(";", lineas[1], fixed=TRUE)) ";" else ","
  con <- textConnection(lineas, encoding="UTF-8")
  on.exit(close(con))
  read.table(con, header=TRUE, sep=sep, quote='"', colClasses="character",
             comment.char="", check.names=FALSE,
             na.strings=c(""), stringsAsFactors=FALSE)
}

# Grafico vectorial generado en R, sin paquetes ni dispositivo grafico extra.
ticks_abbott_espomero <- function(horas, n=5L) {
  h <- sort(unique(horas[is.finite(horas)]))
  if(length(h)<=1L)return(h)
  ancho <- diff(range(h))
  objetivo <- seq(h[1],tail(h,1),length.out=min(n,length(h)))
  candidatos <- sort(unique(vapply(objetivo,function(t)h[which.min(abs(h-t))],numeric(1))))
  salida <- h[1]
  for(t in candidatos[candidatos>h[1] & candidatos<tail(h,1)]) {
    if(t-tail(salida,1)>=ancho/8 && tail(h,1)-t>=ancho/8)salida<-c(salida,t)
  }
  c(salida,tail(h,1))
}

paleta_app_seed <- function(tema=c("oscuro","claro","cientifico")) {
 tema<-match.arg(tema)
 if(tema=="oscuro")list(bg="#251832",ink="#f4e6fa",grid="#715779",axis="#c4a8ce",series=c("Dosis alta"="#e5b5ff","Dosis baja"="#ff7eac","Testigo"="#ffd2b1"))
 else if(tema=="claro")list(bg="#faf5ff",ink="#382443",grid="#ded1e9",axis="#887099",series=c("Dosis alta"="#75449f","Dosis baja"="#b63570","Testigo"="#ab571d"))
 else list(bg="#fff",ink="#272131",grid="#e1d9e6",axis="#7b7087",series=c("Dosis alta"="#af285d","Dosis baja"="#7040a8","Testigo"="#52525b"))
}
grafico_abbott_espomero <- function(a,ruta,tema="cientifico") {
  colores_vista<-paleta_app_seed(tema)
  esc <- function(x) {
    x <- gsub("&","&amp;",x,fixed=TRUE)
    x <- gsub("<","&lt;",x,fixed=TRUE)
    gsub(">","&gt;",x,fixed=TRUE)
  }
  texto <- function(x,y,contenido,atributos="")
    paste0('<text x="',x,'" y="',y,'" ',atributos,'>',esc(contenido),'</text>')
  linea <- function(x1,y1,x2,y2,color)
    sprintf('<line x1="%.2f" y1="%.2f" x2="%.2f" y2="%.2f" stroke="%s"/>',x1,y1,x2,y2,color)
  paneles <- unique(a[c("Producto","Estadio")])
  altura <- 300L*max(1L,nrow(paneles))
  f <- c(sprintf('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 620 %d" role="img">',altura),
    '<title>Mortalidad corregida por Abbott</title>',
    sprintf('<rect width="620" height="%d" fill="%s"/>',altura,colores_vista$bg),
    sprintf('<g fill="%s" font-family="system-ui, sans-serif" font-size="15">',colores_vista$ink))
  if (!nrow(paneles)) f <- c(f,texto(35,130,"Todavia no hay datos para graficar."))
  colores <- colores_vista$series
  for (i in seq_len(nrow(paneles))) {
    off <- (i-1)*300
    z <- a[a$Producto==paneles$Producto[i] & a$Estadio==paneles$Estadio[i],]
    valor <- z$Mortalidad_corregida_Abbott_pct
    horas <- sort(unique(z$Horas))
    xr <- range(horas)
    if (diff(xr)==0) xr <- xr+c(-1,1)
    yr <- range(c(0,100,valor),na.rm=TRUE)
    yt <- pretty(yr,n=5)
    yt <- sort(unique(c(0,100,yt[yt>=yr[1] & yt<=yr[2]])))
    x <- function(h) 82+507*(h-xr[1])/diff(xr)
    y <- function(v) off+207-153*(v-yr[1])/diff(yr)
    f <- c(f,texto(26,off+25,paste(paneles$Producto[i],paneles$Estadio[i],sep=" | "),
                  'font-size="20" font-weight="700"'),
        texto(82,off+47,"Mortalidad corregida (%)"),
        unlist(lapply(yt,function(k) c(linea(82,y(k),589,y(k),if(k==0)colores_vista$axis else colores_vista$grid),
          texto(70,y(k)+4,format(k,trim=TRUE),'text-anchor="end"')))))
    ticks <- ticks_abbott_espomero(horas)
    f <- c(f,unlist(lapply(ticks,function(h) texto(x(h),off+227,paste0(h," h"),'text-anchor="middle" font-size="15"'))),
           texto(334,off+247,"Horas desde inicio",'text-anchor="middle"'),
           texto(82,off+273,"Dosis baja",sprintf('fill="%s" font-weight="700"',colores['Dosis baja'])),
           texto(203,off+273,"Dosis alta",sprintf('fill="%s" font-weight="700"',colores['Dosis alta'])),
           texto(335,off+273,"Sin punto: no calculable."))
    if (!any(is.finite(valor))) f <- c(f,texto(335,off+130,"Ninguna ronda calculable.",'text-anchor="middle"'))
    for (j in which(is.finite(valor))) {
      xj <- x(z$Horas[j])+if(z$Tratamiento[j]=="Dosis baja")-4 else 4
      f <- c(f,sprintf('<circle cx="%.2f" cy="%.2f" r="5.5" fill="%s"/>',
                       xj,y(valor[j]),colores[z$Tratamiento[j]]))
    }
  }
  writeLines(enc2utf8(c(f,"</g></svg>")),ruta,useBytes=TRUE)
}

# Una fila es una lectura, no una réplica nueva. La maceta se sigue en el tiempo.
analizar_espomero <- function(archivo="espomero-lecturas.csv", salida="resultados-espomero",
                              usar_calendario=TRUE, demo=FALSE, supervivencia=TRUE,vistas_app=FALSE) {
  entrada <- if (demo) demo_espomero() else leer_espomero(archivo)
  cols <- c("Principio activo","Estado fenológico","Día","Horas desde inicio",
            "Tratamiento","Maceta","Estado del insecto")
  if (anyDuplicated(names(entrada))) stop("El CSV tiene encabezados duplicados.")
  falta <- setdiff(cols, names(entrada))
  if (length(falta)) stop("Faltan columnas del CSV de Espomero: ", paste(falta, collapse=", "))
  historico <- "Tipo de registro" %in% names(entrada) && nrow(entrada)>0 && all(!is.na(entrada[["Tipo de registro"]]) & entrada[["Tipo de registro"]]=="historico")
  if(historico) usar_calendario <- FALSE
  d <- entrada[cols]
  names(d) <- c("Producto","Estadio","Dia","Horas","Tratamiento","Maceta","Estado")
  if (!nrow(d)) stop("No hay lecturas para analizar.")
  d[] <- lapply(d, function(x) trimws(as.character(x)))
  if (anyNA(d) || any(vapply(d, function(x) any(!nzchar(x)), logical(1))))
    stop("Hay celdas obligatorias vacías. Revisá el CSV; no se interpretan como muertes.")
  for (n in c("Dia","Horas","Maceta")) {
    literal <- d[[n]]
    if(historico && n=="Horas") literal <- sub(",",".",literal,fixed=TRUE)
    v <- suppressWarnings(as.numeric(literal))
    if (any(!is.finite(v) | (if(historico && n=="Horas") v*2 != floor(v*2) else v != floor(v)))) stop("Valores fuera de precisión válida en ", n, ".")
    d[[n]] <- v
  }
  grupos <- c("Testigo","Dosis baja","Dosis alta")
  estados <- c("Viva en planta","Viva fuera de planta","Muerta","Débil","Viva","Muerta en la planta","Viva en planta · débil","Viva fuera de planta · débil")
  if (any(!d$Estadio %in% c("VE","V1","V2","V3") | !d$Tratamiento %in% grupos |
          !d$Maceta %in% 1:15 | d$Horas < 0 | d$Horas > 720 | !d$Dia %in% 1:30 |
          !d$Estado %in% estados)) stop("Hay categorías o valores fuera del rango de Espomero.")
  clave <- c("Producto","Estadio","Horas","Tratamiento","Maceta")
  if (anyDuplicated(d[clave])) stop("Hay dos lecturas para la misma maceta y ronda. Analizá cada ensayo por separado y revisá duplicados.")
  if (anyDuplicated(unique(d[c("Producto","Estadio","Horas","Dia")])[c("Producto","Estadio","Horas")]))
    stop("Una misma ronda tiene dos números de día para un mismo producto y estadio.")
  observadas <- unique(d[c("Producto","Estadio","Horas","Dia")])
  if (usar_calendario) {
    plan <- merge(unique(d[c("Producto","Estadio")]), calendario_espomero(), by="Estadio")
    k <- function(z) paste(z$Producto,z$Estadio,z$Horas,sep="\r")
    # El día anotado prevalece; se incluyen horas personalizadas del archivo.
    plan <- rbind(observadas[,names(plan)],plan[!k(plan) %in% k(observadas),])
  } else plan <- observadas
  plan <- merge(plan, data.frame(Tratamiento=grupos))
  d$Debiles_en_planta <- as.integer(d$Estado=="Viva en planta · débil")
  d$Debiles_fuera_de_planta <- as.integer(d$Estado=="Viva fuera de planta · débil")
  d$Vivas_en_planta <- as.integer(d$Estado=="Viva en planta") + d$Debiles_en_planta
  d$Vivas_fuera_de_planta <- as.integer(d$Estado=="Viva fuera de planta") + d$Debiles_fuera_de_planta
  d$Vivas_sin_ubicacion <- as.integer(d$Estado %in% c("Viva","Débil"))
  d$Debiles <- as.integer(d$Estado=="Débil") + d$Debiles_en_planta + d$Debiles_fuera_de_planta
  d$Muertas <- as.integer(d$Estado %in% c("Muerta","Muerta en la planta"))
  estados_conteo <- c("Vivas_en_planta","Vivas_fuera_de_planta","Vivas_sin_ubicacion","Debiles","Debiles_en_planta","Debiles_fuera_de_planta","Muertas")
  llaves <- c("Producto","Estadio","Horas","Dia","Tratamiento")
  cohort <- c("Producto","Estadio","Tratamiento")
  cohort_pot <- c(cohort,"Maceta")
  first <- d[d$Muertas==1L,c(cohort_pot,"Horas")]
  if (nrow(first)) first <- aggregate(Horas ~ Producto + Estadio + Tratamiento + Maceta, first, min)
  names(first)[names(first)=="Horas"] <- "Primera_muerte"
  d <- merge(d,first,by=cohort_pot,all.x=TRUE,sort=FALSE)
  posterior <- !is.na(d$Primera_muerte) & d$Horas>d$Primera_muerte
  revisar <- d[if(historico) posterior & d$Muertas==0L else posterior,c(clave,"Dia","Estado","Primera_muerte")]
  registro <- if(historico) d else d[!posterior,]
  t <- aggregate(registro[estados_conteo], registro[llaves], sum)
  t <- merge(plan,t,by=llaves,all.x=TRUE)
  for (n in estados_conteo) t[[n]][is.na(t[[n]])] <- 0L
  t$Observadas <- rowSums(t[c("Vivas_en_planta","Vivas_fuera_de_planta","Vivas_sin_ubicacion","Muertas")])
  t$Previstas <- 15L
  t$Retiradas <- if(historico) rep(0L,nrow(t)) else vapply(seq_len(nrow(t)),function(i) {
    as.integer(sum(first$Producto==t$Producto[i] & first$Estadio==t$Estadio[i] &
      first$Tratamiento==t$Tratamiento[i] & first$Primera_muerte<t$Horas[i]))
  },integer(1))
  t$En_seguimiento <- t$Previstas-t$Retiradas
  t$Sin_registro <- t$En_seguimiento-t$Observadas
  t$Cobertura_pct <- ifelse(t$En_seguimiento>0,round(100*t$Observadas/t$En_seguimiento,2),NA)
  t$Mortalidad_observada_pct <- ifelse(t$Observadas>0,round(100*t$Muertas/t$Observadas,2),NA)
  t <- t[order(t$Producto,match(t$Estadio,c("VE","V1","V2","V3")),t$Horas,match(t$Tratamiento,grupos)),]
  # Una muerte previa sigue formando parte de la cohorte. No se vuelve a
  # registrar una segunda vez. Las macetas pendientes no se imputan.
  comparacion <- c("Producto","Estadio","Horas","Dia")
  rondas_registradas <- merge(t,observadas,by=comparacion)
  a <- rondas_registradas[rondas_registradas$Tratamiento!="Testigo",]
  a$Muertas_acumuladas <- a$Retiradas + a$Muertas
  testigo <- rondas_registradas[rondas_registradas$Tratamiento=="Testigo",]
  testigo$Testigo_muertas_acumuladas <- testigo$Retiradas + testigo$Muertas
  names(testigo)[names(testigo)=="Sin_registro"] <- "Testigo_sin_registro"
  a <- merge(a,testigo[c(comparacion,"Testigo_muertas_acumuladas","Testigo_sin_registro")],
             by=comparacion,all.x=TRUE)
  acumulada <- ifelse(a$Sin_registro==0,100*a$Muertas_acumuladas/a$Previstas,NA_real_)
  control <- ifelse(!is.na(a$Testigo_sin_registro) & a$Testigo_sin_registro==0,
                    100*a$Testigo_muertas_acumuladas/a$Previstas,NA_real_)
  a$Mortalidad_acumulada_tratamiento_pct <- round(acumulada,2)
  a$Mortalidad_acumulada_testigo_pct <- round(control,2)
  a$Mortalidad_corregida_Abbott_pct <- round(abbott_pct(acumulada,control),2)
  a$Estado_Abbott <- ifelse(is.na(control),"No calculable: testigo sin lecturas completas",
    ifelse(control==100,"No calculable: testigo con mortalidad del 100 %",
      ifelse(is.na(acumulada),"No calculable: tratamiento sin lecturas completas","Calculada")))
  a <- a[order(a$Producto,match(a$Estadio,c("VE","V1","V2","V3")),a$Horas,match(a$Tratamiento,grupos)),
    c(comparacion,"Tratamiento","Mortalidad_observada_pct","Muertas_acumuladas","Sin_registro",
      "Testigo_muertas_acumuladas","Testigo_sin_registro","Mortalidad_acumulada_tratamiento_pct",
      "Mortalidad_acumulada_testigo_pct","Mortalidad_corregida_Abbott_pct","Estado_Abbott")]
  if(historico) {
    names(a)[names(a)=="Muertas_acumuladas"] <- "Muertas_observadas"
    names(a)[names(a)=="Testigo_muertas_acumuladas"] <- "Testigo_muertas_observadas"
    names(a)[names(a)=="Mortalidad_acumulada_tratamiento_pct"] <- "Mortalidad_observada_tratamiento_pct"
    names(a)[names(a)=="Mortalidad_acumulada_testigo_pct"] <- "Mortalidad_observada_testigo_pct"
  }
  dir.create(salida,recursive=TRUE,showWarnings=FALSE)
  guardar <- function(x,n) write.csv2(x,file.path(salida,n),row.names=FALSE,na="",fileEncoding="UTF-8")
  guardar(t,"resumen_por_ronda.csv")
  guardar(a,"mortalidad_corregida_abbott.csv")
  grafico_abbott_espomero(a,file.path(salida,"mortalidad_corregida_abbott.svg"))
  if(vistas_app)for(tema in c("oscuro","claro"))grafico_abbott_espomero(a,file.path(salida,paste0("mortalidad_corregida_abbott_vista_",tema,".svg")),tema)
  guardar(revisar,"revisar_macetas.csv")
  if (demo) guardar(entrada,"lecturas_demo.csv")
  reporte <- c(if (demo) "DATOS SIMULADOS. No representan eficacia de ningún producto.",
    "Espomero | Análisis descriptivo",
    if(historico) sprintf("%d lecturas originales; %d registros vivos posteriores a muerte señalados y conservados. Ninguna observación se retira del resumen.",nrow(d),nrow(revisar)) else sprintf("%d lecturas. %d lecturas posteriores a una muerte excluidas del resumen y listadas para revisar.", nrow(d),nrow(revisar)),
    "Mortalidad observada = muertas / lecturas con estado registrado. Débil cuenta como observada, no como muerta.",
    "Las lecturas antiguas «Viva» se cuentan como vivas sin ubicación; «Muerta en la planta» cuenta como muerta.",
    if(historico) "Sin registro no significa muerto. Todas las macetas registradas por ronda se conservan; las muertes repetidas no son muertes nuevas, y las reversiones no se recodifican." else "Sin registro no significa muerto. Con 0 lecturas el porcentaje no se calcula. Una muerte retira la maceta desde la siguiente ronda, sin volver a contarla.",
    "Se usan 15 macetas previstas por producto, estadio y grupo. No se combinan productos, estadios ni testigos.",
    if (usar_calendario) "Rondas estándar más rondas registradas. Para un cronograma editado, usá --solo-rondas-registradas." else "Se muestran las rondas presentes en el CSV, sin agregar el calendario estándar.",
    if(historico) "Abbott compara mortalidad observada por ronda (estado literal de las 15 macetas) con testigo del mismo estadio y tiempo relativo. No fuerza acumulación ni modifica reversiones." else "Abbott usa mortalidad acumulada por ronda, con el testigo del mismo producto, estadio y hora. Las muertes previas confirmadas se incluyen una sola vez.",
    "Abbott no se calcula si faltan registros en el tratamiento o testigo, o si la mortalidad del testigo es 100 %. No se imputa ninguna muerte.",
    if(historico) "Un resultado negativo indica menor mortalidad observada en el tratamiento que en el testigo; no se fuerza a cero." else "Un resultado negativo indica menor mortalidad acumulada en el tratamiento que en el testigo; no se fuerza a cero.",
    "El grafico de Abbott muestra puntos sin unir; las rondas no calculables no se dibujan.",
    "Referencia: Abbott (1925), doi:10.1093/jee/18.2.265a.",
    "Las rondas repiten macetas: no son réplicas independientes. La corrección es descriptiva."
  )
  writeLines(enc2utf8(reporte),file.path(salida,"LEEME_resultados.txt"),useBytes=TRUE)
  dibujar <- function() {
    pdf(file.path(salida,"mortalidad_por_producto_y_estadio.pdf"),width=8,height=5)
    on.exit(dev.off())
    par(mar=c(4.5,4.8,3.7,1.4))
    col <- c("#52525b","#9856a5","#ad284f")
    for (s in unique(t$Estadio)) for (p in unique(t$Producto[t$Estadio==s])) {
      z <- t[t$Estadio==s & t$Producto==p,]
      xr <- range(z$Horas); if (diff(xr)==0) xr <- xr+c(-1,1)
      plot(NA,xlim=xr,ylim=c(0,100),xlab="Horas desde inicio",ylab="Mortalidad observada (%)",
           main=paste0(if(demo) "DEMO | " else "",p," | ",s))
      abline(h=seq(0,100,20),col="#e5e5e5",lty=3)
      for (j in seq_along(grupos)) {
        g <- z[z$Tratamiento==grupos[j],]
        with(g,lines(Horas,Mortalidad_observada_pct,col=col[j],lwd=2))
        with(g,points(Horas,Mortalidad_observada_pct,col=col[j],pch=ifelse(Observadas==En_seguimiento,16,1)))
      }
      legend("topleft",grupos,col=col,lty=1,pch=16,bty="n",cex=.84,bg="white")
      mtext("Punto hueco: ronda incompleta. Sin dato: no se dibuja.",side=3,line=.32,cex=.8)
    }
  }
  dibujar()
  if(supervivencia) {
    seed_supervivencia(d,salida,vistas_app)
    if(historico) seed_historico_sensibilidad(d,salida,vistas_app)
    gg <- merge(t,a[c("Producto","Estadio","Horas","Dia","Tratamiento","Mortalidad_corregida_Abbott_pct")],
       by=c("Producto","Estadio","Horas","Dia","Tratamiento"),all.x=TRUE)
    try(dalbu_graficas_ggplot(data.frame(Grupo=paste(gg$Producto,gg$Estadio,gg$Tratamiento,sep=" / "),
      Hora=gg$Horas,Observada=gg$Mortalidad_observada_pct,Abbott=gg$Mortalidad_corregida_Abbott_pct),salida,vistas_app),silent=TRUE)
  }
  message("Espomero: resultados guardados en ", salida)
  invisible(list(resumen=t,abbott=a,revisar=revisar))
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
dalbu_supervivencia <- function(preparado,salida,metodo,vistas_app=FALSE) {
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
    if(vistas_app)dalbu_vistas_seed(p,file.path(salida,"supervivencia.svg"),levels(s$strata))
    writeLines(enc2utf8(c(nota,"Motor: survival::survfit (Turnbull) + ggplot2 con tema de survminer. No se agrega supervivencia de 100 % al origen.",
      paste("Versiones:",as.character(packageVersion("survival")),as.character(packageVersion("survminer"))))),info,useBytes=TRUE)
    invisible(s)
  },error=function(e){writeLines(enc2utf8(c(nota,paste("No se pudo ajustar o graficar (",etapa,"):",conditionMessage(e)))),info,useBytes=TRUE);invisible(NULL)})
}
# END DALBU_SUPERVIVENCIA

# Cada maceta identifica un insecto; no se completa ninguna observación ausente.
seed_supervivencia <- function(d,salida,vistas_app=FALSE) {
  intervalos <- dalbu_intervalos_vacios()
  audit <- dalbu_auditoria(character(),character(),character(),integer(),integer())
  for(ix in split(seq_len(nrow(d)),interaction(d$Producto,d$Estadio,d$Tratamiento,d$Maceta,drop=TRUE))) {
    z<-d[ix,,drop=FALSE];z<-z[order(z$Horas),]
    g <- paste(z$Producto[1],z$Estadio[1],z$Tratamiento[1],sep=" / ");u<-as.character(z$Maceta[1])
    dead<-which(z$Muertas==1L); primero<-if(length(dead)) dead[1] else NA_integer_
    inconsistente<-!is.na(primero)&&any(z$Muertas[seq_len(nrow(z))>primero]==0L)
    audit<-rbind(audit,dalbu_auditoria(g,u,if(inconsistente)"Vivo después de muerte" else "Incluida",nrow(z),1L))
    if(inconsistente)next
    if(length(dead)){
      vivos<-z$Horas[seq_len(nrow(z))<primero & z$Muertas==0L]
      inferior<-if(length(vivos))max(vivos) else NA_real_
      intervalos<-rbind(intervalos,dalbu_intervalo(g,u,inferior,z$Horas[primero],1L))
    }else intervalos<-rbind(intervalos,dalbu_intervalo(g,u,max(z$Horas),NA_real_,1L))
  }
  dalbu_supervivencia(list(intervalos=intervalos,auditoria=audit),salida,
    "DalbuSeed: un insecto por maceta, por producto, estadio y tratamiento. Débil se considera vivo. Las macetas nunca leídas no ingresan; no son muertes. Si la primera lectura es muerte, queda censurada a la izquierda.",vistas_app)
}



# Sensibilidad prevista para registros históricos completos. La primera
# detección es un límite de observación, no el momento exacto de muerte.
seed_historico_sensibilidad <- function(d,salida,vistas_app=FALSE) {
 info <- file.path(salida,"historico_metodo.txt")
 nota <- c("Registro histórico: comparación R base y Turnbull en la misma cohorte elegible.",
   "Kaplan–Meier y log-rank como sensibilidad al tiempo nominal de detección; no se interpreta como tiempo exacto de muerte.",
   "Se excluyen de supervivencia las trayectorias con viva después de muerte; se mantienen en mortalidad observada.",
   "Holm se aplica a pares únicamente cuando el contraste global es significativo (p < 0,05). Comparaciones descriptivas/exploratorias de una repetición.")
 writeLines(enc2utf8(nota),info,useBytes=TRUE)
 if(!requireNamespace("survival",quietly=TRUE))return(invisible(NULL))
 tryCatch({
  ids <- interaction(d$Producto,d$Estadio,d$Tratamiento,d$Maceta,drop=TRUE)
  rr <- list(); eligible <- rep(FALSE,nrow(d))
  for(ix in split(seq_len(nrow(d)),ids)){
   ix <- ix[order(d$Horas[ix])]; z <- d[ix,,drop=FALSE]
   if(any(diff(z$Muertas)<0))next
   eligible[ix] <- TRUE; dead <- which(z$Muertas==1L); event <- length(dead)>0
   j <- if(event) dead[1] else nrow(z)
   rr[[length(rr)+1L]] <- data.frame(Producto=z$Producto[1],Estadio=z$Estadio[1],Tratamiento=z$Tratamiento[1],Maceta=z$Maceta[1],
    Desde=if(event) if(j>1) z$Horas[j-1] else NA_real_ else z$Horas[j],
    Hasta=if(event) z$Horas[j] else NA_real_,Evento=event,Deteccion=z$Horas[j])
  }
  if(!length(rr))stop("Sin trayectorias elegibles.")
  rr <- do.call(rbind,rr); base <- d[eligible,,drop=FALSE]
  out <- list()
  for(ix in split(seq_len(nrow(rr)),interaction(rr$Producto,rr$Estadio,rr$Tratamiento,drop=TRUE))){
   z <- rr[ix,,drop=FALSE]; b <- base[base$Producto==z$Producto[1]&base$Estadio==z$Estadio[1]&base$Tratamiento==z$Tratamiento[1],]
   tt <- sort(unique(b$Horas))
   tb <- survival::survfit(survival::Surv(Desde,Hasta,type="interval2")~1,data=z,conf.int=FALSE)
   km <- survival::survfit(survival::Surv(Deteccion,Evento)~1,data=z)
   a <- summary(tb,times=tt,extend=TRUE)$surv; k <- summary(km,times=tt,extend=TRUE)$surv
   ob <- vapply(tt,function(h)100*mean(b$Muertas[b$Horas==h]==0),numeric(1))
   stopifnot(length(a)==length(tt),length(k)==length(tt))
   out[[length(out)+1L]] <- data.frame(Producto=z$Producto[1],Estadio=z$Estadio[1],Tratamiento=z$Tratamiento[1],Hora=tt,N=nrow(z),R_base=ob,Turnbull=100*a,KM_deteccion=100*k,Diferencia_pp=100*a-ob)
  }
  cmp <- do.call(rbind,out)
  lr <- function(z,v){
   z$Grupo <- factor(z[[v]])
   if(!sum(z$Evento)||nlevels(z$Grupo)<2)return(c(Chi2=NA_real_,gl=NA_real_,p=NA_real_))
   tryCatch({f<-survival::survdiff(survival::Surv(Deteccion,Evento)~Grupo,data=z);gl<-length(f$n)-1;c(Chi2=f$chisq,gl=gl,p=pchisq(f$chisq,gl,lower.tail=FALSE))},error=function(e)c(Chi2=NA_real_,gl=NA_real_,p=NA_real_))
  }
  tests<-list();pairs<-list()
  for(prod in unique(rr$Producto))for(v in c("Tratamiento","Estadio")){
   by<-if(v=="Tratamiento")"Estadio" else "Tratamiento";z0<-rr[rr$Producto==prod,]
   for(level in unique(z0[[by]])){
    z<-z0[z0[[by]]==level,]; if(length(unique(z[[v]]))<2)next
    x<-lr(z,v);tests[[length(tests)+1L]]<-data.frame(Producto=prod,Comparacion=v,Nivel=level,Chi2=x["Chi2"],gl=x["gl"],p=x["p"],N=nrow(z))
    if(is.finite(x["p"])&&x["p"]<.05){
     cc<-combn(unique(z[[v]]),2,simplify=FALSE);pp<-vapply(cc,function(g)unname(lr(z[z[[v]]%in%g,],v)["p"]),numeric(1))
     pairs[[length(pairs)+1L]]<-data.frame(Producto=prod,Comparacion=v,Nivel=level,Grupo1=vapply(cc,`[`,character(1),1),Grupo2=vapply(cc,`[`,character(1),2),p=pp,p_Holm=p.adjust(pp,method="holm"))
    }
   }
  }
  guardar<-function(x,n)write.csv(x,file.path(salida,n),row.names=FALSE,na="",fileEncoding="UTF-8")
  guardar(cmp,"historico_comparacion_R.csv");guardar(if(length(tests))do.call(rbind,tests)else data.frame(Producto=character(),Comparacion=character(),Nivel=character(),Chi2=numeric(),gl=numeric(),p=numeric(),N=integer()),"historico_logrank.csv")
  guardar(if(length(pairs))do.call(rbind,pairs)else data.frame(Producto=character(),Comparacion=character(),Nivel=character(),Grupo1=character(),Grupo2=character(),p=numeric(),p_Holm=numeric()),"historico_logrank_holm.csv")
  guardar(rr,"historico_eventos.csv")
  if(requireNamespace("ggplot2",quietly=TRUE)&&requireNamespace("survminer",quietly=TRUE)){
   q<-ggplot2::ggplot(cmp,ggplot2::aes(x=Hora,y=KM_deteccion,colour=Tratamiento,group=Tratamiento))+ggplot2::geom_step()+ggplot2::geom_point()+ggplot2::facet_grid(Producto~Estadio)+ggplot2::scale_y_continuous(limits=c(0,100))+ggplot2::labs(title="Kaplan–Meier (sensibilidad)",subtitle="Tiempo nominal de detección; no es el instante exacto de muerte",x="Horas relativas",y="Supervivencia (%)")+survminer::theme_survminer()
   dalbu_svg_ggplot(q,file.path(salida,"historico_km.svg"),10,6)
   ggplot2::ggsave(file.path(salida,"historico_km.pdf"),plot=q,width=10,height=6,device="pdf")
   if(vistas_app)dalbu_vistas_seed(q,file.path(salida,"historico_km.svg"),unique(cmp$Tratamiento))
  }
  writeLines(enc2utf8(c(nota,paste("Unidades elegibles:",nrow(rr),"de",length(unique(ids))))),info,useBytes=TRUE)
 }, error=function(e)writeLines(enc2utf8(c(nota,paste("Análisis de sensibilidad no completado:",conditionMessage(e)))),info,useBytes=TRUE))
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
# Vistas temáticas: los mismos datos, escalas, capas y geometrías de la
# figura científica, con un tema de impresión distinto. Los originales
# SVG/PDF permanecen separados para su descarga.
dalbu_vistas_seed <- function(p,ruta,grupos) {
 for(tema in c("oscuro","claro")){
  c<-paleta_app_seed(tema);g<-unique(as.character(grupos))
  claves<-sub("^.* / ","",g)
  colores<-if(length(g)<=3 && all(claves%in%names(c$series)))unname(c$series[claves]) else grDevices::hcl(seq(15,375,length.out=length(g)+1)[seq_along(g)],c=80,l=if(tema=="oscuro")77 else 46)
  names(colores)<-g
  q<-p+ggplot2::scale_colour_manual(values=colores)+ggplot2::theme(
    text=ggplot2::element_text(colour=c$ink,family="sans",size=14),
    plot.background=ggplot2::element_rect(fill=c$bg,colour=NA),
    panel.background=ggplot2::element_rect(fill=c$bg,colour=NA),
    panel.border=ggplot2::element_rect(fill=NA,colour=c$axis),
    panel.grid.major=ggplot2::element_line(colour=c$grid,linewidth=.35),
    panel.grid.minor=ggplot2::element_blank(),
    axis.line=ggplot2::element_line(colour=c$axis),axis.ticks=ggplot2::element_line(colour=c$axis),
    axis.text=ggplot2::element_text(colour=c$ink,size=12),
    axis.title=ggplot2::element_text(colour=c$ink,size=13),
    legend.background=ggplot2::element_rect(fill=c$bg,colour=NA),
    legend.key=ggplot2::element_rect(fill=c$bg,colour=NA),legend.text=ggplot2::element_text(colour=c$ink,size=11),
    legend.title=ggplot2::element_text(colour=c$ink,size=12),
    strip.background=ggplot2::element_rect(fill=c$grid,colour=NA),strip.text=ggplot2::element_text(colour=c$ink),
    plot.title=ggplot2::element_text(colour=c$ink,face="bold",size=17),
    plot.subtitle=ggplot2::element_text(colour=c$ink,size=12))
  dalbu_svg_ggplot(q,sub("\\.svg$",paste0("_vista_",tema,".svg"),ruta),10,6)
 }
}
dalbu_graficas_ggplot <- function(x,salida,vistas_app=FALSE) {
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
    ruta<-file.path(salida,paste0("ggplot_",tolower(k),".svg"))
    dalbu_svg_ggplot(p,ruta,10,6)
    if(vistas_app)dalbu_vistas_seed(p,ruta,unique(z$Grupo))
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

if (sys.nframe()==0L) {
  a <- commandArgs(trailingOnly=TRUE)
  if (!length(a) && interactive()) {
    analizar_espomero(file.choose())
  } else {
    if (!length(a) || a[1] %in% c("-h","--help"))
      cat("Rscript Espomero.R CSV_o_--demo [salida] [--solo-rondas-registradas]\n")
    else {
      pos <- a[a!="--solo-rondas-registradas"]
      analizar_espomero(pos[1],if(length(pos)>1) pos[2] else if(pos[1]=="--demo") "demo-espomero" else "resultados-espomero",
                        usar_calendario=!"--solo-rondas-registradas" %in% a,demo=pos[1]=="--demo")
    }
  }
}
