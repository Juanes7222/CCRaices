# Centro Comercial Raíces

Monorepo TypeScript con Next.js para la web, NestJS para la API y el worker, y Prisma para PostgreSQL.

## Desarrollo local

Usa Node.js 22.13 o posterior de la rama 22, o Node.js 24, con pnpm 11.11.0 y Docker Compose v2. En Windows, inicia Docker Desktop con el motor de contenedores Linux.

```sh
pnpm install --frozen-lockfile
pnpm dev:setup
pnpm dev:infra
pnpm db:migrate
pnpm db:demo
pnpm dev
```

`pnpm dev:setup` genera credenciales de desarrollo distintas para PostgreSQL y Redis y conserva los archivos que ya existan. `.env` contiene la configuración de Compose y Prisma. `.env.local` contiene las URLs de ejecución de la API y el worker. Git ignora ambos archivos. Si cambias los puertos o las credenciales, refleja el cambio en las URLs correspondientes. PostgreSQL aplica la configuración inicial del rol al crear el volumen.

Compose arranca PostgreSQL en `127.0.0.1:5432` y Redis en `127.0.0.1:6379`. `pnpm dev` arranca la web, la API y el worker. `pnpm dev:deno` arranca esas aplicaciones con Deno 2.9.10. El modo local de Next.js con Deno usa permisos completos y opciones de compatibilidad con Node.js.

- Web en [127.0.0.1:3000](http://127.0.0.1:3000).
- Liveness de la API en [127.0.0.1:3001/health](http://127.0.0.1:3001/health).
- Readiness de la API en [127.0.0.1:3001/health/ready](http://127.0.0.1:3001/health/ready). Ejecuta `SELECT 1` en PostgreSQL y `PING` en Redis. Devuelve HTTP 503 si falla alguna conexión.
- Catálogo público en [127.0.0.1:3001/catalog](http://127.0.0.1:3001/catalog). Devuelve las tiendas y fichas publicadas con el stock disponible. El servidor de Next.js consulta este endpoint al cargar la portada. Si la API escucha en otro origen, configura `CATALOG_API_URL` en `apps/web/.env.local`.

`docker compose stop` detiene los servicios y conserva sus volúmenes.

## Infraestructura local

- Las imágenes oficiales se fijan por digest para reproducir el entorno. Los puertos se publican en `127.0.0.1` y los contenedores reciben credenciales mediante secretos de Compose. [Imágenes reproducibles](https://docs.docker.com/build/building/best-practices/#pin-base-image-versions) · [Publicación de puertos](https://docs.docker.com/engine/network/port-publishing/) · [Secretos de Compose](https://docs.docker.com/compose/how-tos/use-secrets/)
- La API y el worker usan `ccraices_app`, un rol de PostgreSQL sin privilegios administrativos. Prisma usa una credencial separada para la CLI local. Redis exige autenticación y limita el acceso de la aplicación a las claves y canales de BullMQ. [Atributos de roles en PostgreSQL](https://www.postgresql.org/docs/18/role-attributes.html) · [ACL de Redis](https://redis.io/docs/latest/operate/oss_and_stack/management/security/acl/)
- Los servicios tienen volúmenes nombrados y logs con rotación. Redis usa persistencia AOF y la política `noeviction` para conservar los trabajos de BullMQ. [Logs de Docker](https://docs.docker.com/engine/logging/configure/) · [Configuración de Redis para BullMQ](https://docs.bullmq.io/guide/going-to-production)

## Esquema de PostgreSQL

Con PostgreSQL local en marcha, aplica las migraciones y carga los catálogos de referencia desde la raíz.

```sh
pnpm db:migrate
pnpm db:seed:reference
```

El esquema de Prisma está dividido por dominio en `packages/database/prisma`. La primera migración define tiendas, fichas versionadas, variantes, inventario por SKU, carritos y pedidos de una sola tienda. PostgreSQL comprueba cantidades, importes y pesos, permite una sola versión publicada por SKU e impide cambiar las líneas de pedido después de guardarlas. El rol local de aplicación tiene acceso a la vista de catálogo publicada y la vista solo selecciona los campos que expone.

Las migraciones crean estructura. El seed de referencia carga las 13 categorías de solicitudes, los 25 códigos SOL y las 11 definiciones de permisos. El resumen disponible identifica los nombres de SOL-01 y SOL-25. Las demás etiquetas y la clasificación por categoría quedan pendientes de la Guía Maestra.

### Catálogo demo

```sh
pnpm db:demo
```

Este comando prepara `ccraices_demo` en el PostgreSQL local, aplica las mismas migraciones e importa los catálogos de referencia y las 84 fichas del Anexo A de la Guía Maestra V2.0. El seed incluye precios, pesos, existencias, variantes y especificaciones de evaluación. El catálogo muestra imágenes cuando la ficha tiene un activo disponible en la web.

Para mostrar el catálogo demo en la web, agrega `CATALOG_DATABASE_URL` al archivo `.env.local` de la raíz. Usa el valor de `DATABASE_URL` con el nombre de base cambiado a `ccraices_demo` y reinicia la API. La API usa `DATABASE_URL` como conexión de catálogo si `CATALOG_DATABASE_URL` está ausente.

El seed demo comprueba el modo demo y el nombre real de la base. El rol local `ccraices_app` puede leer las vistas de tiendas y productos publicados en `ccraices_demo`. El seed se puede repetir y actualiza las fichas sintéticas de la versión anterior. Conserva las fichas ya importadas y respeta las existencias modificadas.

### Navegación de la tienda

En `/tiendas` se muestran los siete locales. Cada tienda y producto tiene un enlace directo, por ejemplo `/tiendas/ruben` y `/productos/ruben-01`. El catálogo de `/catalogo` permite buscar por nombre, SKU, categoría o tienda. La búsqueda y el orden se conservan en la URL. El botón de bolsa en la cuadrícula abre la vista rápida.

Las 77 imágenes que faltaban se tomaron de la [vista previa de Raíces](https://centro-comercial-raices.para-la-cham-7856.chatgpt.site/) por SKU. Se conservaron las siete imágenes locales existentes. Son recursos ilustrativos de demostración. Al ejecutar `pnpm db:demo` se completan las rutas de imagen vacías en las fichas existentes.

Con la web y la API en ejecución, `pnpm exec playwright test tests/` comprueba la navegación, los filtros, la carga de imágenes, el carrito y la cotización de envío.

### Cotización por tienda en la demo

Desde el carrito, elige **Comprar esta tienda**, selecciona el destino y pulsa **Revisar total**. El municipio se filtra por departamento. Los destinos se guardan con los códigos de municipios y distritos de DIVIPOLA del DANE, incluido San Andrés. [Catálogo oficial](https://www.datos.gov.co/Mapas-Nacionales/DIVIPOLA-C-digos-municipios/gdxc-w37w)

`POST /shipping/quote` valida el destino y comprueba la tienda, las variantes, las existencias, los precios y los pesos. Lee el flete de la fila `id = 1` de `shipping_settings` y conserva el valor aplicado en la cotización. El seed de `ccraices_demo` carga $17.500 COP si aún no hay una tarifa. Para cambiarla antes de que exista el panel, actualiza `freight_cop` con el rol administrador de PostgreSQL. El rol de la API tiene permiso de lectura sobre la configuración.

Con la web y la API en ejecución, `pnpm test:shipping` prueba el carrito de dos tiendas, los selectores de destino y la cotización con la tarifa del servidor. Guarda cotizaciones de prueba en la base demo. Playwright intercepta las páginas externas para probar los enlaces sin depender de su disponibilidad.

### Confirmación del pedido de prueba

En el carrito, elige una tienda, completa el destino con una dirección ficticia y revisa el total. Confirma el resumen para ver el número del pedido y el total guardado. El carrito conserva los productos de las demás tiendas.

`POST /orders` requiere una cuenta de cliente. Recibe el identificador de la cotización, la dirección y la aceptación de las condiciones de la demo. Comprueba existencias, variantes, precios y tarifa de envío en una transacción que comparte un bloqueo por tienda con el pago simulado. Devuelve una cotización actualizada si cambian los importes y espera otra confirmación. Un reintento con la misma cuenta, cotización y dirección devuelve el mismo pedido.

En `ccraices_demo`, `orders` y `order_lines` guardan el pedido y sus piezas. `order_confirmations` vincula la cotización, la dirección y la versión de las condiciones aceptadas. El catálogo descuenta las reservas activas durante 30 minutos. La disponibilidad se recupera al vencer la reserva. El pedido queda pendiente de pago.

Desde el detalle en **Mis pedidos**, el titular puede cancelar una reserva activa pendiente de pago o con un pago rechazado. PostgreSQL guarda una sola cancelación por pedido y el catálogo devuelve las unidades a la disponibilidad. Si el pago ya fue aprobado, **Solicitar cancelación** abre una PQRS con el pedido asociado.

### Pago simulado por tienda

Abre el detalle del pedido desde **Mis pedidos** y elige un resultado en **Pago simulado**. Un rechazo mantiene la reserva activa y permite intentar una aprobación. Al simular el vencimiento, el pedido se cierra y se libera el stock. Una aprobación mantiene las unidades comprometidas en el catálogo demo. El estado se muestra en el detalle y en el historial.

`POST /orders/{id}/simulated-payment` comprueba la titularidad y el vencimiento en PostgreSQL. En `ccraices_demo`, guarda como máximo un registro por resultado y pedido. Aprobación y vencimiento son resultados finales excluyentes. Al repetir la solicitud se devuelve el estado vigente. El flujo usa datos de prueba y no conecta con una pasarela.

### Cuenta de cliente

En `/mi-cuenta` puedes registrarte con un correo de prueba, iniciar sesión y cerrar sesión. Una cuenta permite guardar el carrito desde el panel del carrito y recuperarlo al iniciar sesión desde otro navegador. La confirmación del pedido requiere una cuenta. Si inicias sesión desde el resumen, se conservan la dirección y la cotización durante ese paso.

En `/mis-pedidos` y `/mis-pedidos/{id}` cada cliente consulta sus pedidos, la dirección, los productos, el total y el vencimiento de la reserva. Las fichas muestran los datos guardados al confirmar. Los pedidos anteriores a las cuentas se conservan sin titular y quedan fuera del historial de clientes.

La configuración local guarda las cuentas y las sesiones en `ccraices_demo`. Las contraseñas se guardan con Argon2id y las sesiones vencen a los siete días. La demo todavía carece de verificación de correo y recuperación de contraseña.

### Atención al cliente y PQRS de prueba

En `/atencion-al-cliente` un visitante o cliente puede revisar su solicitud antes de radicarla. Las pestañas de radicación y consulta conservan el borrador mientras permanezcas en la página. Usa datos ficticios y guarda el radicado con el código privado del comprobante. Para consultar el estado necesitas ambos datos.

Con sesión activa puedes elegir un pedido propio. Si lo asocias a un reporte de producto, garantía o devolución, selecciona la línea de compra con su variante. Para un problema con un pago, elige el intento simulado por resultado, importe y fecha. Si no hay intentos registrados, puedes describir el problema con el pedido. En los demás motivos puedes indicar un producto, un pago o el pedido completo.

La API valida la titularidad del pedido y guarda la radicación en `ccraices_demo`. PostgreSQL comprueba que la línea o el intento de pago pertenezca al pedido asociado. La consulta solo devuelve el radicado, el estado y la fecha. Un reintento del mismo envío recupera su comprobante.

Al radicar se pueden adjuntar hasta dos PDF, JPG o PNG de hasta 2 MB cada uno. La solicitud y sus archivos se guardan en una sola transacción. El personal con sesión activa puede descargarlos desde el expediente en la central.

### Central interna de PQRS

Ejecuta `pnpm db:demo` para aplicar las migraciones y habilitar el acceso de la API. Crea una cuenta para el personal desde el entorno local e inicia sesión con la contraseña generada.

```sh
pnpm pqrs:staff persona@example.com "Nombre del personal"
```

En [la central local](http://127.0.0.1:3000/gestion.html) se puede buscar por radicado, ticket o asunto y combinar filtros por estado, tipo, prioridad y responsable. El expediente muestra el pedido asociado y registra cada actuación con su autor, fecha y motivo.

El flujo distingue revisión, respuesta registrada, resolución y cierre. La reapertura conserva el historial. La consulta pública muestra el estado actualizado y el equipo conserva el detalle de las actuaciones dentro de la central.

### Acceso con Google

Habilita **Google** en **Authentication → Sign-in method** del proyecto Firebase y agrega el dominio de la web en **Authorized domains**. Para desarrollo, autoriza el host local que uses para abrir Raíces. [Configuración oficial de Google en Firebase](https://firebase.google.com/docs/auth/web/google-signin)

En `apps/web/.env.local`, copia estos valores de la configuración pública de la app web de Firebase.

```env
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
```

En `.env.local` de la raíz, agrega `FIREBASE_PROJECT_ID` con el mismo ID y reinicia la web y la API. La API verifica los tokens de Firebase y acepta identidades de Google cuyo correo esté verificado. Las cuentas nuevas de Google guardan su identidad de Firebase y se crean sin contraseña en PostgreSQL. Si el correo ya se usa en Raíces, entra con tu contraseña y elige **Vincular Google** en **Mi cuenta**. [Validación de tokens de Firebase](https://firebase.google.com/docs/auth/admin/verify-id-tokens)

## Validación

```sh
pnpm build
pnpm typecheck
pnpm db:validate
pnpm playwright:install
```

Con las aplicaciones en marcha, ejecuta la prueba del worker en otra terminal desde la raíz:

```sh
pnpm --filter @ccraices/worker smoke
```

La prueba publica un trabajo en BullMQ, espera que el worker ejecute `SELECT 1` y verifica el resultado devuelto por Redis. Usa `smoke:deno` para ejecutar el cliente de la prueba con Deno.
