# Interfaz de Berry Safety

Todos los desplegables visibles deben usar `src/Select.tsx` y la apariencia común de Sede/Zona definida en `src/location-fields.css`. `LocationSelect` es el adaptador de ubicaciones del mismo componente. Usa sus opciones de búsqueda y selección múltiple cuando el flujo las requiera; conserva navegación con teclado, accesibilidad y funcionamiento táctil. No añadas desplegables nativos con `<select>` ni diseños distintos para nuevas pantallas. Las sugerencias del directorio mantienen su búsqueda existente y comparten los estilos del menú.

Abrir un desplegable con búsqueda o limpiar su selección nunca debe enfocar el buscador ni activar el teclado de pantalla. El foco permanece en el control de apertura; el usuario entra en la búsqueda pulsando su campo o mediante Tab. Esta regla se aplica a todos los módulos y tipos de dispositivo.

## Inicio y Yo Seguro

Yo Seguro es el espacio de participación en seguridad sin necesidad de una cuenta. Actualmente incluye documentos de seguridad y ¡Yo Reviso! (equipos de emergencia). Cuando se incorporen funciones, adaptar también la composición visual de Inicio y de la portada de Yo Seguro para acomodarlas con claridad, conservando la paleta original y la lectura en teléfono. Mantener sus accesos en el catálogo compartido `src/yo-seguro-functions.ts`; mostrar únicamente funciones operativas, con sus destinos reales, sin tarjetas vacías ni un número fijo de opciones. El inicio de sesión sigue siendo un acceso separado.
