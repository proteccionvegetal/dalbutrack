# DalbuCidex · fotos y captura sin conexión

Versión de trabajo local sobre `c810d97` en `codex/gestor-ensayos`. Sin publicación, conexión a Supabase real, instalación de software ni cambios en datos de producción. Los permisos y las tablas existentes no se modificaron. Se usó el SQL del proyecto en una base PostgreSQL temporal de PGlite con cuentas y datos ficticios.

## Qué se implementó

- `24e831f` añade la propuesta de servidor a `tests/cidex-propuesta.sql`, fuera de las migraciones. Agrupa en una transacción lectura, auditoría, foto opcional y recibo de envío. El servidor obtiene la identidad de la sesión, comprueba permisos y revisiones y rechaza reutilizar un identificador de operación con contenido distinto.
- `a621eef` recupera los controles originales de cámara y galería. Se recompone la imagen en JPEG con un máximo de 1200 píxeles de lado y 240 KiB. Una foto nueva en una corrección sustituye la visible y conserva la anterior por revisión. Sin adjunto nuevo se mantiene la foto previa. La consulta se hace desde la ficha y exige permiso de lectura. Las fotos no se incluyen en exportaciones.
- `3cd054d` añade almacenamiento en IndexedDB cifrado con AES-GCM y una clave por cuenta que la aplicación mantiene en memoria. La copia se vincula a la cuenta, la ruta y el ensayo. No se copian las credenciales de sesión a la cola ni se incorpora la planilla completa al almacenamiento local.

## Cómo usarlo

1. Con internet, entrar por DalbuTrack y abrir Cidex. Esperar a ver **En dispositivo**. Sin ese botón, la persistencia no está disponible. Usar un dispositivo de confianza.
2. Al perder la señal, se puede seguir desde la sesión abierta con los tratamientos ya identificados. En Observaciones, adjuntar una foto si corresponde. Para una captura incompleta elegir **Conservar borrador en dispositivo**. No se conserva automáticamente cada pulsación.
3. Para una lectura o corrección completa sin red, usar **Dejar pendiente en dispositivo**. Esperar el aviso de persistencia antes de cerrar la pestaña. Los pendientes no se incluyen en la planilla ni en los gráficos de lecturas confirmadas.
4. Al volver la conexión se actualizan permisos y revisiones. Si se cerró la pestaña, volver a entrar con la misma cuenta y conexión, en el mismo navegador, perfil y origen. Abrir **En dispositivo**. Elegir **Retomar** para un borrador o **Enviar y verificar** para un pendiente. El envío es manual.
5. Si se perdió una respuesta, repetir el envío desde ese pendiente. Si otra persona cambió el registro o la fecha, revisar la planilla antes de resolver la diferencia. Descartar la copia local no elimina datos del servidor.

## Pruebas locales

| Prueba | Resultado |
|---|---|
| PostgreSQL temporal | Pasaron permisos, actor, fecha de un uso, adjunto inválido sin escritura parcial, revisión vieja, duplicados y reintento con recibo. |
| Chrome de escritorio y vista móvil de 390 px | Pasaron alta, avance de maceta, corrección, archivo, planilla, gráfico, cuaderno y aviso de salida. La vista móvil detectó el alta a los 3543 ms en la última corrida. Se consulta cada 5 segundos. |
| Foto ficticia | Se redujo de 1600 a 1200 píxeles de ancho. Una cuenta de lectura pudo verla tras una corrección sin foto nueva. |
| Móvil sin conexión | Se cerró la pestaña sin red. Otra cuenta del mismo perfil no vio el borrador. La cuenta original recuperó nota, conteo y foto. La lectura quedó pendiente sin hacer solicitudes de escritura. |
| Respuesta perdida | Se interrumpió la respuesta después de confirmar en la base temporal. El reintento recuperó el recibo y quedó una sola lectura en revisión 1. |
| Edición concurrente | Se rechazó una corrección pendiente sobre una revisión desactualizada. La versión ajena y la copia local se conservaron. |
| Regresión | Pasaron la prueba de reconexión de DalbuSeed, la ficha de Dalbubacter y el bloqueo de entradas directas. |

Los pasos para reproducir estas pruebas están en VISTA-PREVIA.md. La identidad se simuló en el entorno de prueba. El almacenamiento del navegador y las transacciones SQL se ejercitaron realmente.

## Límites y revisión pendiente

- Esta entrega cubre la captura de Cidex. No añade colas a DalbuSeed, Dalbubacter ni al cuaderno. No se permite iniciar sesión sin conexión. Después de cerrar el navegador hace falta reconectar para verificar la cuenta y volver a obtener la clave.
- La persistencia depende de IndexedDB. Borrar datos del sitio, usar navegación privada o agotar el espacio puede impedir conservar las copias. No se probó la expulsión de datos por el sistema operativo. El cifrado local no protege contra código malicioso ejecutándose durante una sesión autorizada en el mismo origen.
- Falta revisar la propuesta SQL, el almacenamiento y la retención de fotos, recibos y claves. No se ejecutó en Supabase. La comprobación del servidor valida límites y marcadores JPEG, sin decodificación completa. Queda por probar la cámara física, la compatibilidad de formatos del teléfono, las políticas desplegadas y los dispositivos reales.
- La versión pública sigue igual. Para habilitar estas funciones hacen falta revisión y autorización separadas antes de aplicar el SQL o publicar. No se migraron adjuntos anteriores ni se mezclaron repeticiones.
