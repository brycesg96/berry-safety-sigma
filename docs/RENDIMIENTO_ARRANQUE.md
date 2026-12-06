# Arranque y acceso a Berry

La actualización del 6 de diciembre de 2026 reduce el trabajo necesario para
mostrar el acceso y mantiene una sola transición mientras se prepara la cuenta.

- `AccessTransition` conserva el mismo componente de carga entre la consulta del
  perfil, la preparación del espacio y la consulta inicial de inspecciones. El
  contenido pendiente queda fuera de la navegación de teclado. Se conserva la
  posibilidad de cerrar sesión durante la espera. Si una descarga de código falla,
  ofrece volver a cargar y recuperar la sesión en lugar de dejar la pantalla en blanco.
- La consulta pública de configuración empieza en paralelo con la verificación
  del perfil. El directorio y las inspecciones empiezan juntos después de validar
  la cuenta. La promesa inicial de inspecciones se reutiliza al montar el espacio.
- El editor, la administración, el panel y la edición del perfil se importan
  cuando se necesitan. Los exportadores del panel y del seguimiento, junto con las bibliotecas pesadas de generación, se cargan al pedir una descarga.
- La marca usa el SVG existente de 10.188 bytes en lugar del PNG de 920.449 bytes.
- El modo sin conexión guarda primero el código y los estilos críticos, las
  fuentes latinas y las marcas. Conserva los módulos efectivamente utilizados y
  los que terminan de descargarse durante la activación inicial. No precarga
  exportadores ni todos los apartados por adelantado. Una actualización requiere
  conexión y sigue respetando los cambios pendientes de guardar.
- La caché de recursos públicos ignora las variantes de cabeceras HTTP para
  recuperar correctamente los mismos archivos estáticos durante una recarga sin
  conexión. Las API, los datos de cuenta y los envíos siguen excluidos.
- Para historiales de más de cien registros se obtiene el conteo autorizado y se
  consultan como máximo tres páginas simultáneamente. Se conserva la lista
  completa para contadores y filtros. Una respuesta incompleta o con duplicados
  no sustituye el último historial válido guardado. Si el servidor no proporciona
  conteo, se conserva la lectura secuencial compatible.

Las comprobaciones de identidad, estado del perfil, permisos, contraseña temporal,
configuración inicial, RLS y validación de sesión de inspecciones se mantienen.
El cambio no necesita una migración SQL.

## Comprobaciones

Las pruebas de navegador cubren la continuidad del elemento animado, consultas
paralelas, salida durante la espera, respuestas tardías, recursos que no deben
descargarse en el acceso, historiales de 351 registros y conservación del último
historial válido cuando una página cambia durante la lectura.

También se comprobó el build compilado recargando sin conexión y abriendo el
editor con una cuenta ficticia. Las trazas de rendimiento se obtienen con Chrome
DevTools MCP, conexión Slow 4G y CPU 4×. Deben medirse cargas frías en navegadores
aislados: recargar con la caché del service worker activa no equivale a una primera
visita. Los tiempos son de laboratorio y no representan una medición de la
cuenta o del teléfono real de una persona.
