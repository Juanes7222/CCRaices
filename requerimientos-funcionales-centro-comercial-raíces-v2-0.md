## 18. Anexos operativos de referencia y registro de discrepancias (`ANX`)

**Trazabilidad documental:** Anexos A, B, C, D, E, F y G de la Guía Maestra V2.0.

---

### 18.1 `ANX-A` — Resumen del directorio y catálogo semilla (7 tiendas, 84 productos)

Los datos de evaluación corresponden al *seed* de la compilación del 23/12/2026. Son valores demostrativos no vinculantes para oferta real, stock certificado ni pesaje físico.

| Local | ID | Establecimiento | Categoría | Tema / color | Cantidad de SKU |
| :--- | :--- | :--- | :--- | :--- | :---: |
| 101 | `ruben` | Rubén y Cueros | Marroquinería | Chocolate y cobre (`#825034`) | 12 |
| 102 | `luis` | Los Zapatos de Luis | Calzado | Nogal y bronce (`#725033`) | 12 |
| 103 | `laura` | La Tienda de Laura | Regalos tejidos | Terracota y rosa envejecido (`#934f44`) | 12 |
| 104 | `dana` | La Tienda de Dana | Vestidos y moda | Vino y dorado envejecido (`#743a42`) | 12 |
| 105 | `rosa` | La Tienda de Rosa | Tejidos y hogar | Oliva y ocre (`#68613d`) | 12 |
| 106 | `juan` | Bordados de Juan | Bordados | Tabaco y azul petróleo (`#48605b`) | 12 |
| 107 | `camilo` | Estampados de Camilo | Estampados | Grafito y cobre (`#68504a`) | 12 |

* **Regla de activos:** Cada tienda conserva fachada propia (`imagenes/fachadas/{id}.webp`), galería de 3 imágenes de proceso (`imagenes/media/{id}-1..3.webp`) y 12 imágenes individuales de producto (`imagenes/productos/{id}-01..12.webp`).
* **Referencia completa:** El detalle íntegro de precios COP de evaluación, stock demo, pesos netos y empacados en `kg`, variantes, colores visuales y textos descriptivos de las 84 referencias se mantiene en el **Anexo A** de la Guía Maestra V2.0.

---

### 18.2 `ANX-B` — Referencia de campos de expediente, contrato, producto y proyección pública

El sistema debe respetar exactamente los grupos de campos definidos en el **Anexo B** de la Guía Maestra V2.0:

* **Datos personales del proveedor / representante.**
* **Datos de empresa / establecimiento.**
* **Información comercial.**
* **Términos obligatorios de contrato.**
* **Propuesta y ficha de producto** (incluyendo peso neto `weight_kg`, peso empacado `packed_weight_kg`, verificación, dimensiones y fuente).
* **Datos de cuenta bancaria** (cifrados y enmascarados en lectura autorizada).
* **Proyección pública permitida:** Ningún campo privado (como comisiones, costos, cuentas bancarias, documentos internos o notas administrativas) puede exponerse en el catálogo público.

---

### 18.3 `ANX-C` — Catálogo de solicitudes (`SOL-01` a `SOL-25`), categorías y permisos de empleados

* **25 tipos de solicitud:** Desde `SOL-01` (Postulación de nuevo producto) hasta `SOL-25` (Otras solicitudes), clasificados en las **13 categorías generales** (`CLI`, `PQR`, `PRO`, `COM`, `ECO`, `LOG`, `TEC`, `ADM`, `PUB`, `SEG`, `EMP`, `JUR`, `OTR`).
* **9 categorías críticas que exigen autorización administrativa:** `ADM`, `COM`, `ECO`, `JUR`, `LOG`, `PRO`, `PUB`, `SEG` y `TEC`.
* **11 permisos granulares para empleados (vacíos por defecto):** `read`, `create`, `attach`, `comment`, `respond`, `assign`, `advance`, `report`, `providers`, `customers` y `orders`.
* **Máquina de estados:** Respeta las transiciones base del **Anexo C** e incorpora las rutas ampliadas (*Escalada*, *En espera interna*, *Devuelta para corrección*, *Cancelada* y *Programada*) con motivo, actor, fecha y evidencia.

---

### 18.4 `ANX-D` — Inventario audiovisual y mapa de destinos

* **Activos audiovisuales:** 100 archivos `MP4` (`H.264`) del paquete histórico (presentaciones institucionales y de las 7 tiendas, más transiciones en variantes horizontal y `_movil` vertical). Deben cotejarse contra la compilación del 23/12/2026 antes de cada despliegue.
* **Destinos comerciales:** 27 destinos mapeados (`home`, `stores`, `catalog`, `detail`, `cart`, `checkout`, `orders`, `favorites`, `contact`, `about`, `support`, `b2b`, `account`, `admin`, las 7 tiendas, `historias`, `directorio`, `store-intro`, `store-story`, `fachadas`, `store-catalog`).
* **Destinos del portal privado:** 31 secciones mapeadas a sus clips institucionales correspondientes (`proveedor-inicio`, `proveedor-expediente`, `proveedor-contrato`, `proveedor-documentos`, `proveedor-portafolio`, `proveedor-solicitudes`, `proveedor-pedidos`, `proveedor-ventas`, `proveedor-liquidaciones`, `proveedor-banco`, `proveedor-notificaciones`, `proveedor-seguridad`, `proveedor-admin`).

---

### 18.5 `ANX-E` y `ANX-F` — Referencias visuales y plantilla contractual íntegra

* **Referencias visuales (`Anexo E`):** Las capturas móviles incluidas en la Guía Maestra corresponden a una entrega previa (13–17 de diciembre) y sirven como guía de composición, no como certificación final; la validación visual definitiva debe realizarse contra la compilación del 23/12/2026.
* **Modelo contractual (`Anexo F`):** El documento íntegro consta de **28 cláusulas**, constancia de firma con variables dinámicas (`{{...}}`) y marcadores de borrador (`X` / líneas), **Anexo de control logístico por pedido**, **Anexo comercial y económico**, **Anexo de garantías, devoluciones y atención**, **Formato de otrosí (no suscrito)** y referencias normativas. Permanece etiquetado como plantilla preliminar sujeta a revisión jurídica colombiana antes de cualquier suscripción real.

---

### 18.6 Registro de discrepancias y aclaraciones pendientes antes de desarrollo

Se documentan los siguientes puntos detectados durante la elaboración de esta especificación para que los Administradores 1 y 2 definan una decisión oficial sin suposiciones del equipo desarrollador:

| ID | Tema / ubicación en la Guía Maestra V2.0 | Discrepancia o vacío detectado | Acción requerida |
| :--- | :--- | :--- | :--- |
| `DISC-01` | Etiqueta del botón de portada (Cap. 3.1 vs. Cap. 4 y Anexo E) | En el Cap. 3.1 aparece como «Vivir la experiencia», mientras que en el Cap. 4 y en la captura del Anexo E figura como «Vivamos la experiencia». | Confirmar la etiqueta definitiva conforme al código de referencia del 23/12/2026. |
| `DISC-02` | Conteo de productos en portal proveedor (Anexo E vs. Anexo A) | La captura de referencia del portal privado en el Anexo E muestra `13` productos registrados, mientras que el Anexo A especifica exactamente `12` productos por tienda (`84` en total). | Verificar si existía un producto de prueba adicional en la captura o si el seed oficial es estrictamente de 12 SKU por tienda. |
| `DISC-03` | Enlace automatizado de solicitudes `SOL` (Cap. 13 vs. Anexo C) | El Cap. 13 indica enlazar expresamente `SOL-02`, `03`, `04`, `12`, `13` y `22` al sistema de proveedor, mientras que el Anexo C lista 25 tipos (`SOL-01` a `SOL-25`). | Definir formalmente qué códigos `SOL` restantes tendrán flujo automatizado en portal y cuáles operarán como actuación interna en la central. |
| `DISC-04` | Reglas y plazos legales configurables (Cap. 12, 18 y Anexo F) | La guía prohíbe inventar plazos de SLA, porcentajes de comisión, vigencia contractual o días de respuesta fuera de lo previsto por ley. | Aprobación jurídica y financiera previa con tablas paramétricas oficiales antes de salir de modo demostración. |
| `DISC-05` | Reglas de transición para reinicio de página (Cap. 3.1) | Se indica que el comportamiento de reinicio de página de referencia se conserva o se modifica solo con aprobación. | Confirmar si el usuario que recarga la página vuelve a ver la secuencia de entrada o conserva su aceptación de políticas en la sesión. |

---

### 18.7 Control de cambios del documento de requerimientos

| Versión | Fecha | Descripción | Responsable |
| :--- | :--- | :--- | :--- |
| `1.0` (RF) | 2026-12-24 | Redacción integral por secciones (1 a 18, incluyendo `16B` de Requisitos No Funcionales) a partir de la Guía Maestra V2.0 de Centro Comercial Raíces. | Especificación colaborativa |