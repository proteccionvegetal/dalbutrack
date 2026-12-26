# DalbuBacter — continuidad para Codex (26/12/2026)

Rama local `dalbubacter/visor`. Base de continuidad: `0c50848`. Commit del visor individual: abaf17c. No se publico, no se cambio produccion, no se aplicaron migraciones ni se leyeron registros reales.

## Estado heredado de Codex y terminado
- Cambios pendientes encontrados en bacter-visor.css, bacter-webgl.js, croquis-3d.html, croquis-3d.js, tests/bacter-visor.test.cjs y dos archivos nuevos bacter-inspeccion.js / bacter-maiz.js.
- Visor individual con mallas botanicas de maiz por estadio, giro, zoom, vista superior, rotulos, anterior/siguiente, fecha de corte, altura medida y acceso a ficha. La envolvente de las mallas respeta la cubierta sin alterar la medicion registrada. El visor individual es ilustrativo y sin techo.
- LemarLab corrigio la regla: la escala se mide en pixeles por metro y la altura en centimetros. Se convierte a px/cm tanto para la marca final como para el intervalo. Se incorporo bacterRulerGeometry y prueba de regresion. Se elimina el estado de motor residual al mostrar una posicion sin estadio o semilla.
- La vista anterior se conserva. Nueva vista autonoma local: `../../outputs/DalbuBacter-visor-individual.html` (desde el repositorio). Abrir en Chrome con Ctrl+O; no requiere internet. Solo demo ficticia, conexiones bloqueadas, cambios temporales. Las fotos originales permanecen privadas y no estan en el commit.

## Verificacion
- Node: 8/8 pruebas pasaron, incluido el caso 182 cm, 200 px/m = 364 px y el caso 12 cm, 1000 px/m = 120 px. `node --test tests/bacter-visor.test.cjs`.
- Chrome automatizado: WebGL, planta 411 R3 de 182 cm (dato ficticio), siguiente/anterior, corte temporal V2, superior, zoom, posicion 784 sin registro, vista vertical 390x844. Capturas `Inspector-*.png` en outputs. Se verifico tambien horizontal 844x390 (dialogo 810x374, lienzo 542x275; controles dentro de pantalla), y apertura de ficha. Capturas de navegador previas a la extraccion puramente funcional de bacterRulerGeometry; despues 8/8 pruebas Node. No hay validacion en Android fisico.
- No modificar Seed/Cidex, no publicar, no ejecutar cambios SQL sobre produccion. Se mantiene la session unica, permisos y datos originales. No inferir estadios ni alturas; conservar status Sin registro. Las dimensiones no medidas del predio siguen siendo ilustrativas.

## Para continuar
1. Revisar la vista previa y obtener feedback de Leandro sobre el aspecto del maiz y las cubiertas a partir de las referencias reales. No ejecutar otro rediseño integral.
2. Mejorar materiales/iluminacion si se solicita; conservar geometria, hojas y escala comparables entre posiciones. Revisar calidad visual en hardware real y rendimiento de instancias.
3. Repetir QA completa de integracion, accesos y SQL solo en entorno de prueba; comprobar compatibilidad con versiones anteriores. Revisar las pendientes detalladas en `../../outputs/Informe.md`. ZIP/parche antiguos corresponden al 0c50848 y no incluyen el visor nuevo; generar paquete nuevo desde esta rama si se necesita.
4. Antes de cualquier publicacion dar vista previa y esperar autorizacion explicita del usuario.

## 26/12/2026, 11:24 ART — materiales, comparacion, rendimiento e integracion local
Commit `9116f60` sobre db9f55a. Vista nueva privada: `../../outputs/DalbuBacter-realismo-final.html` (Ctrl+O en Chrome). Las versiones anteriores siguen disponibles; datos ficticios y sin red. No publicar.
- `bacter-maiz.js`: mayor detalle de nervaduras y bordes ondulados en LOD 2, coordenadas UV y variacion de color por hoja; LOD 0/1 conserva la densidad de malla anterior. No altera altura, estadio o coordenadas de plantas. Las figuras siguen siendo ilustraciones 3D, no fotografias.
- `bacter-webgl.js`: textura procedimental de cubierta con variaciones de opacidad, cerramientos laterales translucidos a partir de la foto frontal, metal menos brillante, textura de nervaduras en vista individual, ajuste de luces. Sin descargar ni copiar texturas externas. `bacter-terreno.js`: color de suelo y follaje mas continuo comparado con las fotos aereas; sin nuevos objetos de parcela ni dimensiones inventadas. No cambiar posiciones B1-B4 sin mediciones.
- Limite adaptativo de raster: 1.6 millones de pixeles en escena principal y 1.2 millones en inspector; modula resolucion interna, nunca datos ni 784 posiciones. Reutilizacion de fotograma al mover puntero validada: 349/349 llamadas acumuladas de drawElementsInstanced, no es una medicion de fps. No hay benchmark en Motorola fisico.
- Node: 10/10 pruebas verdes. Incluyen envolvente geometrica por estadio/LOD, numeracion, regla de centimetros, limite de raster y UV. Chrome de prueba: WebGL, comparacion aerea y frontal, cubierta, ficha, zoom, PC y movil 390x844 y 844x390 sin desborde. Modo lectura oculta alta; API legacy oculta extras; acceso denegado no muestra visor; cero errores JS. Capturas `../../outputs/Realismo-final-*.png`. Reproducir desde work con `node realismo-test.cjs` (Playwright y Chrome existentes). La prueba del visor compara fotos locales, no demuestra precision topografica.
- PostgreSQL local PGlite: `node sql.cjs` dio OK, foto, lote 196, rollback por duplicado, revision obsoleta y denegacion anonima. No se aplico ninguna migracion SQL ni cambio de permisos en el proyecto Supabase real. Prueba en staging autentico y cuentas de prueba / movil real pendiente antes de publicar.
- Pendientes: aprobacion estetica, cotejar medidas fisicas y numeracion real; prueba en Android fisico; validar migraciones en Supabase aislado con usuarios de prueba y datos ficticios; integrar solo despues de autorizacion explicita. Sin cambios en Seed/Cidex, no subir fotos privadas ni la demo.

## 26/12/2026 - correcciones de Leandro al predio
- Las 12 parcelas laterales son maiz, dispuestas en cuatro filas de tres parcelas. Longitud de cada parcela igual a LENGTH (8 m, modelo). Las tres primeras filas se alinean con los invernaderos; la cuarta sobresale hacia atras, sin invernaderos. Se amplian los limites traseros y se conserva la escala de los bloques.
- Calle y separacion del edificio principal hacia los invernaderos reducidas al 30 % del modelo anterior; edificios sin deformar. Medidas de contexto ilustrativas, no relevamiento.
- B1-B4 son los cuatro invernaderos centrales, con las mismas 784 posiciones y registros sin cambios. Ocho estructuras exteriores vacias y sin cubierta; la vista recortada B1-B4 mantiene el origen local. Renders WebGL y Canvas coherentes.
- Nueva vista privada ../../outputs/DalbuBacter-parcelas.html. Node: 13/13 pruebas. Chrome: WebGL, croquis, predio, comparacion, inspector y ficha PC/movil, permisos simulados, cero errores. Capturas Parcelas-*.png. No se publico, no se modifico produccion ni los modulos Seed/Cidex.

## 26/12/2026 - refinamiento de materiales del predio
- Mapas procedimentales locales de color y relieve para pasto, suelo, tierra seca, cubierta de edificios, mamposteria y camino; variacion de distintas escalas, huellas de rodado y acanalado. No hay recursos externos ni datos de campo nuevos.
- Las parcelas de maiz mantienen sus cuatro filas, las tres primeras alineadas, y las dos delanteras tienen follaje visual mas cerrado; las traseras tienen cobertura mas ligera conforme a la referencia. Maiz contextual ilustrativo, sin fenologia ni conteos inferidos.
- Arcos mas legibles, metal mate, bases ilustrativas de postes, pelicula translucida con mas variacion. Se mantienen dimensiones y datos reales; B1-B4 al centro, ocho estructuras vacias sin techo, 784 posiciones.
- 14/14 Node; prueba Chrome WebGL y comparacion de referencia, predio, inspector/ficha, PC y movil simulado 390x844/844x390, acceso lectura y denegado, cero errores JS. Nuevo HTML local ../../outputs/DalbuBacter-materiales.html; imagenes Materiales-*.png. Pendiente validacion de medidas en sitio, Android real y Supabase de prueba. No publicar ni aplicar SQL a produccion.
