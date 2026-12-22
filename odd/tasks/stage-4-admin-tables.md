# Stage 4 — Admin tables (Productos y Categorías)

Rediseño de las vistas de administración: de tarjetas apiladas a tablas compactas, con modal para crear categorías, en una sola pasada de dos unidades disjuntas (productos / categorías). Mobile-first, misma estética existente.

## Specs

S1. Cabecera de Productos: se mantiene el título "Productos" y el botón oscuro "Cargar producto" arriba a la derecha.

S2. Filtros de Productos en una sola fila horizontal: buscador ("Buscar por nombre"), selector de categorías, filtro de estado y botón "Buscar", en lugar de bloques apilados, para ganar espacio vertical.

S3. Tabla de productos: se reemplazan las tarjetas individuales por una tabla limpia con las columnas:
- Producto: miniatura + nombre + categoría (en subtítulo pequeño).
- Precio: formato `$X.XXX` (el mismo que se usa actualmente, `formatArs`).
- Stock: por ejemplo "3 de 3 talles con stock" (el mismo texto que se usa actualmente, `stockSummary`).
- Estado: badge PUBLICADO / BORRADOR (más ARCHIVADO, que ya existe en la lógica).
- Acción: botón o enlace compacto para editar, manteniendo el mismo flujo actual al tocar la fila/botón.

S4. Categorías: el bloque "Agregar una categoría" sale del flujo principal de la página. En su lugar, un botón oscuro "+ Agregar categoría" arriba a la derecha (igual al de "Cargar producto") que abre un Modal con los campos "Nombre de la categoría" y "Enlace público".

S5. Tabla "Orden de la tienda": se reemplazan las tarjetas con inputs abiertos por una tabla escaneable donde cada categoría ocupa una sola fila con:
- Orden: botones compactos Subir / Bajar (con flechas).
- Categoría: nombre + enlace (`/categoria/...`) debajo en texto suave.
- Productos: cantidad (por ejemplo "3 productos").
- Estado: badge VISIBLE / ARCHIVADA.
- Acciones: botones compactos para Editar (abriendo modal o edición en línea) y Archivar / Mostrar.

S6. Se mantiene toda la lógica existente de filtrado, ordenamiento, archivado y navegación, sin romper rutas ni estados (search params de Productos, acciones de servidor de categorías, reordenamiento, `revalidatePath`, y el flujo de creación con su validación y mensajes).

S7. First mobile: las tablas deben verse bien sobre todo en teléfono, manteniendo el diseño y la estética actuales (paleta cream/gold/ink, bordes redondeados, tipografía display, componentes `Badge`, `Button`, `Field` existentes).

S8. "ensanchemos ambas tablas (Productos y Stock - Categorias) para que quepa bien todo": la tabla de Productos y la tabla "Orden de la tienda" de Categorías usan un ancho mayor que el resto del panel en pantallas grandes, sin desbordar en horizontal y sin cambiar el ancho del resto de las vistas del panel ni el layout de teléfono.

S9. "Stock" que diga solo el numero del stock (por ejemplo si quedan 3 prendas que diga: "3"), quitemos toda la frase de "2 de 2 talles con stock" y al llegar a 0 diga "Sin stock". Es decir: la columna Stock muestra la cantidad de unidades disponibles (variantes activas) como número suelto, y "Sin stock" cuando es 0. La frase "N de M talles con stock" deja de mostrarse en la lista.

S10. "aun no comitees nada hasta que tengamos un resultado satisfactorio": no se crea ningún commit nuevo de este pedido hasta que el humano apruebe el resultado.

S11. El trabajo de stage 4 vive en su propia rama (`feat/stage-4-admin-tables`), separado de la rama de stage 3.

S12. `dev.log` queda ignorado por git (`.gitignore`), ya que es un archivo de log local que no debe trackearse.

S13. El campo `stockSummary` se quita del listado de productos (`AdminProductListItem` y su proyección), pero la función `stockSummary` se conserva exportada con sus tests.

S14. "la tabla productos debe mostrar la 1ra foto que tiene asignado el producto, en caso de no tener nada muestra el icono que ya tenemos": la miniatura de cada fila del listado (tanto en la tabla de escritorio como en la lista de teléfono) muestra la primera foto del producto según `product_images.position` (empate: menor `id`), y cuando el producto no tiene fotos se mantiene el icono de bolsa sobre cream que ya existe.

## Tasks

- T1 — S1, S2, S3, S6, S7 — Productos: cabecera compacta, filtros en una fila y tabla de productos. Writer: gentle-ai-worker. Commit: `8ad54cd`.
- T2 — S4, S5, S6, S7 — Categorías: modal de alta y tabla "Orden de la tienda". Writer: gentle-ai-worker. Commit: `c020fe6`.
- T3 — S8, S9, S10 — Ancho de ambas tablas y columna Stock numérica. Writer: gentle-ai-worker. Commit: `e30bfe9` (commiteado recién después de la aprobación visual, S10).
- T4 — S12, S13 — `dev.log` al `.gitignore` y sacar `stockSummary` del listado conservando la función. Writer: gentle-ai-worker. Commit: `3c5ca75`.
- T5 — S14 — Miniatura real con la primera foto del producto en la tabla. Writer: gentle-ai-worker. Commit: `4419bea`.

## Log

L1 (pedido original, verbatim):

Objetivo: Rediseñar las vistas de "Productos" y "Categorías" del panel de administración para reemplazar las tarjetas apiladas actuales por tablas compactas y eliminar el scroll excesivo, manteniendo exactamente la estética visual actual.

Sección "Productos y Stock":

1. Cabecera y filtros compactos: Mantén el título "Productos" y el botón oscuro Cargar producto arriba a la derecha. Coloca el buscador ("Buscar por nombre"), el selector de categorías, el filtro de estado y el botón Buscar en una sola fila horizontal (en lugar de bloques apilados) para ganar espacio vertical.

2.  • Tabla de productos: Reemplaza las tarjetas individuales por una tabla limpia con las columnas:
    • Producto: Miniatura + Nombre + Categoría (en subtítulo pequeño).
    • Precio: Formato $X.XXX.(el mismo que tenemos actualmente)
    • Stock: Ej. 3 de 3 talles con stock. (mismo que tenemos actualmente)
    • Estado: Badge PUBLICADO / BORRADOR.
    • Acción: Botón o enlace compacto para editar (manteniendo el mismo flujo actual al tocar la fila/botón).

---
 Sección "Categorías":

1. Formulario en Modal: Saca el bloque gigante de "Agregar una categoría" del flujo principal de la página. En su lugar, pon un botón oscuro + Agregar categoría arriba a la derecha (igual al de Cargar producto) que abra un Modal con los campos Nombre de la categoría y Enlace público.

2. Tabla "Orden de la tienda": Reemplaza las tarjetas con inputs abiertos por una tabla escaneable donde cada categoría ocupe una sola fila con:
    • Orden: Botones compactos Subir / Bajar (con flechas).
    • Categoría: Nombre + enlace (/categoria/...) debajo en texto suave.
    • Productos: Cantidad (ej. 3 productos).
    • Estado: Badge VISIBLE / ARCHIVADA.
    • Acciones: Botones compactos para Editar (abriendo modal o edición en línea) y Archivar / Mostrar.

---
Reglas técnicas:
* Mantén toda la lógica existente de filtrado, ordenamiento, archivado y navegación sin romper rutas ni estados.

* First mobile, debe verse bien sobre todo en telefono las tablas y manten el diseño con el cual venimos trabajando.

L4 (pedido original, verbatim):

la tabla productos debe mostrar la 1ra foto que tiene asignado el producto, en caso de no tener nada muestra el icono que ya tenemos

L3 (respuestas del humano a los pendientes, verbatim):

Respuestas a pendientes 
* 1 y 2: Si, Rama propia para Stage 4 (Puntos 1 y 2 juntos).
* 3: agregalo a .gitignore
* 4: Borrarlo del listado pero conservar la función.
* 5: verificación visual por el momento la aprobamos.
* 6: entendido, queda así por ahora

L2 (pedido original, verbatim):

ensanchemos ambas tablas (Productos y Stock - Categorias) para que que quepa bien todo y "Stock" que diga solo el numero del stock (por ejemplo si quedan 3 prendasque diga: "3"), quitemos toda la frase de "2 de 2 talles con stock" y al llegar a 0 diga "Sin stock". - aun no comitees nada hasta que tengamos un resultado satisfactorio.
