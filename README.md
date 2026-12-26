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

Desde el carrito, elige **Comprar esta tienda** y completa el departamento y el municipio de prueba. El origen de demostración es Cartago, Valle del Cauca. **Cotizar envío** abre la página de la transportadora en otra pestaña, sin enviarle el contenido del formulario. Confirma la cobertura allí e ingresa el flete manualmente. Al cambiar de tienda, cantidad, destino, transportadora o paquete hay que volver a cotizar.

`POST /shipping/quote` comprueba la tienda, las variantes, las existencias acumuladas por SKU, los precios y los pesos contra el catálogo publicado. Registra los datos de la cotización en `ccraices_demo.shipping_quotes` como `manual-demo`. El rol de aplicación solo tiene permiso de inserción sobre esa tabla en la base demo. Usa referencias ficticias y evita datos personales. La cotización no certifica una tarifa, reserva inventario ni crea un pedido o un pago.

Con la web y la API en ejecución, `pnpm test:shipping` prueba el carrito de dos tiendas, los pesos de dos bolsos `ruben-01`, la invalidación del flete y las validaciones del servidor. Guarda una cotización de prueba en la base demo. Playwright intercepta las páginas externas para probar los enlaces sin depender de su disponibilidad. Antes del despliegue hay que comprobar los destinos y la cobertura en los sitios reales.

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
