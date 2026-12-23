# Guía del panel — para manejar tu tienda

Esta guía es para vos. Está en pasos cortos: andá haciendo lo que dice, en orden, y listo.
No hace falta que sepas nada de computación.

El panel está pensado para el celular: las secciones están abajo de todo, en la barra con dibujitos.

---

## 1. Entrar y salir del panel

### Entrar

1. En el navegador, escribí la dirección de tu tienda y agregale `/admin` al final.
   Por ejemplo, si tu tienda es `www.mitienda.com`, escribí `www.mitienda.com/admin`.
2. Te va a pedir la **Contraseña**. Escribila y tocá **Entrar**.
   - No hay usuario ni correo: es una sola contraseña para toda la tienda.
3. Ya estás adentro. Vas a ver **¿Qué querés hacer hoy?** con botones grandes.

### Salir

1. Arriba a la derecha, tocá **Salir**. Te vuelve a pedir la contraseña.
2. Si estás en una computadora que no es tuya, salí siempre al terminar.

### Si olvidaste la contraseña

- No se puede recuperar sola desde el panel: ahí no hay ningún botón de "olvidé mi contraseña".
- Le tenés que pedir a **[CONTACTO TÉCNICO]** que la cambie. Vos no corrés nada de esto.
- Esa persona genera la contraseña nueva en su computadora con este comando:

  ```
  npm run admin:credentials
  ```

  El comando imprime los dos valores nuevos (el hash de la contraseña y la clave de la sesión).
  Si no le pasás ninguna contraseña, genera una al azar y te la muestra; si querés elegirla vos,
  se la puede pasar:

  ```
  npm run admin:credentials -- "mi-nueva-contraseña"
  ```

- Ojo: las barras invertidas (`\`) que imprime el comando son a propósito. No se borran.
- Después, para que el cambio llegue al **sitio publicado**, esa persona tiene que cargar el
  `ADMIN_PASSWORD_HASH` nuevo (y el `ADMIN_SESSION_SECRET` si regeneró uno) en las **variables de
  entorno del proyecto en Vercel**, en el entorno de Producción. Ahí es donde el sitio lee esos
  valores.
- Por último, hay que hacer un despliegue nuevo: esos valores se leen cuando el sitio arranca.
  Cuando **[CONTACTO TÉCNICO]** te avise que ya está, la contraseña nueva funciona y la vieja deja
  de andar.
- El archivo `.env.local` es solo para trabajar en el sitio en una computadora; no cambia nada en
  el sitio publicado.

---

## 2. Cargar un producto

Andá a **Productos y stock** y tocá **Cargar producto**.

### Datos del producto

1. **Nombre del producto** (obligatorio): como querés que lo vean tus clientas.
2. **Enlace**: se completa solo con el nombre. Es la dirección de la página del producto; si querés,
   cambialo. Si ya lo usa otro producto, te avisa y probás con otro.
3. **Categoría** (obligatoria): elegí una de la lista. Si todavía no hay ninguna, primero creá una
   categoría (ver la sección 4).
4. **Descripción** (opcional): contá de qué está hecho y cómo queda.
5. **Precio** (obligatorio): en pesos. Podés escribir `12.500`, `12500` o `12.500,50`.
6. **¿Se muestra en la tienda?**: dejá **"Todavía no (borrador)"** mientras la preparás, o elegí
   **"Sí, publicarlo"** cuando ya esté. Un borrador no se ve en la tienda.
7. Tocá **Guardar producto**. Te lleva sola a la pantalla del producto.

### Cargar los talles y el stock

En la pantalla del producto, bajá hasta **Talles y stock**.

1. Escribí el **Talle** (obligatorio), por ejemplo `M` o `90`.
2. **Color (opcional)**: si el mismo talle viene en varios colores, cargá uno por cada color.
3. **Cantidad**: cuántas unidades tenés de ese talle, de 0 a 999.
4. **Mostrar este talle en la tienda**: dejalo tildado para que se vea. Si lo destildás, el talle
   queda pausado y no se muestra aunque tengas stock.
5. Tocá **Guardar talle**. Para sumar otro, usá el formulario "Agregar un talle". Para sacar uno,
   tocá **Quitar** (te pregunta antes).

- Avisos que te puede mostrar: **"Sin stock: no se puede comprar"** cuando ponés 0, y
  **"Queda poco stock"** cuando quedan 2 o menos.
- Importante: la cantidad **no baja sola** cuando vendés. Si vendés, cambiá la **Cantidad** a mano.

### Cargar las fotos

1. Bajá hasta **Fotos** y tocá **Subir fotos**. Podés elegir una o varias del celular.
2. Se recortan en vertical y se achican solas: no hace falta prepararlas.
3. Podés subir **hasta 5 fotos**. Con las flechas **↑** y **↓** cambiás el orden.
4. **La primera foto es la que se ve como miniatura en la lista de productos y en la tienda.** Poné
   primera la que mejor muestre el producto.
5. **Borrar** elimina una foto (te pregunta antes; no se puede deshacer).

---

## 3. Editar un producto y cambiar el precio

1. Andá a **Productos y stock**.
2. Buscá el producto (con el buscador o los filtros) y tocalo para abrirlo.
3. Cambiá lo que necesites. Para el precio, escribí el número nuevo en **Precio**.
4. Tocá **Guardar cambios**.
- Los pedidos que ya entraron **no** cambian: cada pedido guardó el precio que tenía cuando lo hizo
  tu clienta.

### Archivar en vez de borrar

- Los productos **nunca se borran**. Si uno ya no se vende, se **archiva**.
- Para archivarlo: abrí el producto y tocá **Archivar producto**.
- Deja de verse en la tienda, pero no se pierde nada: los pedidos que ya lo tienen quedan igual.
- Para volver a mostrarlo: abrí el producto, en **"¿Se muestra en la tienda?"** elegí
  **"Sí, publicarlo"** y guardá.

---

## 4. Crear y ordenar categorías

1. Andá a **Categorías**.
2. **Crear una**: tocá **+ Agregar categoría**, escribí el **Nombre** (por ejemplo, "Conjuntos").
   El **Enlace público** se completa solo; podés cambiarlo. Tocá **Agregar categoría**.
3. **Ordenar**: en **"Orden de la tienda"**, usá las flechas **↑** y **↓** para subir o bajar una
   categoría. Ese es el orden en que aparecen en la tienda.
4. **Cambiar el nombre o el enlace**: tocá **Editar**. Si cambiás el enlace, los links viejos que ya
   compartiste siguen funcionando y llevan al nuevo.
5. Cada fila te dice cuántos productos tiene la categoría y si está **Visible** o **Archivada**.

### Archivar una categoría

- **Archivar** la esconde de la tienda (de los menús y del inicio), pero no la borra: queda en esta
  lista con la etiqueta **Archivada**, y con **Mostrar** la volvés a poner.
- Ojo: archivar la **categoría no esconde sus productos**. Un producto publicado sigue visible en la
  tienda y en la página de esa categoría. Si querés sacar un producto, archivalo desde su propia
  pantalla.

---

## 5. Ver los pedidos y cambiar su estado

1. Andá a **Pedidos**. Ves los pedidos del más nuevo al más viejo.
2. Buscá por código, nombre o teléfono, o filtrá por estado.
3. Tocá un pedido para abrirlo: están los datos de tu clienta, lo que compró, el total y el botón
   **Escribirle por WhatsApp**.

### Qué significa cada estado

- **Pendiente**: así entra todo pedido nuevo. Todavía no marcaste que pagó.
- **Pagado**: tu clienta ya pagó.
- **Entregado**: ya le entregaste el pedido. Es el último paso.
- **Cancelado**: el pedido no sigue. Queda guardado igual.
- El panel **no cobra ni verifica pagos**: el pago lo arreglás vos por WhatsApp. El estado es solo
  una marca tuya.
- Un pedido **nunca se borra**.

### Cambiar el estado

1. Abrí el pedido.
2. El botón grande te lleva al paso siguiente: **Marcar como Pagado** (si está Pendiente) o
   **Marcar como Entregado** (si está Pagado).
3. Si te equivocaste, abrí **Corregir el estado**, elegí cualquiera de los cuatro y tocá
   **Guardar estado**.
4. Si elegís **Cancelado**, te pregunta antes y te avisa: cancelar **no** borra el pedido y **no**
   devuelve el stock solo. Si querés devolverlo, cambiá la **Cantidad** a mano en la pantalla del
   producto.

---

## 6. Cambiar el nombre, el WhatsApp y los textos

En **Datos de la tienda** podés cambiar:

- el **Nombre de la tienda**,
- el **Número de WhatsApp** (donde te escriben las clientas; va con el código de país y el código
  de área de tu ciudad, por ejemplo el `+54` de Argentina),
- el texto de **"Quiénes somos"** y el de **"Envíos y cambios"**.

Escribí lo que quieras y tocá **Guardar cambios**. Si dejás los textos vacíos, vuelven al texto
original.

---

## 7. Lo que NO podés hacer desde el panel

Para que no lo intentes de gusto:

- **No se borran productos ni categorías**: solo se archivan.
- **No se borran pedidos**: solo se les cambia el estado.
- **No hay cobros ni pagos** desde el panel: v1 se cierra por WhatsApp.
- **No se cambia la contraseña** desde el panel: lo hace **[CONTACTO TÉCNICO]**.
- **No hay usuarios ni permisos**: es una sola cuenta para toda la tienda.
- **No hay una sección de clientas**: los datos se ven dentro de cada pedido.
- **No elegís el orden de los productos** dentro de una categoría: se muestran por más nuevos. El
  orden que sí manejás es el de las **categorías**.
- **No hay reportes de otros meses**: **Cómo va el mes** muestra el mes actual, y solo cuenta los
  pedidos **Pagados** y **Entregados**.

---

## 8. Si algo no funciona

- **La página de la tienda no carga**: avisale a **[CONTACTO TÉCNICO]**. Mandale:
  1. La hora, lo más exacta posible.
  2. Qué estabas haciendo (por ejemplo, "estaba cargando un producto").
  3. La dirección de la página donde falló (la de arriba del navegador).
  4. Una captura de pantalla del error.
- **No podés entrar al panel**: revisá la contraseña. Si dice **"Demasiados intentos seguidos"**,
  esperá unos 15 minutos y probá otra vez (el panel bloquea después de 5 intentos fallidos). Si
  sigue, pedile a **[CONTACTO TÉCNICO]** que te la reinicie.
- **El panel no responde o se queda pensando**: recargá la página y probá de nuevo. No cargues el
  mismo producto dos veces por las dudas.
- Lo que ya guardaste queda guardado.

---

## 9. Guardar y recuperar los datos de tu tienda

Todo lo que cargás —productos, stock, pedidos, textos— vive en una base de datos en Neon. Esta
sección es para dos cosas: **guardar una copia** de esos datos por las dudas, y **volver a esa
copia** si un día algo sale mal (se cargó mal el catálogo, se cambió algo que no correspondía, y te
das cuenta recién días después).

Para esta parte hace falta abrir una terminal, que es una ventana negra donde se escriben comandos.
Si eso te resulta incómodo, pedile a **[CONTACTO TÉCNICO]** que lo haga con vos. Lo que no se puede
saltear es **hacer el respaldo**: no es algo que se pueda posponer para siempre.

### Por qué no alcanza con lo que hace Neon

Neon guarda sola una copia interna para poder volver atrás, pero en el **plan gratuito** esa copia
dura **pocas horas** (se cuenta en horas, no en días). Sirve si rompés algo hoy y te das cuenta hoy.
No sirve si el lunes cargaste mal una tanda de precios y te das cuenta el viernes: para entonces esa
copia ya no está y no hay de dónde volver. Por eso el respaldo que vale es uno que **guardás vos,
aparte**: un archivo con toda la base, hecho a mano, que queda en tu poder. No es que Neon esté mal:
es que el plan no promete más que eso, y la tienda necesita más.

### Cómo hacer el respaldo

1. Pedile a **[CONTACTO TÉCNICO]** el **enlace directo** de la base de producción de Neon. Es el que
   **no** dice `pooler` en la dirección. El otro enlace, el que dice `pooler`, es el que usa el sitio
   todos los días y **no** sirve para respaldar. Ojo: ese enlace lleva la contraseña de la base. No
   lo guardes dentro del repositorio ni lo pegues en ningún chat.
2. Abrí una terminal en tu computadora (en Windows, buscá **PowerShell**; en Mac, **Terminal**).
3. Escribí este comando, cambiando el texto entre comillas por el enlace directo y `AAAA-MM-DD` por
   la fecha de hoy:

   ```
   pg_dump --clean --if-exists "postgres://…enlace directo…" > respaldo-lenceria-AAAA-MM-DD.sql
   ```

   Si querés que la fecha se ponga sola, en Mac o Linux reemplazá el nombre por
   `respaldo-lenceria-$(date +%F).sql`; en Windows, por
   `respaldo-lenceria-(Get-Date -Format yyyy-MM-dd).sql`.

   En Windows, si el comando se queja del `>` o el archivo sale con las tildes raras, usá la misma
   orden terminando en `-f respaldo-lenceria-AAAA-MM-DD.sql` en lugar de `> respaldo-lenceria-AAAA-MM-DD.sql`
   (las dos formas guardan lo mismo; `-f` evita ese problema y sirve igual en Mac y Linux).
4. Esperá a que termine. En la carpeta donde estabas queda el archivo
   `respaldo-lenceria-AAAA-MM-DD.sql`: ese archivo **es** tu respaldo.

- El comando `pg_dump` viene con PostgreSQL. Si tu computadora no lo tiene, pedile a
  **[CONTACTO TÉCNICO]** que te lo instale.
- El `--clean --if-exists` hace que el archivo se pueda cargar más adelante sobre una rama que ya
  tiene datos (borra y vuelve a crear las tablas). Es justamente por eso que este archivo **nunca**
  se carga sobre producción (mirá "Lo que NO hay que hacer" al final).
- Este respaldo cubre los datos de la tienda: productos, precios, stock, pedidos y textos. Las fotos
  no viven acá: están en Cloudinary, que guarda las suyas.
- Si el comando te da un error, no lo fuerces: mandale a **[CONTACTO TÉCNICO]** el mensaje tal cual
  aparece.

### Cada cuánto, y adónde va

- Hacé un respaldo **al menos una vez por semana**, y siempre **antes** de un cambio grande: cargar
  muchos productos, cambiar precios en tanda, o aplicar una actualización de la base.
- El archivo **no se queda en la misma computadora**. Una copia en la misma notebook **no es un
  respaldo**: si la notebook se rompe, se pierde o te la roban, perdés la tienda y el respaldo
  juntos.
- La costumbre más corta: después de cada respaldo, copiá el archivo a tu **Google Drive** (o
  OneDrive, o un pendrive, o mandátelo por correo a vos misma) y confirmá que subió antes de cerrar.
  Con eso ya tenés la copia en dos lugares.
- No borres los respaldos viejos por las dudas: muchas veces el que sirve es el **anterior** al
  error, no el último. La fecha en el nombre alcanza para saber cuál es cuál.

### Cómo volver atrás con un respaldo

Un respaldo que nunca se probó es solo una esperanza. Esta parte es la que lo convierte en un
respaldo de verdad, y por eso se hace **en una rama aparte de Neon**, nunca encima de la tienda que
está funcionando. La idea es: cargás el respaldo en un lugar al costado, comprobás que quedó bien, y
recién ahí pasás la tienda a ese lugar. Si algo falla, la tienda nunca dejó de andar.

1. Entrá al panel de Neon (o pedile a **[CONTACTO TÉCNICO]** que lo haga) y creá una **rama nueva**.
   Esa rama es una copia al costado; la rama de producción queda intacta.
2. Copiá el **enlace directo** de esa rama nueva (el mismo tipo de enlace del punto 1, el que no
   dice `pooler`).
3. Cargá el respaldo en esa rama:

   ```
   psql "postgres://…enlace directo de la rama nueva…" -f respaldo-lenceria-AAAA-MM-DD.sql
   ```

4. **Comprobá** la rama antes de tocar la tienda. Contá lo que tiene adentro y buscá algo que sepas
   que tiene que estar:

   ```
   psql "postgres://…enlace directo de la rama nueva…" -c "SELECT count(*) FROM products;"
   psql "postgres://…enlace directo de la rama nueva…" -c "SELECT count(*) FROM orders;"
   ```

   (También podés usar el **editor SQL** de Neon y pegar esas dos consultas.) Los productos y los
   pedidos no pueden dar 0, salvo que la tienda esté realmente vacía. Si los números no cierran,
   **no sigas**: probá con otro respaldo o pedí ayuda.
5. Recién ahora pasá la tienda a la rama nueva: en Vercel, en las **variables de entorno de
   Producción**, cambiá `DATABASE_URL` por el **enlace con `pooler`** de la rama nueva (la app usa
   el enlace con `pooler`; el directo es solo para administrar la base, como en los pasos
   anteriores). Hacé un despliegue nuevo (**Redeploy**).
6. Cuando el despliegue termine, entrá a la tienda y al panel y comprobá que se ve lo que esperabas.
   No borres la rama vieja ni el respaldo por un tiempo: si algo no cierra, así podés volver para
   atrás.

### Lo que NO hay que hacer

- **Nunca cargues un respaldo sobre la rama de producción.** El archivo borra y vuelve a crear las
  tablas: si apuntás el `psql` a producción, borrás la tienda en el momento. El respaldo se carga
  siempre en una rama aparte, nunca en la que está en uso.
- **Nunca corras `npm run db:seed` contra producción.** Ese comando borra el catálogo y pone
  productos de ejemplo: es solo para la computadora de desarrollo. El catálogo real se carga por el
  panel.
- **No dejes el respaldo únicamente en la notebook.** Si el archivo y la tienda viven en el mismo
  lugar, no tenés respaldo.
- **No pruebes "por si acaso" cargando un respaldo**: si no vas a restaurar, no cargues nada.
