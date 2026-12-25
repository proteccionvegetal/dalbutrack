source("dalbuseed/Espomero.R",encoding="UTF-8")
d<-expand.grid(Estadio=c("VE","V1"),Tratamiento=c("Testigo","Dosis baja","Dosis alta"),Maceta=1:15,Horas=c(.5,2,4),stringsAsFactors=FALSE)
d$Estado<-"Viva";d$Estado[d$Tratamiento=="Dosis alta"&d$Maceta==1&d$Horas==2]<-"Muerta"
d$Estado[d$Tratamiento=="Dosis alta"&d$Maceta==2&d$Horas>=2]<-"Muerta"
x<-data.frame("Principio activo"="Ficticio","Estado fenológico"=d$Estadio,"Día"=1,"Horas desde inicio"=d$Horas,"Tratamiento"=d$Tratamiento,"Maceta"=d$Maceta,"Estado del insecto"=d$Estado,"Tipo de registro"="historico",check.names=FALSE)
dir<-tempfile("historico");dir.create(dir);csv<-file.path(dir,"input.csv");write.csv2(x,csv,row.names=FALSE,fileEncoding="UTF-8")
res<-analizar_espomero(csv,dir,usar_calendario=FALSE,supervivencia=FALSE)
stopifnot(sum(res$resumen$Observadas)==nrow(x),all(res$resumen$Observadas==15),all(res$resumen$Retiradas==0),nrow(res$revisar)==2,min(res$resumen$Horas)==.5)
a<-res$abbott
stopifnot(all(a[a$Horas==2&a$Tratamiento=="Dosis alta","Mortalidad_corregida_Abbott_pct"]==13.33),all(a[a$Horas==4&a$Tratamiento=="Dosis alta","Mortalidad_corregida_Abbott_pct"]==6.67))
cat("PASS histórico: fracción, observaciones completas, reversión conservada, Abbott observado\n")

h<-c(.5,2,4,6,8,10,12,14,16,18,20,22,24,30,36,42,48,54,60,66,96,120,144,168)
ticks<-ticks_abbott_espomero(h)
stopifnot(length(ticks)<=5,all(ticks%in%h),ticks[1]==.5,tail(ticks,1)==168,all(diff(ticks)>=diff(range(h))/8))
cat("PASS marcas de eje con separación y horas originales
")
