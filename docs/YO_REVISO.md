# ¡Yo Reviso! · Inspección de Equipos de Emergencia

El **paso 31** incorpora el consolidado de extintores, los antecedentes de la base anterior y la asignación de gerencia/área usuarias en campo. Consulta [Inventario de extintores](INVENTARIO_EXTINTORES.md) para preparar y cargar los datos privados. Las instrucciones siguientes describen el recorrido base del paso 30; la aplicación mantiene su compatibilidad durante la actualización.

Con el paso 31 activo, **Administración → Extintores** también permite registrar equipos y descargar una base anual en Excel generada con los datos actuales de Berry. El archivo de la app anterior solo es la fuente de la migración inicial; el funcionamiento diario usa Supabase.

El acceso está dentro de **Yo Seguro**, tanto en el recorrido sin cuenta como en el espacio autenticado. Extintores es el primer formato habilitado. Lavaojos y Duchas lavaojos muestran «Formato pendiente» hasta disponer de sus modelos; todavía no reciben inspecciones.

## Registrar las fichas reales

Antes de inspeccionar un equipo por primera vez, una cuenta de **Administración** debe abrir Yo Seguro → ¡Yo Reviso! → **Registrar equipo**. Registrar su código exacto, área y ubicación; completar serie, marca, tipo/agente, capacidad, fabricación, vencimiento y pruebas hidrostáticas según su ficha real. Las áreas proceden de Administración → Gestión de Áreas y determinan la gerencia del equipo.

No se importan equipos desde la captura de Power Apps ni se crean registros ficticios. El código identifica un equipo y no cambia al editar la ficha; desde el paso 35, la gestión de nomenclaturas permite renombrar juntos los códigos de una sigla. Administración puede actualizar sus datos o retirarlo del catálogo; las inspecciones anteriores conservan la información que tenían al registrarse. Las fechas técnicas se ingresan desde la ficha: la aplicación no calcula plazos de mantenimiento o certificaciones.

## Inspeccionar sin cuenta o con cuenta

1. Elegir Extintores, seleccionar el prefijo y escribir el número, conservando sus ceros iniciales. HPF comienza seleccionado; las placas aparecen únicamente al buscarlas. La búsqueda automática carga la ficha y su última inspección.
2. Indicar nombres y apellidos y número de legajo. Con cuenta, el nombre queda vinculado al perfil autenticado. La fecha comienza en el día actual de Lima y se puede cambiar por una fecha anterior; el mes se deriva de ella.
3. Elegir **Operativo**, **Requiere atención** o **Fuera de servicio**. Nunca se copia automáticamente el estado anterior. Los dos últimos requieren observaciones.
4. Firmar en pantalla o adjuntar una imagen de la firma. Adjuntar dos fotografías obligatorias en sus espacios: **Extintor completo** y **Cartilla del extintor**, con sus datos legibles.
5. Registrar la inspección. La constancia solo aparece después de que el servidor confirme el registro y sus archivos, con fecha de recepción del servidor.

Un envío interrumpido conserva los datos, firma y fotos mientras la pantalla siga abierta. **Reintentar inspección** usa el mismo identificador y evita duplicar un registro ya recibido. Si la ficha cambió o venció el permiso, **Actualizar ficha y preparar nuevo envío** conserva el formulario y permite revisar los datos actualizados. La pantalla avisa antes de descartar una revisión en curso. El registro necesita conexión; no hay una cola de envíos sin conexión.

## Consultar inspecciones recibidas

Con cuenta, buscar el código permite abrir **Revisiones recibidas** cuando el equipo pertenece al alcance autorizado. Las cuentas normales consultan su gerencia; Administración puede consultar todas. Cada detalle contiene responsable, legajo, fecha, estado, observaciones, ficha capturada, firma y fotografías. El historial se pagina de diez en diez.

El recorrido público devuelve la ficha del equipo activo, la fecha y estado de su última inspección y, desde el paso 34, únicamente sus dos fotografías publicadas: equipo completo y cartilla. No expone el historial detallado, nombres anteriores, legajos, observaciones ni firmas. Abrir el acceso público en un navegador que conserva una sesión utiliza un cliente independiente y registra el envío como sin cuenta. Un nombre declarado sin sesión no equivale a una identidad autenticada.

## Nomenclaturas y última selección (paso 35)

Después del paso 34, ejecutar completo [202612060035_emergency_nomenclatures.sql](../supabase/migrations/202612060035_emergency_nomenclatures.sql). La comprobación final devuelve `emergency_nomenclatures_version: 202612060035`. Es una actualización independiente: no se repite la importación del Excel ni se cambian Render o sus variables.

En Administración → Gestión de Extintores → **Gestionar nomenclaturas** se pueden añadir siglas, editar el tipo que aparece debajo de ellas y eliminarlas del selector o restaurarlas. Una sigla puede contener letras, números y guiones, y termina en una letra. Las placas siguen consultándose por búsqueda, separadas de este catálogo.

Renombrar una sigla también renombra los códigos de sus equipos, incluidos los retirados: `HPF-004` pasa a `NUE-004`. Conserva el identificador del equipo, los ceros iniciales y los registros de inspecciones anteriores con sus fichas originales. El servidor aplica el cambio completo en una transacción; un código repetido o una revisión desactualizada cancela toda la operación. Las siglas anteriores permiten encontrar la ficha actual por el código antiguo. Eliminar una nomenclatura solo la oculta del selector; sus equipos e inspecciones permanecen intactos.

Las cuentas recuerdan solo el último prefijo o placa, nunca el número. El paso 35 guarda esta preferencia por cuenta en el servidor, con una copia local para conexiones interrumpidas; cada cuenta solo puede leer o modificar su propia elección. Un cambio de sigla actualiza también las preferencias vinculadas. Sin cuenta, la elección se conserva únicamente mientras el apartado siga abierto y vuelve a HPF al salir. Antes de activar el paso 35, el selector sigue funcionando con los pasos 33/34 y las cuentas recuerdan su elección en ese navegador.

La administración de nomenclaturas consulta solo este catálogo al abrirse. No descarga el inventario, las fotografías ni el generador de Excel para mostrar el selector.

## Base de datos y archivos

Requiere el **paso 30**, `supabase/migrations/202611250030_yo_reviso.sql`, después de las migraciones anteriores. Ejecutar el archivo completo devuelve `yo_reviso_version: 202611250030`. La disponibilidad pública se comprueba mediante `berry_emergency_status()`; no se requiere una clave privada en la aplicación.

Las fichas están en `berry_emergency_equipment` y las revisiones inmutables en `berry_emergency_inspections`. Los archivos se guardan en el bucket privado `berry-emergency-evidence`. El servidor reserva rutas concretas por envío, valida los metadatos de todos los archivos y publica el registro de forma atómica. Firma PNG de hasta 1 MB y evidencias PNG/JPG/WebP de hasta 2 MB después de prepararlas. El permiso de carga dura 90 minutos y se aplican límites de volumen y frecuencia. Las políticas de lectura usan el alcance de Yo Seguro, los permisos de cuenta y el límite de historial configurado.

No incluye QR, geolocalización, avisos por correo ni exportación a un formato oficial de inspección de equipos.

## Verificación

`npm run test:supabase` verifica permisos, lectura pública reducida, identidad de cuenta, archivos privados, atomicidad, reintentos, conflictos y límites con PostgreSQL embebido. `npx playwright test tests/emergency-inspections.spec.ts` comprueba el recorrido sin cuenta en teléfono, tablet y escritorio, firma, evidencias, registro administrativo, consulta privada, accesibilidad y recuperación ante fallos, con datos de prueba interceptados.

Las dos fotografías tienen controles independientes para añadir, cambiar y quitar. El formulario exige ambas vistas antes de registrar. Sus nombres descriptivos se conservan en el historial mediante los metadatos existentes; no requiere ejecutar otro SQL ni modificar inspecciones anteriores.
