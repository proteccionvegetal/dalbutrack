if (.Platform$OS.type == "windows") invisible(Sys.setlocale("LC_CTYPE", "English_United States.utf8"))
# Pruebas con datos completamente ficticios. No conectar cuentas.
# Ejecutar: Rscript tests/dalbu-survival.R
source("dalbuseed/Espomero.R", encoding="UTF-8")
d<-data.frame(Producto="FICTICIO",Estadio="VE",Tratamiento="Dosis alta",
 Maceta=c(1,1,2,2,3,3,4),Horas=c(2,4,2,8,2,4,4),Muertas=c(0,1,0,0,1,0,1))
dir.create(tmp<-tempfile(),recursive=TRUE)
seed_supervivencia(d,tmp)
i<-read.csv(file.path(tmp,"supervivencia_intervalos.csv"));a<-read.csv(file.path(tmp,"supervivencia_auditoria.csv"))
stopifnot(nrow(i)==3L, sum(i$Peso)==3, i$Desde[i$Unidad==1]==2, i$Hasta[i$Unidad==1]==4,
 is.na(i$Hasta[i$Unidad==2]), i$Desde[i$Unidad==2]==8,
 is.na(i$Desde[i$Unidad==4]), i$Hasta[i$Unidad==4]==4,
 a$Estado[a$Unidad==3]=="Vivo después de muerte")
x<-data.frame(Grupo="A",Unidad=rep(c("buena","reversa","faltante","total"),each=2),
 Hora=rep(c(1,4),4),Vivos=c(5,3,3,5,4,3,5,4),Muertos=c(0,2,2,0,0,1,0,0),
 Faltan=c(0,0,0,0,1,1,0,0))
z<-dalbu_cohortes(x,n_previsto=5L)
stopifnot(nrow(z$intervalos)==2L,sum(z$intervalos$Peso)==5,
 z$intervalos$Peso[!is.na(z$intervalos$Hasta)]==2,
 z$intervalos$Desde[!is.na(z$intervalos$Hasta)]==1,
 z$intervalos$Hasta[!is.na(z$intervalos$Hasta)]==4,
 sum(z$auditoria$Estado=="Incluida")==1)
source("cidex/abbott.R", encoding="UTF-8")
c<-data.frame(Id="1",Tratamiento="FICTICIO",Ronda=c("2h","4h"),Minuto=c(120,240),
 Rol="testigo",Maceta=1,Vivos=c(5,3),Muertos=c(0,2),No_encontrados=0)
tmp2<-tempfile();cidex_supervivencia(c,tmp2)
i<-read.csv(file.path(tmp2,"supervivencia_intervalos.csv"))
stopifnot(sum(i$Peso)==5, i$Desde[!is.na(i$Hasta)]==0, i$Hasta[!is.na(i$Hasta)]==2)
source("cidex/mambrin-analisis.R", encoding="UTF-8")
m<-data.frame(tratamiento_id=1,tratamiento="FICTICIO",unidad=rep(1:2,each=2),
 tiempo_min=rep(c(30,60),2),vivos=c(5,4,5,5),muertos=c(0,1,0,1),
 total_archivo=5,control_pct_archivo=c(0,20,0,20),total_analitico=c(NA,NA,NA,6),
 motivo_ajuste=c("","","","Ajuste ficticio"))
tmp3<-tempfile();mambrin_supervivencia(m,tmp3)
i<-read.csv(file.path(tmp3,"supervivencia_intervalos.csv"));a<-read.csv(file.path(tmp3,"supervivencia_auditoria.csv"))
stopifnot(sum(i$Peso)==5,sum(a$Estado=="Incluida")==1,any(a$Estado=="Tamaño de cohorte variable"))
if(all(vapply(c("survival","survminer","ggplot2"),requireNamespace,logical(1),quietly=TRUE))){
 for(x in c(tmp,tmp2,tmp3)){
   cat(readLines(file.path(x,"supervivencia_metodo.txt")),sep="\n")
   stopifnot(file.exists(file.path(x,"supervivencia.svg")),file.exists(file.path(x,"supervivencia_curvas.csv")))
 }
 cat("OK: paquetes y gráficos\n")
}else cat("OK: intervalos auditados; paquetes opcionales no disponibles en este motor\n")

if(requireNamespace("agricolae",quietly=TRUE)){
 d<-data.frame(Unidad=1:45,Tratamiento=rep(c("A","B","C"),each=15),Respuesta=rep(qnorm(ppoints(15)),3)+rep(c(10,12,14),each=15))
 stopifnot(inherits(try(dalbu_medias_agricolae(d,tempfile()),silent=TRUE),"try-error"))
 x<-dalbu_medias_agricolae(d,tempfile(),confirmar_independencia=TRUE)
 stopifnot(nrow(x$comparacion$groups)==3)
 y<-dalbu_medias_agricolae(d,tempfile(),prueba="Duncan",confirmar_independencia=TRUE)
 stopifnot(nrow(y$comparacion$groups)==3)
 cat("OK: agricolae Tukey/Duncan con respuesta continua ficticia e independencia confirmada\n")
}
