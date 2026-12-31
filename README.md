# Centro Comercial Raíces

Monorepo TypeScript con Next.js para la tienda y el panel interno, NestJS para la API y el worker, y Prisma para PostgreSQL.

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

Compose arranca PostgreSQL en `127.0.0.1:5432` y Redis en `127.0.0.1:6379`. `pnpm dev` arranca la web, el panel, la API y el worker. `pnpm dev:deno` arranca esas aplicaciones con Deno 2.9.10. El modo local de Next.js con Deno usa permisos completos y opciones de compatibilidad con Node.js.

- Web en [localhost:3000](http://localhost:3000).
- Panel interno en [localhost:3002](http://localhost:3002).
- Liveness de la API en [127.0.0.1:3001/health](http://127.0.0.1:3001/health).
- Readiness de la API en [127.0.0.1:3001/health/ready](http://127.0.0.1:3001/health/ready). Ejecuta `SELECT 1` en PostgreSQL y `PING` en Redis. Devuelve HTTP 503 si falla alguna conexión.
- Catálogo público en [127.0.0.1:3001/catalog](http://127.0.0.1:3001/catalog). Devuelve las tiendas y fichas publicadas con el stock disponible. El servidor de Next.js consulta este endpoint al cargar la portada. Si la API escucha en otro origen, configura `CATALOG_API_URL` en `apps/web/.env.local`.

`docker compose stop` detiene los servicios y conserva sus volúmenes.

## Infraestructura local

- Las imágenes oficiales se fijan por digest para reproducir el entorno. Los puertos se publican en `127.0.0.1` y los contenedores reciben credenciales mediante secretos de Compose. [Imágenes reproducibles](https://docs.docker.com/build/building/best-practices/#pin-base-image-versions) · [Publicación de puertos](https://docs.docker.com/engine/network/port-publishing/) · [Secretos de Compose](https://docs.docker.com/compose/how-tos/use-secrets/)
- La API y el worker usan `ccraices_app`, un rol de PostgreSQL sin privilegios administrativos. Prisma usa una credencial separada para la CLI local. Redis exige autenticación y limita el acceso de la aplicación a las claves y canales de BullMQ. [Atributos de roles en PostgreSQL](https://www.postgresql.org/docs/18/role-attributes.html) · [ACL de Redis](https://redis.io/docs/latest/operate/oss_and_stack/management/security/acl/)
- Los servicios tienen volúmenes nombrados y logs con rotación. Redis usa persistencia AOF y la política `noeviction` para conservar los trabajos de BullMQ. [Logs de Docker](https://docs.docker.com/engine/logging/configure/) · [Configuración de Redis para BullMQ](https://docs.bullmq.io/guide/going-to-production)

## Archivos e imágenes en desarrollo

`pnpm dev:infra` inicia también ClamAV en `127.0.0.1:3310`. El contenedor conserva las firmas en un volumen y las actualiza con FreshClam. Mantén el puerto de ClamD en la interfaz local. Si el servicio está iniciando, revisa `docker compose ps clamav` y `docker compose logs --tail 25 clamav`. La API rechaza nuevas cargas si no recibe una respuesta limpia del antivirus. Los formularios sin archivos siguen disponibles.

Las portadas de tienda y las fotos de productos comparten el selector en `apps/web/src/app/media`, los límites en `packages/shared/photo.json` y el procesamiento en `apps/api/src/uploads`. La API admite JPG, PNG o WebP estáticos de hasta 4 MB y 24 megapíxeles. Tras el análisis, Sharp corrige la orientación y genera WebP sin los metadatos del original. Los productos tienen una versión de hasta 1600 px y una miniatura de hasta 560 px. La foto del borrador requiere una sesión autorizada. La ruta pública sirve únicamente fotos vinculadas a una versión publicada de una tienda visible.

Los adjuntos nuevos de PQRS pasan por el mismo antivirus, pero conservan su formato original como evidencia. El escaneo no es retroactivo.

## Esquema de PostgreSQL

Con PostgreSQL local en marcha, aplica las migraciones y carga los catálogos de referencia desde la raíz.

```sh
pnpm db:migrate
pnpm db:seed:reference
```

El esquema de Prisma está dividido por dominio en `packages/database/prisma`. La primera migración define tiendas, fichas versionadas, variantes, inventario por SKU, carritos y pedidos de una sola tienda. PostgreSQL comprueba cantidades, importes y pesos, permite una sola versión publicada por SKU e impide cambiar las líneas de pedido después de guardarlas. El rol local de aplicación tiene acceso a la vista de catálogo publicada y la vista solo selecciona los campos que expone.

Las migraciones cargan los nombres y categorías oficiales de los 25 códigos SOL del Anexo C, incluidas las nueve categorías que requieren autorización administrativa. El seed de referencia carga las 11 definiciones de permisos del anexo.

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

Desde el carrito, elige **Comprar esta tienda**, completa el destino y los datos del paquete que pida la transportadora y abre **Cotizar envío**. Ingresa el valor obtenido en pesos colombianos y la referencia de la transportadora si está disponible. Pulsa **Revisar total** para ver el subtotal, el envío y el total. Los destinos usan los códigos de municipios y distritos de DIVIPOLA del DANE, incluido San Andrés. [Catálogo oficial](https://www.datos.gov.co/Mapas-Nacionales/DIVIPOLA-C-digos-municipios/gdxc-w37w)

`POST /shipping/quote` valida el importe ingresado y comprueba la dirección, la tienda, las variantes, las existencias, los precios y los pesos. Guarda el importe y la referencia opcional junto con los datos del envío. El importe se registra como ingreso manual de demostración. Si cambian la dirección, la transportadora, los datos del paquete o los productos del envío, vuelve a cotizar.

Con la web y la API en ejecución, `pnpm test:shipping` prueba el carrito de dos tiendas, la cotización manual y su invalidación. Guarda cotizaciones de prueba en la base demo. Playwright intercepta las páginas externas para probar los enlaces sin depender de su disponibilidad.

### Confirmación del pedido de prueba

En el carrito, elige una tienda, completa el destino con una dirección ficticia y revisa el total. Confirma el resumen para ver el número del pedido y el total guardado. El carrito conserva los productos de las demás tiendas.

`POST /orders` requiere una cuenta de cliente. Recibe el identificador de la cotización, la dirección y la aceptación de las condiciones de la demo. Comprueba la vigencia, la dirección, las existencias, las variantes, los precios y los pesos en una transacción que comparte un bloqueo por tienda con el pago simulado. Si cambia la dirección o algún dato cotizado del catálogo, o si pasan 30 minutos, pide volver a cotizar. Un reintento con la misma cuenta, cotización y dirección devuelve el mismo pedido.

En `ccraices_demo`, `orders` y `order_lines` guardan el pedido y sus piezas. `order_confirmations` vincula la cotización, la dirección y la versión de las condiciones aceptadas. El catálogo descuenta las reservas activas durante 30 minutos. La disponibilidad se recupera al vencer la reserva. El pedido queda pendiente de pago.

Desde el detalle en **Mis pedidos**, el titular puede cancelar una reserva activa pendiente de pago o con un pago rechazado. PostgreSQL guarda una sola cancelación por pedido y el catálogo devuelve las unidades a la disponibilidad. Si el pago ya fue aprobado, **Solicitar cancelación** abre una PQRS con el pedido asociado.

### Pago simulado por tienda

Abre el detalle del pedido desde **Mis pedidos** y elige un resultado en **Pago simulado**. Un rechazo mantiene la reserva activa y permite intentar una aprobación. Al simular el vencimiento, el pedido se cierra y se libera el stock. Una aprobación mantiene las unidades comprometidas en el catálogo demo. El estado se muestra en el detalle y en el historial.

`POST /orders/{id}/simulated-payment` comprueba la titularidad y el vencimiento en PostgreSQL. En `ccraices_demo`, guarda como máximo un registro por resultado y pedido. Aprobación y vencimiento son resultados finales excluyentes. Al repetir la solicitud se devuelve el estado vigente. El flujo usa datos de prueba y no conecta con una pasarela.

### Postulación de negocios y acceso de proveedores

En el [registro de proveedor](http://localhost:3000/proveedores/registro?modo=postulacion) puedes guardar por secciones los datos de contacto, ubicación, operación y oferta inicial. Antes de radicar, revisa el borrador completo. Después podrás consultar el expediente enviado, el radicado y la decisión desde tu cuenta. Si recibes observaciones, puedes corregir los datos y radicar otra postulación. El expediente anterior se conserva.

La aprobación preliminar habilita **Mis documentos** en la postulación. En el entorno demo, usa archivos ficticios para cargar identificación, RUT y Cámara de Comercio si aplica. Se admiten PDF, JPG y PNG de hasta 2 MB. Los archivos pasan por ClamAV y solo la cuenta titular y el personal autorizado pueden abrirlos o descargarlos.

Después de validar los documentos obligatorios, el equipo puede indicar un código de local libre en **Alta de proveedor**. El panel crea la tienda en borrador y asigna al postulante como titular en la misma operación. El titular puede configurar su negocio y guardar productos en borrador desde el portal. Una nueva solicitud de alta para ese expediente devuelve la tienda creada.

En **Contrato del proveedor**, el equipo prepara un borrador versionado del Anexo F de la Guía Maestra. Tras revisar los documentos obligatorios puede devolver el borrador para corrección o habilitar su aceptación. El titular abre **Consultar mi contrato** desde su postulación y confirma su conformidad con esa versión de demostración. El equipo registra después la formalización de prueba, con una referencia interna. La firma definitiva queda pendiente de aprobación jurídica.

En **Activación de tienda**, el equipo revisa la ficha y activa la tienda en una acción aparte. La API exige una versión formalizada en el expediente, guarda qué versión habilitó la activación y registra quién activó la tienda y cuándo. Los productos en borrador conservan su estado.

El equipo de Raíces abre [Postulaciones](http://localhost:3002/postulaciones) desde el panel interno. La bandeja separa pendientes, aprobadas y rechazadas. El expediente muestra los datos enviados por la persona postulante. Al aprobar preliminarmente o rechazar, la persona revisora registra un motivo que se verá en el portal. Un rechazo permite corregir y volver a presentar el negocio.

En **Aprobadas**, la bandeja indica qué expedientes tienen documentos por revisar. Al pulsar sobre un archivo, se abre una vista previa dentro del expediente con las opciones de revisión disponibles para el equipo autorizado. **Descargar** queda disponible si se necesita una copia. El equipo puede validar el archivo o pedir una corrección con motivo. El proveedor puede volver a subir los archivos que requieren corrección y ambas cuentas conservan acceso privado al historial.

`pnpm db:demo` aplica la migración y actualiza los permisos del rol de base de datos usado por el panel.

### Prueba de la primera venta de una tienda

Con la web, la API, el panel y la infraestructura de desarrollo en marcha, ejecuta `pnpm test:supplier-journey`. Usa `ccraices_demo` para la API y el catálogo, y la URL administrativa local `PRISMA_DATABASE_URL` generada por `pnpm dev:setup`. ClamAV debe estar listo para revisar los documentos ficticios.

Playwright crea tres cuentas de prueba en sesiones separadas. Prepara la vinculación de Google del proveedor y la sesión interna del equipo en la base demo, de modo que el recorrido no requiere credenciales de Google. Los tres roles recorren la postulación, la revisión de documentos y contrato, la aceptación, la formalización de prueba, la activación, la publicación del primer producto, la compra con pago simulado y el despacho con guía.

Al terminar, la prueba retira la tienda de prueba del catálogo y revoca las sesiones y el rol interno de la ejecución. La base demo conserva los registros ficticios para inspección. Si falla, Playwright guarda la traza en `test-results/`.

### App del panel interno

`apps/admin` se ejecuta por separado con `pnpm --filter @ccraices/admin dev`. Copia `apps/admin/.env.example` a `apps/admin/.env.local` y completa la configuración pública de Firebase con el mismo proyecto que valida la API. `ADMIN_API_URL` apunta a la API desde el servidor del panel. El acceso requiere una cuenta Raíces ya vinculada con Google y autorizada como creador. En local, el operador puede conceder ese rol con `pnpm supplier:creator correo@example.com`.

Para publicar en `admin.ccraices.com`, configura DNS y HTTPS hacia el servidor de `@ccraices/admin`. El proxy debe conservar el host público y el protocolo HTTPS y enviar el tráfico al proceso del panel, cuyo puerto local es 3002. Agrega `admin.ccraices.com` a los dominios autorizados de Firebase Authentication y configura las variables de Firebase antes de compilar. Usa `ADMIN_API_URL` para la conexión a la API y `ADMIN_STOREFRONT_URL` para los enlaces a expedientes de la web. Aplica las migraciones antes de desplegar. Los flujos internos actuales usan `ccraices_demo`.

### Central de solicitudes

La [central del panel](http://127.0.0.1:3002/central) reúne PQRS, postulaciones y solicitudes de catálogo radicadas. Busca por radicado, ticket, asunto, negocio o responsable, y filtra por origen, estado y seguimiento. La bandeja consulta los registros originales y permite abrir sus expedientes con los accesos vigentes de cada área. Los borradores privados de catálogo quedan en el portal del proveedor.

Para incluir PQRS en la bandeja de una cuenta del panel, el operador de la base demo vincula una cuenta activa de atención con una cuenta autorizada del panel con permiso de consulta de PQRS. Desde la central se usa la misma asignación de responsable y el mismo historial de actuaciones que en `/gestion.html`.

```sh
pnpm pqrs:staff --link correo-pqrs@example.com correo-panel@example.com
pnpm pqrs:staff --unlink correo-pqrs@example.com
```

Con la web, la API y el panel en marcha, `pnpm test:internal-inbox` prueba la bandeja con expedientes ficticios y comprueba que el acceso a PQRS se retire al desactivar la cuenta vinculada.

**Gestionar** permite asignar o retirar un responsable, escalar o desescalar y registrar o retirar un vencimiento. Los responsables de postulaciones y catálogo son miembros activos de **Equipo** con acceso al módulo. En PQRS se elige entre el personal activo de atención que conserva acceso. Cada actuación registra el motivo, el colaborador, la fecha y los valores anterior y nuevo.

El vencimiento se ingresa en hora de Bogotá. La bandeja muestra **Por vencer** durante las 24 horas previas y **Vencido** desde la hora fijada. Las alertas se calculan al consultar la central y se desactivan cuando el expediente alcanza su estado final. Las fechas y el historial siguen visibles. `pnpm test:internal-cases` verifica las actuaciones, los filtros y los permisos con expedientes ficticios.

**Notificaciones** muestra a cada responsable las nuevas asignaciones y los escalamientos de sus expedientes. Durante las últimas 24 horas del plazo aparece un aviso para el responsable vigente, también para los expedientes que ya tenían un plazo fijado. El contador se actualiza cada 30 segundos mientras el panel está visible. Cada aviso abre el expediente en la central y se puede marcar como leído. La consulta y el marcado verifican los permisos vigentes del módulo y, en PQRS, el vínculo activo con Atención. Los avisos se entregan dentro del panel.

### Radicación interna del Anexo C

Desde **Central → Radicar solicitud interna**, el personal autorizado selecciona un código SOL, identifica al solicitante, describe el caso y revisa los datos antes de confirmar. Puede adjuntar hasta dos evidencias privadas en PDF, JPG o PNG de 2 MB cada una. La radicación genera un radicado y un ticket y registra en el historial al operador real. El expediente entra en la bandeja como **Solicitud interna** y admite asignación, escalamiento y vencimientos con sus permisos habituales.

A1 y A2 pueden consultar, radicar y adjuntar. En **Equipo**, los empleados reciben permisos independientes de consulta, radicación y carga de evidencias. La consulta da acceso a las evidencias guardadas. Las solicitudes de categoría crítica ingresan como **Pendiente de autorización**. Solo A1 o A2 pueden aprobarlas o rechazarlas con motivo desde el expediente. La decisión se registra una sola vez en el historial con autor, rol y fecha. Si se aprueba, el trámite queda pendiente de ejecución.

Con el panel, la API y la base demo en ejecución, `pnpm test:internal-filing` verifica la radicación, el reintento, el historial y el acceso a las evidencias.

Una solicitud aprobada se puede **Programar**, luego **Registrar ejecución** y finalmente **Verificar ejecución**. Se puede reprogramar antes de registrar la ejecución. La fecha programada se ingresa en hora de Bogotá. A1 y A2 tienen acceso a los tres pasos, y **Equipo** permite delegarlos por separado. Cada actuación guarda el motivo, el estado anterior y el nuevo, el autor, su rol y la fecha. Con permiso de adjuntar, admite hasta dos evidencias privadas que se consultan desde el historial de esa actuación. El registro de ejecución documenta el trabajo realizado en el módulo o canal correspondiente.

### Equipo y permisos de la central

El operador de la base demo asigna A1 o A2 a cuentas Raíces ya vinculadas con Google. Cada asignación queda registrada con su motivo.

```sh
pnpm internal:admin operacion@example.com a1 "Responsable de operación"
pnpm internal:admin tecnologia@example.com a2 "Responsable de tecnología"
pnpm internal:admin operacion@example.com suspend "Fin de la asignación"
```

| Rol | Acceso en la central |
| --- | --- |
| A1 | Gestiona empleados y opera postulaciones, documentos, contratos de prueba, catálogo y PQRS. |
| A2 | Gestiona empleados, consulta postulaciones, documentos y contratos, revisa y publica solicitudes de catálogo y opera PQRS. La decisión de reapertura corresponde a A1 o a personal autorizado. |
| Empleado | Entra con su cuenta Raíces. A1 o A2 lo da de alta sin permisos y delega acciones desde **Equipo**. El alta y la activación de tiendas y la formalización de prueba se reservan a A1. |

Las acciones requieren consulta del módulo. Documentos y contratos requieren además consulta de postulaciones. PQRS conserva su cuenta de atención vinculada y catálogo conserva su acceso de Raíces en la web. Los permisos se comprueban también en esos expedientes y en sus operaciones de API. Para las cuentas gestionadas, la asignación del panel prevalece sobre el acceso anterior de creador. Las cuentas de creador sin asignación explícita conservan el acceso previo al panel.

Al guardar una revocación o suspensión, la siguiente solicitud usa los permisos vigentes aunque la sesión siga abierta. **Equipo** muestra quién guardó el cambio, cuándo, con qué motivo y qué permisos quedaron asignados. `pnpm test:internal-permissions` verifica el alta, la delegación y la revocación con las mismas sesiones.

### Equipo de tienda

El dueño o el creador vinculado gestiona el [equipo de su tienda](http://localhost:3000/proveedores/equipo). La API identifica el local a partir de la cuenta que inició sesión.

1. Escribe el correo exacto de una cuenta de Raíces con Google vinculado. Confirma el nombre y el correo que devuelve la aplicación. La comprobación sirve para una invitación durante diez minutos.
2. Elige un perfil inicial (Catálogo, Bodega, Comercial o Revisión) o marca los permisos uno a uno. Revisa el resumen antes de invitar. El permiso de pedidos incluye direcciones de entrega.
3. La persona recibe la invitación en [Mi cuenta](http://localhost:3000/mi-cuenta) y en el portal de proveedores. Tiene siete días para aceptarla o rechazarla. Solo obtiene acceso cuando acepta. Cada cuenta admite una única vinculación activa o invitación vigente. Las invitaciones son internas y no se envían correos.

Desde **Equipo** puedes cancelar invitaciones, editar permisos o retirar el acceso. Los cambios se aplican en la siguiente operación incluso con la sesión abierta. Solo el creador puede asignar el rol de dueño a un integrante que ya aceptó.

Para preparar datos locales, el comando de invitación concede pedidos y solicitudes al aceptar. El de revocación cancela la invitación o retira el acceso.

```sh
pnpm supplier:invite ruben proveedora@example.com
pnpm supplier:revoke ruben proveedora@example.com
```

Las solicitudes antiguas que hacían referencia a tiendas existentes se conservan como histórico. No se procesan como postulaciones ni conceden permisos.

El [portal de proveedores](http://localhost:3000/proveedores) muestra el inventario y, según los permisos de cada integrante, los pedidos pendientes y las solicitudes recientes de la tienda vinculada.

En **Pedidos** aparecen los pedidos de la tienda asignada con pago de prueba aprobado. Registra la preparación y cuándo el pedido está listo. Al entregarlo a la transportadora elegida durante la compra, registra el número de guía y un enlace HTTPS de esa transportadora. El titular del pedido ve los movimientos y la guía en **Mis pedidos**.

Después de registrar el despacho, abre **Costo y soportes del envío** para guardar el costo efectivo en COP, el comprobante de la transportadora y la evidencia de entrega. Puedes agregar los datos por separado a un pedido ya despachado. Los archivos admiten PDF, JPG o PNG de hasta 2 MB y se revisan con ClamAV. El costo efectivo se guarda por separado del flete confirmado por el cliente. El titular de la tienda y el personal con permiso de pedidos pueden consultar y descargar estos registros desde el detalle del pedido.

Mientras el pedido esté despachado, **Registrar novedad** publica un mensaje fechado que el cliente puede consultar en **Mis pedidos**. Cuando el pedido llega, guarda la evidencia y pulsa **Marcar como entregado**. El listado del proveedor permite filtrar por **Entregados**. El cliente ve el estado final y conserva el historial de novedades y la guía en el detalle. La evidencia se consulta desde el portal de proveedores.

En **Mi cuenta → Notificaciones**, el titular del pedido ve un aviso por cada despacho, novedad y entrega registrada. Cada aviso abre el pedido correspondiente y se puede marcar como leído. La bandeja incluye los eventos que ya estaban en el historial y muestra el número de avisos sin leer en **Mi cuenta**.

En el detalle de un pedido **Entregado**, abre **Devoluciones → Solicitar devolución**, elige el producto, explica el motivo y adjunta evidencia si la tienes. La solicitud se radica como **Devolución** en la central de PQRS. En el mismo detalle de **Mis pedidos** se muestran el radicado, el estado y la última respuesta publicada por Atención. Los adjuntos admiten hasta dos archivos PDF, JPG o PNG de 2 MB cada uno.

En el expediente de una devolución vinculada a un pedido, el personal con permiso **Aprobar o rechazar devoluciones** puede publicar la decisión con el motivo desde la central de PQRS o desde `/gestion.html`. El expediente conserva la decisión, el motivo, la fecha y quién la registró. El cliente recibe un aviso en **Mi cuenta → Notificaciones** que abre **Devoluciones** en el detalle del pedido.

Después de aprobar una devolución, Atención puede elegir **Registrar recepción** en el expediente cuando llegue el producto. Luego puede elegir **Confirmar reembolso** y adjuntar el comprobante del reembolso realizado (PDF, JPG o PNG de hasta 2 MB). El titular del pedido consulta las fechas de recepción y de reembolso en **Mis pedidos → Devoluciones** y puede descargar el comprobante.

### Catálogo de proveedores

En [Productos](http://localhost:3000/proveedores/tienda) puedes buscar por nombre, categoría o SKU y filtrar el inventario. Abre un producto para consultar la ficha, el precio y las existencias. El portal separa las acciones que puedes guardar de inmediato de las que debes enviar a revisión.

Cada tienda tiene su propia lista de categorías. Al crear o editar una ficha, selecciona una categoría o usa **Crear categoría**. La opción queda guardada para la tienda en cuanto confirmas y puedes reutilizarla aunque no termines el producto. Los permisos para crear productos, editar fichas completas o proponer cambios permiten añadir categorías. El cambio de categoría de un producto publicado requiere edición de ficha o revisión de una solicitud.

| Acceso | Alcance |
| --- | --- |
| Creador de catálogo | Gestiona el catálogo de todas las tiendas y administra el equipo del local al que está vinculado. |
| Dueño de tienda | Gestiona el equipo, el catálogo y los pedidos de su local. Decide sobre solicitudes ajenas. |
| Colaborador con edición directa | Puede recibir permisos independientes para alta, ficha y categoría, precio, inventario o retiro. La edición de nombre y descripción se puede delegar por separado. |
| Revisor o publicador | Decide sobre solicitudes ajenas o publica las que ya tienen aprobación. Ninguno de estos permisos implica edición directa. |
| Colaborador | Consulta el catálogo de su tienda. Los permisos para solicitar cambios y gestionar pedidos se asignan por separado. |

Los permisos se comprueban de nuevo al guardar. Si la persona adquiere permiso directo, puede aplicar un borrador propio o un cambio propio pendiente desde el portal. Queda registro de la acción sin generar una aprobación. Los permisos de edición y propiedad dejan de ser efectivos al revocar la vinculación. Una invitación posterior requiere delegarlos de nuevo.

**Añadir producto** guarda la ficha, las condiciones de venta y los datos de envío por pasos. En la revisión puedes corregir una sección antes de publicar o enviar a revisión según tus permisos. Desde **Solicitudes** puedes retomar tus borradores, filtrar por estado y consultar el radicado, el comparativo y la decisión.

El equipo puede revisar, aprobar, rechazar y publicar en [Revisión de catálogo](http://localhost:3000/administracion/catalogo) desde el menú del portal. La bandeja muestra los totales por estado y permite filtrar por tienda si la cuenta tiene acceso a varias. La aprobación y la publicación se registran por separado. La publicación comprueba que la versión de origen siga vigente. Los retiros archivan la versión anterior y conservan el historial de pedidos.

Los cambios directos crean una versión pública y dejan registro de la cuenta que los aplicó.

`pnpm db:demo` configura una conexión local con privilegios limitados para la API del panel. Un administrador de la base local habilita inicialmente al creador con `pnpm supplier:creator correo@example.com`. Las operaciones del panel se realizan con la sesión normal de Raíces. La terminal también conserva herramientas para operar sobre la base de demostración.

```sh
pnpm supplier:catalog
pnpm supplier:catalog show ID
pnpm supplier:catalog approve ID
pnpm supplier:catalog decline ID "Motivo de la decisión"
pnpm supplier:catalog publish ID
```

### Cuenta de cliente

En `/mi-cuenta` puedes registrarte con un correo de prueba, iniciar sesión y cerrar sesión. Una cuenta permite guardar el carrito desde el panel del carrito y recuperarlo al iniciar sesión desde otro navegador. La confirmación del pedido requiere una cuenta. Si inicias sesión desde el resumen, se conservan la dirección y la cotización durante ese paso.

En `/mis-pedidos` y `/mis-pedidos/{id}` cada cliente consulta sus pedidos, la dirección, los productos, el total y el vencimiento de la reserva. Las fichas muestran los datos guardados al confirmar. Los pedidos anteriores a las cuentas se conservan sin titular y quedan fuera del historial de clientes.

La configuración local guarda las cuentas y las sesiones en `ccraices_demo`. Las contraseñas se guardan con Argon2id y las sesiones vencen a los siete días. La demo todavía carece de verificación de correo y recuperación de contraseña.

### Atención al cliente y PQRS de prueba

En `/atencion-al-cliente` un visitante o cliente puede revisar su solicitud antes de radicarla. Las pestañas de radicación y consulta conservan el borrador mientras permanezcas en la página. Usa datos ficticios y guarda el radicado con el código privado del comprobante. Para consultar el estado necesitas ambos datos.

Con sesión activa puedes elegir un pedido propio. Si lo asocias a un reporte de producto, garantía o devolución, selecciona la línea de compra con su variante. Para un problema con un pago, elige el intento simulado por resultado, importe y fecha. Si no hay intentos registrados, puedes describir el problema con el pedido. En los demás motivos puedes indicar un producto, un pago o el pedido completo.

La API valida la titularidad del pedido y guarda la radicación en `ccraices_demo`. PostgreSQL comprueba que la línea o el intento de pago pertenezca al pedido asociado. La consulta solo devuelve el radicado, el estado y la fecha. Un reintento del mismo envío recupera su comprobante.

Al radicar se pueden adjuntar hasta dos PDF, JPG o PNG de hasta 2 MB cada uno. La solicitud y sus archivos se guardan en una sola transacción. El personal autorizado de Atención puede abrirlos en el navegador o descargarlos desde el expediente.

### Central interna de PQRS

Ejecuta `pnpm db:demo` para aplicar las migraciones y habilitar el acceso de la API. Crea una cuenta para el personal desde el entorno local e inicia sesión con la contraseña generada.

```sh
pnpm pqrs:staff persona@example.com "Nombre del personal"
```

En [la central local](http://127.0.0.1:3000/gestion.html) se puede buscar por radicado, ticket o asunto y combinar filtros por estado, tipo, prioridad y responsable. El expediente muestra el pedido asociado y registra cada actuación con su autor, fecha y motivo.

El flujo distingue revisión, respuesta registrada, resolución y cierre. La reapertura conserva el historial. La consulta pública muestra el estado actualizado y el equipo conserva el detalle de las actuaciones dentro de la central.

### Acceso con Google

Habilita **Google** en **Authentication → Sign-in method** del proyecto Firebase y agrega el dominio de la web en **Authorized domains**. Para el acceso con Google en desarrollo, abre [localhost:3000](http://localhost:3000) y autoriza `localhost`. Firebase trata `127.0.0.1` como un host distinto. [Dominios autorizados en Firebase](https://firebase.google.com/docs/auth/faq-and-troubleshooting)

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
