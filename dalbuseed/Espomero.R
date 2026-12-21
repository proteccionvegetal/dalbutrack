#!/usr/bin/env Rscript
# Espomero | Resumen descriptivo de curasemillas por ronda.
# R base, sin paquetes. Exportá la Planilla de Espomero como CSV.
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
grafico_abbott_espomero <- function(a,ruta) {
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
    sprintf('<rect width="620" height="%d" fill="#fff"/>',altura),
    '<g fill="#272131" font-family="system-ui, sans-serif" font-size="13">')
  if (!nrow(paneles)) f <- c(f,texto(35,130,"Todavia no hay datos para graficar."))
  colores <- c("Dosis baja"="#7040a8","Dosis alta"="#af285d")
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
                  'font-size="18" font-weight="700"'),
        texto(82,off+47,"Mortalidad corregida (%)"),
        unlist(lapply(yt,function(k) c(linea(82,y(k),589,y(k),if(k==0)"#7b7087" else "#e1d9e6"),
          texto(70,y(k)+4,format(k,trim=TRUE),'text-anchor="end"')))))
    ticks <- if(length(horas)>8) horas[unique(round(seq(1,length(horas),length.out=7)))] else horas
    f <- c(f,unlist(lapply(ticks,function(h) texto(x(h),off+227,paste0(h," h"),'text-anchor="middle"'))),
           texto(334,off+247,"Horas desde inicio",'text-anchor="middle"'),
           texto(82,off+273,"Dosis baja",'fill="#7040a8" font-weight="700"'),
           texto(170,off+273,"Dosis alta",'fill="#af285d" font-weight="700"'),
           texto(286,off+273,"Sin punto: no calculable."))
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
                              usar_calendario=TRUE, demo=FALSE) {
  entrada <- if (demo) demo_espomero() else leer_espomero(archivo)
  cols <- c("Principio activo","Estado fenológico","Día","Horas desde inicio",
            "Tratamiento","Maceta","Estado del insecto")
  if (anyDuplicated(names(entrada))) stop("El CSV tiene encabezados duplicados.")
  falta <- setdiff(cols, names(entrada))
  if (length(falta)) stop("Faltan columnas del CSV de Espomero: ", paste(falta, collapse=", "))
  d <- entrada[cols]
  names(d) <- c("Producto","Estadio","Dia","Horas","Tratamiento","Maceta","Estado")
  if (!nrow(d)) stop("No hay lecturas para analizar.")
  d[] <- lapply(d, function(x) trimws(as.character(x)))
  if (anyNA(d) || any(vapply(d, function(x) any(!nzchar(x)), logical(1))))
    stop("Hay celdas obligatorias vacías. Revisá el CSV; no se interpretan como muertes.")
  for (n in c("Dia","Horas","Maceta")) {
    v <- suppressWarnings(as.numeric(d[[n]]))
    if (any(!is.finite(v) | v != floor(v))) stop("Valores no enteros en ", n, ".")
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
  revisar <- d[posterior,c(clave,"Dia","Estado","Primera_muerte")]
  registro <- d[!posterior,]
  t <- aggregate(registro[estados_conteo], registro[llaves], sum)
  t <- merge(plan,t,by=llaves,all.x=TRUE)
  for (n in estados_conteo) t[[n]][is.na(t[[n]])] <- 0L
  t$Observadas <- rowSums(t[c("Vivas_en_planta","Vivas_fuera_de_planta","Vivas_sin_ubicacion","Muertas")])
  t$Previstas <- 15L
  t$Retiradas <- vapply(seq_len(nrow(t)),function(i) {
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
  dir.create(salida,recursive=TRUE,showWarnings=FALSE)
  guardar <- function(x,n) write.csv2(x,file.path(salida,n),row.names=FALSE,na="",fileEncoding="UTF-8")
  guardar(t,"resumen_por_ronda.csv")
  guardar(a,"mortalidad_corregida_abbott.csv")
  grafico_abbott_espomero(a,file.path(salida,"mortalidad_corregida_abbott.svg"))
  guardar(revisar,"revisar_macetas.csv")
  if (demo) guardar(entrada,"lecturas_demo.csv")
  reporte <- c(if (demo) "DATOS SIMULADOS. No representan eficacia de ningún producto.",
    "Espomero | Análisis descriptivo",
    sprintf("%d lecturas. %d lecturas posteriores a una muerte excluidas del resumen y listadas para revisar.", nrow(d),nrow(revisar)),
    "Mortalidad observada = muertas / lecturas con estado registrado. Débil cuenta como observada, no como muerta.",
    "Las lecturas antiguas «Viva» se cuentan como vivas sin ubicación; «Muerta en la planta» cuenta como muerta.",
    "Sin registro no significa muerto. Con 0 lecturas el porcentaje no se calcula. Una muerte retira la maceta desde la siguiente ronda, sin volver a contarla.",
    "Se usan 15 macetas previstas por producto, estadio y grupo. No se combinan productos, estadios ni testigos.",
    if (usar_calendario) "Rondas estándar más rondas registradas. Para un cronograma editado, usá --solo-rondas-registradas." else "Se muestran las rondas presentes en el CSV, sin agregar el calendario estándar.",
    "Abbott usa mortalidad acumulada por ronda, con el testigo del mismo producto, estadio y hora. Las muertes previas confirmadas se incluyen una sola vez.",
    "Abbott no se calcula si faltan registros en el tratamiento o testigo, o si la mortalidad del testigo es 100 %. No se imputa ninguna muerte.",
    "Un resultado negativo indica menor mortalidad acumulada en el tratamiento que en el testigo; no se fuerza a cero.",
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
  message("Espomero: resultados guardados en ", salida)
  invisible(list(resumen=t,abbott=a,revisar=revisar))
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
