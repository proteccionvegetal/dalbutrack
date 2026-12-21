# DalbuCidex: catálogo de tratamientos

En la copia de prueba: DalbuTrack > DalbuCidex > Tratamientos > Guardar tratamiento.
Para registrar un nombre de insecticida o testigo se necesita una cuenta administradora.
No es necesario que existan lecturas. La fecha autorizada sigue siendo necesaria para
registrar las lecturas. Las cuentas con permiso de lectura pueden consultar el catálogo
pero no modificarlo. Los tratamientos históricos siguen apareciendo en Toma de datos.

## Validación local

Con las variables de VISTA-PREVIA.md ejecutar estos comandos. Solo usan datos ficticios.

    node tests/preview.mjs --catalogo
    node --test tests/cidex-envios.test.mjs tests/camara-local.test.mjs tests/dalbuseed-reconexion.test.mjs

Para preparar una puesta en servicio, probar primero dalbu-cidex-catalogo.sql
en un entorno Supabase de prueba. Si se activa la propuesta de fotos y captura
desconectada, aplicar su SQL después del catálogo. No se borran lecturas ni
se ejecuta SQL automáticamente en esta copia. No subir código ni aplicar cambios
en el proyecto activo sin confirmar la revisión y el alcance.
