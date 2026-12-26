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
