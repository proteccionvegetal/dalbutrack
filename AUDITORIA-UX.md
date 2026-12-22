# Revisión inicial · 1f8b77b

La rama local codex/gestor-ensayos de work/cidex-prueba-catalogo contiene los cambios de catálogo, creación atómica, carga, reloj, Excel, calendario, visor y Abbott. La copia anterior de integración carece de esos 39 commits. Se usó la rama avanzada sin modificar el otro checkout.

El inventario estático de los 191 archivos detectó 609 declaraciones de función y 355 etiquetas de control, incluidas vistas antiguas y plantillas. Ese recuento no equivale a verificar manualmente cada control. Las capturas de referencia corresponden a los cinco tamaños pedidos y a ambos teléfonos en horizontal, con datos ficticios y peticiones de red interceptadas.

| Área | Hallazgo inicial |
|---|---|
| Inicio | En 360 px el selector se abre con fondo negro, borde blanco y tres acciones visualmente parecidas. La práctica tiene tanta jerarquía como un ensayo guardado. |
| Planilla | En 360 × 640 solo se ve una fracción de la primera fila. La tabla mínima mide 1040 px. Faltan asociación manual, búsqueda, orden, selección, deshacer y corrección guiada. Una columna desconocida puede quedar fuera sin aviso. |
| Importación | El editor reconstruye valores al sincronizar y puede vaciar un estado no reconocido. El cierre descarta sin confirmación. La detección de fechas de Excel depende del texto del encabezado. |
| Calendario | El avance indica tiempo transcurrido. Faltan conteos de rondas con lecturas. Hay poco contraste en los inicios seleccionados. |
| Gráficas | El visor amplía y descarga. No ofrece controles de composición ni exportación conjunta en tres formatos. |
| Otros módulos | La planilla de Cidex desborda el documento 941 px a 1366 × 768 y el croquis 199 px. En apaisado también se desplazan ambas páginas. |
| Entorno | Al probar la pestaña R de Seed con el motor remoto bloqueado, Playwright registra una excepción de serviceWorker en un marco aislado. No se debe relajar el aislamiento ni fingir resultados. |

Para reproducir las capturas definir OUT en una carpeta local y ejecutar con Node tests/revision-visual.cjs y tests/preview.mjs --pantallas desde la raíz de la copia de prueba. Las medidas de documento no detectan por sí solas todo recorte interno.
