# Perfil y evidencias

Yo Seguro reúne Documentos de Seguridad y ¡Yo Reviso! en una portada común. No descarga registros de ninguna función hasta seleccionarla. Conserva el formulario público de documentos al volver a esa portada.

El editor compartido de evidencias permite flechas, círculos, rectángulos, dibujo libre, resaltado, notas, recorte y giro. Conserva el original y las marcas para reabrirlas; Excel/PDF utilizan la imagen final. En Buzón, el responsable edita sus propias fotos mientras prepara un levantamiento o corrige una devolución. Al enviarlo a revisión o aprobarlo, las fotos quedan de solo lectura.

## Fotos de perfil — paso 32

Ejecutar completo `supabase/migrations/202611280032_profile_photos.sql` en SQL Editor como propietario. Es un único script pequeño, repetible, posterior al 31; no requiere repetir la importación de extintores. El resultado debe ser `profile_photo_version: 202611280032`.

Mi perfil permite elegir una foto, encuadrarla con arrastre o teclado y ajustar el acercamiento. Guarda una miniatura JPEG de 320 × 320, de hasta 256 KiB, sin conservar el archivo original ni sus metadatos. La foto se guarda por separado de los demás datos del perfil. Los avatares del menú, la revisión de responsables y el resumen de seguimiento la utilizan cuando pueden identificar la cuenta. Si no hay foto o no se puede cargar, conservan las iniciales.

El bucket `berry-profile-photos` es privado. Solo el propietario habilitado modifica su foto; las cuentas habilitadas ven las fotos actuales del directorio. No hay acceso público a fotos. Una intención de carga vence en 30 minutos, limita cambios a 12 por hora y confirma propietario, archivo y versión antes de publicar la referencia. El reemplazo es atómico, los reintentos no duplican cambios y otra sesión no puede sobrescribir una versión reciente. El cliente limpia la imagen anterior después de confirmar el cambio. Las URLs temporales y las cargas pendientes se limpian al cambiar de cuenta.

Si falta el paso 32, el perfil continúa funcionando con iniciales y la carga de fotos queda deshabilitada. No hay variables o cambios necesarios en Render/Make. Las pruebas de PostgreSQL comprueban permisos, publicación, tamaño, conflictos, borrado, reintentos, bloqueo de cuentas y vencimiento. Playwright verifica encuadre, miniatura, persistencia, menú, borrado, navegación y accesibilidad en teléfono, tablet y escritorio.
