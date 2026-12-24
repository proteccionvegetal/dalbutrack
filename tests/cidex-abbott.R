if (.Platform$OS.type == "windows") invisible(Sys.setlocale("LC_CTYPE", "English_United States.utf8"))
source("cidex/abbott.R", encoding="UTF-8")
d <- data.frame(Id=c("t","t","c","t","t","c","t","c","t","c"), Tratamiento=c("Producto","Producto","Testigo","Producto","Producto","Testigo","Producto","Testigo","Producto","Testigo"),
 Ronda=rep(c("R1","R2","R3","R4","R5"), c(3,1,2,2,2)), Minuto=rep(0:4, c(3,1,2,2,2)),
 Rol=c("tratado","tratado","testigo","tratado","tratado","testigo","tratado","testigo","tratado","testigo"),
 Maceta=c(1,2,1,1,1,1,1,1,1,1), Vivos=c(3,1,9,4,4,0,0,9,10,8),
 Muertos=c(2,4,1,6,6,10,0,1,0,2), No_encontrados=c(0,2,1,0,0,0,5,0,0,0))
target <- function(x) x[x$Tratamiento=="Producto",]
p <- target(cidex_abbott(d))
stopifnot(identical(p[["Abbott (%)"]], c(55.56,NA_real_,NA_real_,NA_real_,-25)),
          identical(p[["Observada (%)"]], c(60,60,60,NA_real_,0)),
          p$Estado[2]=="Sin lectura del testigo en esta ronda",
          p$Estado[3]=="Testigo con 100 % de mortalidad",
          p$Estado[4]=="Tratamiento sin insectos encontrados")
z <- d[1:3,]; z$Vivos[3] <- z$Muertos[3] <- 0; z$No_encontrados[3] <- 5
stopifnot(target(cidex_abbott(z))$Estado[1]=="Testigo sin insectos encontrados")
z <- d[1:2,]; z$Rol <- "sin_testigo"
stopifnot(is.na(cidex_abbott(z)[["Abbott (%)"]]), cidex_abbott(z)$Estado=="No hay testigo identificado")
z$Rol <- "ambiguo"
stopifnot(is.na(cidex_abbott(z)[["Abbott (%)"]]), cidex_abbott(z)$Estado=="Hay más de un testigo identificado")
stopifnot(inherits(try(cidex_abbott(rbind(d,d[1,])), silent=TRUE),"try-error"))
cat("OK: Abbott Cidex fixtures\n")
