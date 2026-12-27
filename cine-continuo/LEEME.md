# DalbuBacter · recorrido local

Los archivos de trabajo y medios están juntos en outputs/GPS/Cine-Continuo-Pendiente. Para trasladarlos, copiar la carpeta completa. La copia del repositorio solo contiene los scripts y el visor.

## Ver el recorrido

Con Python 3, ejecutar `python servidor.py` en la carpeta de medios y abrir http://127.0.0.1:18766/viewer.html en Chrome. Los parámetros ?lite y ?full fuerzan el perfil. En la aplicación, desde el visor prerenderizado, elegir Recorrido para ver el video o explorar en 3D. Usar Volver al visor para cerrar. También se puede abrir https://proteccionvegetal.github.io/dalbutrack/cine-continuo/ directamente. El servidor del recorrido acepta solo recursos visuales de loopback. Detenerlo con Ctrl+C.

## Reconstruir el video

Requiere Chrome instalado, Node con playwright, Python con Pillow e imageio-ffmpeg. Para la ruta alternativa de Python también se usan scipy y playwright. Usar la carpeta de medios como directorio actual.

1. Mantener los JPEG originales 00000 a 00077. Ejecutar `node earth-local.cjs` para los restantes. Este script hace una comprobación pequeña de la unión.
2. Ejecutar `node ground.cjs --preview`, revisar prueba-puertas y ejecutar `node ground.cjs`. El muestreo del recorrido PCHIP es de 24 fps. Los JPEG ya presentes se omiten. Al cambiar la ruta o los materiales separar la secuencia anterior para evitar mezclar versiones.
3. Ejecutar `python montaje.py --ground-fps 24`. Se interpola solo la Tierra de 8 a 24 fps mediante mezcla temporal. Las tomas se funden entre 18 y 22 s. El tramo del predio usa 1008 cuadros nativos.
4. Ejecutar `python control-final.py` para la copia ligera y la muestra. Revisar los puntos de mayor cambio que enumera control-final.json. Esta métrica sirve para localizar posibles saltos y requiere inspección visual.

La recreación es ilustrativa. No representa mediciones de plantas. El terreno proviene de los atlas Cycles y la cámara se dirige a Corrientes. Imágenes de la Tierra de NASA Blue Marble y EOxCloudless 2016 de EOX, con datos modificados de Copernicus Sentinel de 2016. Licencia de los mosaicos regionales [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Se aplicaron recortes, reproyección, zoom, nubosidad y fundido al modelo. Mantener estos créditos junto al video.
