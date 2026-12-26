# DalbuBacter · prototipo visual Blender/Cycles
Origen geométrico: croquis-3d.js, commit e7e067a, sin datos ni sesiones. 12 invernaderos (4 centrales cubiertos; 8 vacíos), 12 parcelas laterales (4 × 3), 784 ubicaciones experimentales identificadas; geometría exterior ilustrativa. Las plantas de la escena Blender son ilustrativas, no nacen de observaciones registradas. No reemplazan el visor científico.

## Ejecución
Blender 4.5 LTS portátil o equivalente con Cycles y OIDN. Desde esta carpeta, ejecutar:
`blender -b -t 8 --python build.py -- --export --draco --no-interior --final`
Sin --final renderiza a 960×540; --only-aerial / --only-human selecciona una vista. --no-render solo prepara .blend/GLB. El .blend contiene 3 cámaras fijas y una trayectoria animada de 12 segundos. Los renders ilustran el predio; no son fotografías. La compresión Draco del GLB requiere un decodificador WebGL compatible, y se limita al entorno estático sin datos experimentales. El visor existente conserva selección y registros.

## Recursos CC0 (Poly Haven)
- https://polyhaven.com/a/dirt_aerial_03
- https://polyhaven.com/a/leafy_grass
- https://polyhaven.com/a/grass_path_2
- https://polyhaven.com/a/corrugated_iron
- https://polyhaven.com/a/concrete_wall_003
- https://polyhaven.com/a/kloppenheim_05
Mapas diffuse, rough, normal OpenGL y displacement en JPG 1K; HDR 1K. Descargados de dl.polyhaven.org. No se utilizaron modelos o fotos personales en el archivo de render; el diseño proviene de la geometría existente. No implementar ni publicar el GLB sin validar visualmente y comprobar rendimiento en móvil.

## Refinamiento posterior
`refine.py` genera segunda versión con polietileno lechoso, malla lateral, maíz de nervaduras y sombras. `aerea-final.py` carga la segunda escena y ajusta macrovariación de textura, vegetación contextual y orientación correcta x,-depth,up; no modifica los IDs ni las posiciones de la geometría fuente. Los árboles del límite son ilustrativos y no son mediciones. `finalize.py` reanuda renders y fotogramas sin repetir los completos; `encode.sh` ensambla 12 segundos de recorrido silencioso. En la computadora de trabajo, Eevee no creó un contexto gráfico; se hizo la previsualización con Cycles. Visor GLB standalone independiente: fuentes en viewer/, HTML final en ../../outputs/PBR/DalbuBacter-Recorrido-3D.html, sin datos de campo.
