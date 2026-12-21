# DalbuCidex: mortalidad corregida (Abbott 1925), sin paquetes.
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

