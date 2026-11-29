# Inicio y acceso

Extiende MASTER.md. Referencia visual: Teal Treasury facilitada por el propietario, adaptada al uso de seguridad ocupacional y al estilo Hortifrut.

En escritorio, el mensaje de bienvenida y el espacio público **Yo Seguro** quedan a la izquierda; el formulario con cuenta, a la derecha. Yo Seguro presenta dos accesos directos: documentos de seguridad e ¡Yo Reviso! (inspección de equipos de emergencia). «Ir a Yo Seguro» abre la portada general. Cada tarjeta abre su función real mediante `acceso=sin-cuenta&funcion=...` y conserva la vuelta a Yo Seguro. El formulario mantiene su h1 «Inicia sesión», campos, recuperación, gestor de contraseñas y recordatorio de correo existentes.

La portada reemplaza la ilustración exclusiva de documentos por tarjetas de funciones con iconos, título, explicación y acción. El catálogo `src/yo-seguro-functions.ts` alimenta Inicio y Yo Seguro. A petición del propietario, la composición visual se revisará al incorporar funciones, sin cantidades fijas ni anuncios de funciones pendientes. Este criterio también está registrado en AGENTS.md.

En teléfono las tarjetas se compactan en filas con icono y texto. «Mi cuenta» permite saltar al formulario sin recorrer la portada completa. La distribución adapta las columnas al espacio disponible y admite aumento de texto. No se cargan imágenes, fuentes ni recursos de terceros. Los formularios de recuperación, cambio de contraseña, perfil y administración mantienen su distribución propia. La ilustración de ATS/PETAR/Checklist y su animación siguen perteneciendo al formulario público de documentos.

## Tarjeta de cristal adjuntada por el propietario

El acceso público adopta la composición y efectos de la referencia `sign-in-card-2`, conservando la paleta original solicitada: fondo crema `#f7f6f0`, cristal blanco cálido `#fffefb`, texto verde bosque `#183f32`, ayuda `#53664f`, foco `#287452` y acción principal verde con texto blanco. Los reflejos son salvia. La bienvenida presenta los accesos públicos de Yo Seguro; las pantallas autenticadas conservan MASTER.md.

Los componentes viven en `src/components/ui` y se integran mediante children con la autenticación existente. Framer Motion controla exclusivamente el aura decorativa; la tarjeta y los campos no se inclinan. El marco responde al mouse fino, se restablece al enfocar un control y se desactiva al reducir movimiento. Una línea luminosa recorre el borde una sola vez, durante tres segundos. No se añaden animaciones infinitas, servicios de fuentes o imágenes externas. Se aplicó la guía verificada de UI/UX Pro Max sobre autenticación accesible, gestores de contraseña y etiquetas de controles.
