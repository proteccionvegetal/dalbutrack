Sys.setlocale("LC_CTYPE","English_United States.utf8")
source("dalbuseed/Espomero.R",encoding="UTF-8")
stopifnot(isTRUE(all.equal(abbott_pct(60,10),500/9)),
          is.na(abbott_pct(60,100)),is.na(abbott_pct(60,NA_real_)),
          isTRUE(all.equal(abbott_pct(0,10),-100/9)))
serie <- function(h,grupo,indices,muertas=0L) {
  z <- data.frame("Principio activo"="Sintetico","Estado fenológico"="VE",
    "Día"=1,"Horas desde inicio"=h,Tratamiento=grupo,Maceta=indices,
    "Estado del insecto"=ifelse(seq_along(indices)<=muertas,"Muerta","Viva"),
    check.names=FALSE)
  z
}
d <- rbind(serie(2,"Testigo",1:15,2),serie(2,"Dosis alta",1:15,9),serie(2,"Dosis baja",1:15),
           serie(4,"Testigo",3:15),serie(4,"Dosis alta",10:15),serie(4,"Dosis baja",1:15),
           serie(6,"Dosis alta",10:15),serie(8,"Testigo",3:15,13),serie(8,"Dosis alta",10:15),
           serie(10,"Dosis alta",10:14))
otro <- serie(2,"Dosis alta",1:15,4)
otro[["Principio activo"]] <- "Otro"
otro[["Estado fenológico"]] <- "V1"
d <- rbind(d,otro)
out <- tempfile("abbott-")
dir.create(out)
csv <- file.path(out,"entrada.csv")
write.csv2(d,csv,row.names=FALSE,fileEncoding="UTF-8")
a <- analizar_espomero(csv,out,usar_calendario=FALSE)$abbott
p <- function(h,grupo="Dosis alta") a[a$Horas==h & a$Tratamiento==grupo & a$Estadio=="VE",]
stopifnot(p(2)$Mortalidad_corregida_Abbott_pct==53.85,
          p(4)$Mortalidad_corregida_Abbott_pct==53.85,
          p(4)$Mortalidad_observada_pct==0,
          p(4)$Muertas_acumuladas==9,
          p(2,"Dosis baja")$Mortalidad_corregida_Abbott_pct == -15.38,
          is.na(p(6)$Mortalidad_corregida_Abbott_pct),
          is.na(p(8)$Mortalidad_corregida_Abbott_pct),
          p(8)$Mortalidad_acumulada_testigo_pct==100,
          is.na(p(10)$Mortalidad_corregida_Abbott_pct),
          is.na(a[a$Estadio=="V1",]$Mortalidad_corregida_Abbott_pct),
          !any(a$Tratamiento=="Testigo"),
          file.exists(file.path(out,"mortalidad_corregida_abbott.csv")),
          sum(grepl("<circle ",readLines(file.path(out,"mortalidad_corregida_abbott.svg"),encoding="UTF-8")))==4L)
cat("OK: Abbott, acumulacion, testigo por ronda, datos incompletos y control al 100 %.\n")
