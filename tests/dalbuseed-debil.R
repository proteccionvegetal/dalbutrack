Sys.setlocale("LC_CTYPE","English_United States.utf8")
source("dalbuseed/Espomero.R",encoding="UTF-8")
out <- tempfile("dalbuseed-")
dir.create(out)
input <- file.path(out,"prueba.csv")
valores <- c("Viva en planta · débil","Viva fuera de planta · débil","Débil","Viva en planta","Muerta")
d <- data.frame("Principio activo"="Ejemplo","Estado fenológico"="VE","Día"=1,"Horas desde inicio"=2,
                "Tratamiento"="Testigo","Maceta"=seq_along(valores),"Estado del insecto"=valores,check.names=FALSE)
write.csv2(d,input,row.names=FALSE,fileEncoding="UTF-8")
a <- analizar_espomero(input,out,usar_calendario=FALSE)$resumen
a <- a[a$Tratamiento=="Testigo",]
stopifnot(a$Observadas==5,a$Debiles==3,a$Debiles_en_planta==1,a$Debiles_fuera_de_planta==1,
          a$Vivas_en_planta==2,a$Vivas_fuera_de_planta==1,a$Vivas_sin_ubicacion==1,a$Mortalidad_observada_pct==20)
cat("OK: R conserva la ubicación y cada lectura se cuenta una sola vez.\n")
