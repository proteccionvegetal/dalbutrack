# DalbuTrack · revisión local

Rama `codex/gestor-ensayos` sobre `8dc34c08451ddde8fcb2728a4996cc2ba45181f5`. La versión local de fotos y persistencia de Cidex usa la propuesta tests/cidex-propuesta.sql solo dentro de la base efímera. Ver INFORME-CIDEX.md. No se verificó qué funciones están instaladas en producción. La configuración normal de la web apunta a Supabase. Para revisar sin tocarlo, usar exclusivamente el entorno aislado de pruebas.

## Vista interactiva en esta máquina

Desde la raíz del checkout en PowerShell, con las dependencias ya disponibles en este espacio de trabajo y Chrome instalado, ejecutar lo siguiente.

```powershell
$runtime = "$HOME\.cache\codex-runtimes\codex-primary-runtime\dependencies\node"
$env:NODE_PATH = "$runtime\node_modules"
$env:PGLITE_PATH = "../../dbtest/package/dist/index.js"
$node = "$runtime\bin\node.exe"
& $node tests/preview.mjs --interactivo
& $node tests/preview.mjs --interactivo --croquis
```

Cerrar la pestaña de cada vista para finalizar. El script abre un perfil temporal, intercepta las solicitudes y simula el inicio de sesión de un operador. No ingresar credenciales reales. Cada ejecución crea una base nueva en memoria. El modo interactivo se limita a Cidex y Dalbubacter. En otra máquina se necesitan Node, Chrome, Playwright y PGlite disponibles. Si PGlite está en node_modules, omitir PGLITE_PATH. No abrir index.html como prueba aislada.

- En Cidex elegir Toma de datos, día 1, 09:00, Prueba A, maceta 1. Completar el conteo y guardar. Verificar el avance a la 2. Liberar la maceta sin datos, revisar y salir de la ronda. En Tabla, modificar la primera lectura, consultar gráficos y archivar.
- En Dalbubacter elegir Ubicar planta, bloque, hilera, grupo y planta. Abrir ficha y crear una observación. Las ubicaciones provisorias son las del croquis original.
- Cuaderno mantiene las notas por edición en su registro independiente. Volver pide confirmación e informa cambios pendientes.

## Repetir las comprobaciones

Con las mismas variables ejecutar por separado los siguientes comandos.

```powershell
& $node --test tests/dalbuseed-reconexion.test.mjs tests/cidex-envios.test.mjs
& $node tests/preview.mjs
& $node tests/preview.mjs --croquis
& $node tests/preview.mjs --sin-red
```

La base PGlite ejecuta los SQL del repositorio sobre usuarios, roles, directorio y autenticación de prueba. Se comprueba el actor de auditoría y se prueban permisos independientes, duplicados, revisión desactualizada, fecha de un uso y archivo. No se validan JWT reales, políticas desplegadas, correo, invitaciones ni sesiones persistentes. No se usa un dispositivo físico. El retardo mide desde la respuesta SQL local hasta detectar el cambio en la planilla móvil. Hay consultas cada cinco segundos mientras la vista está activa.

DalbuSeed redirige la navegación superior a `#dalbuseed`. El mensaje «Ingresá desde DalbuTrack» corresponde al marco que carece del cliente del gestor. Ambas rutas se prueban por separado. Se conserva el código de DalbuSeed de la base, incluido su mecanismo de reconexión. Queda por comprobar todo el circuito de permisos por curasemillas con un entorno de integración autorizado.

## Alcance y límites

- Cidex recupera la interfaz de `mambrincidex/app-ensayo.html` de `fd589d9c8db5aa432f0bec81901270ba21280e50`. Solo usa la edición identificada por la RPC actual. No se importan otras repeticiones. La lista de tratamientos sale de lecturas activas. Sin esas filas se necesita un catálogo verificado para iniciar la captura. En la prueba, las fotos se adjuntan en Observaciones y se consultan desde Ver ficha.
- La grilla original admite cinco macetas. Se bloquea la captura con filas fuera del rango soportado o al alcanzar el límite de 1000 lecturas. El servidor audita la cuenta, pero la consulta no devuelve su nombre. No se atribuyen registros históricos a la persona conectada.
- Dalbubacter conserva el renderizador, los recursos y la navegación existentes. Solo se conecta la ficha de observaciones. La consulta devuelve hasta 1000 registros recientes. Se excluyen los módulos antiguos de asignación, carga masiva y transmisión.
- En Cidex, los borradores conservados expresamente y las lecturas pendientes persisten cifrados. El reintento se hace en En dispositivo. Se probó la pérdida de respuesta tras confirmar la escritura. Quedan sin probar todos los formatos de exportación y el circuito completo de administración.
- No publicar ni usar datos reales sin revisión. El ZIP del código no incluye dependencias, credenciales de prueba reales ni datos de ensayos. El bundle incremental requiere que el repositorio de destino ya contenga el commit base.
