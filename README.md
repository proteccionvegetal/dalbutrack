# DalbuTrack en linea

Copia separada del prototipo local. No trae perfiles, fotos de personas, codigos ni datos de campo.

## Vista previa

En la vista local, Ver demostracion local abre el panel. Los cambios duran la sesion y no se envian a nadie.

## Configuracion de Supabase

1. Crear el proyecto y ejecutar supabase/schema.sql en SQL Editor.
2. Deshabilitar el registro publico para la prueba y crear las cuentas autorizadas en Authentication.
3. Agregar un permiso por usuario y ensayo o tratamiento en public.trial_access. Usar los UUID de Authentication, no direcciones de correo como identificadores en tablas publicas.
4. Indicar URL de proyecto y clave publishable en online-config.js. Nunca guardar clave service_role, contrasena de la base ni observaciones reales en Git.
5. Verificar dos sesiones, permisos entre ensayos, guardado, Realtime y cierre de sesion antes de invitar usuarios.

Lote Norte y Lote Sur son etiquetas de prueba. No hay migracion automatica de los datos locales.