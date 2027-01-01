# Changelog

Versionado semántico (`MAJOR.MINOR.PATCH`). La versión vigente vive en `package.json`
y el home la muestra desde ahí. Reglas en CLAUDE.md → "Versionado".

Las versiones anteriores a 1.11.0 se reconstruyeron a partir del historial de git
(los commits viejos no seguían convenciones), así que sus fechas son aproximadas.

## 1.34.0 — 2026-12-31
- La app NeonBurst para Windows puede compartir tus capítulos marcados, tus series y tu experiencia entre varias PC
- La app puede avisar que hay una versión nueva y bajarla desde la web. Las dos cosas piden la clave de la app: sin ella no se ven

## 1.33.0 — 2026-12-31
- La app NeonBurst para Windows puede mostrar en qué plataformas de Chile está cada película o serie por ver, y cuánto dura (plataformas: datos de JustWatch)

## 1.32.0 — 2026-12-31
- La app NeonBurst para Windows puede puntuar, corregir y borrar películas y series, también las repeticiones
- Películas: se puede corregir el día en que viste una, y no solo el año
- Películas por ver: una lista nueva que usa la app. Cuando agregas una como vista, sale sola de esa lista

## 1.31.1 — 2026-12-30
- Juegos jugados: el póster ocupa la tarjeta de arriba a abajo y la barra de logros termina a su misma altura
- Todas las tarjetas miden lo mismo: un nombre, un estudio o unos géneros largos se cortan en vez de estirarlas, y las horas y tu puntaje siempre se ven

## 1.31.0 — 2026-12-29
- Series: una temporada que viste otra vez puede figurar en cada año que la viste. Al agregarla, marca "La volví a ver" y elige el año y, si lo sabes, el día
- En la lista y en la ficha las repeticiones llevan la marca "Repetida", y se corrigen o se borran sin tocar la primera vez
- La app NeonBurst para Windows también puede agregar repeticiones

## 1.30.0 — 2026-12-29
- Películas: dentro de cada año, la lista muestra primero lo último que viste, igual que las series. Si no se sabe qué día viste una, cuenta el día en que se agregó
- La app NeonBurst para Windows puede enviar el día en que viste cada película, también el de las que ya estaban en la lista

## 1.29.1 — 2026-12-29
- Series: dentro de cada año, la lista muestra primero lo último que viste. Antes iba primero lo último que se había agregado al sitio, así que una temporada vista en mayo y agregada hoy quedaba arriba de todo
- Si una temporada no tiene capítulos con fecha, sigue contando el día en que se agregó

## 1.29.0 — 2026-12-29
- Películas y series: ahora se puede guardar algo como visto "Sin año", para lo que viste hace tiempo y no sabes cuándo. Es una opción más en los filtros, después de los años, y se marca con una casilla al agregar o editar
- La app NeonBurst para Windows también podrá guardar títulos sin año
- Al editar, un año vacío o que no es válido ya no se guarda: el sitio pide escribirlo o marcar "Sin año"

## 1.28.1 — 2026-12-29
- Series: las fichas ahora se ponen al día solas. Antes se guardaban en la primera visita y no cambiaban más, así que una temporada guardada antes de su estreno se quedaba con "Episode 1" y sin imágenes
- Al visitar la ficha se completan desde TMDB los nombres y las capturas que faltan, y se suman los episodios y las temporadas nuevos, sin cambiar lo que ya estaba bien. Las series en emisión se revisan una vez al día y las terminadas, una vez al mes

## 1.28.0 — 2026-12-28
- La app NeonBurst para Windows ahora puede agregar series nuevas a Pendientes: el sitio le entrega los capítulos de cada serie, con su título y su fecha de estreno según TMDB
- Con esos mismos datos, la app se entera sola de los capítulos y temporadas nuevos

## 1.27.0 — 2026-12-28
- Series: el sitio ahora guarda qué capítulos viste, marcados desde la app NeonBurst para Windows. Con el primero, la temporada queda como `ongoing`; con todos, pasa a `completed`
- La ficha de cada serie muestra cuántos capítulos llevas de la temporada en curso y marca los vistos
- Desmarcar capítulos nunca borra una temporada, y el año y la plataforma que edites en el sitio se conservan

## 1.26.0 — 2026-12-28
- La app NeonBurst para Windows ahora también puede agregar películas y series: se buscan por título en TMDB y se elige la correcta de una lista
- Al elegir una serie, la app muestra sus temporadas y cuáles ya están registradas
- La clave de la app solo permite agregar películas y series; para editarlas o borrarlas sigue haciendo falta el PIN

## 1.25.1 — 2026-12-28
- Películas y series: el póster principal se pide primero a Trakt y, si no carga, se usa el de TMDB. Vale para las tarjetas y para las fichas; el resto de las imágenes sigue viniendo de TMDB

## 1.25.0 — 2026-12-28
- Seguridad: agregar, editar o borrar cualquier dato del sitio ahora pide el PIN (el mismo de Streaming, TodoList y Manga). Antes cualquiera podía hacerlo sin clave. Ver el sitio sigue siendo libre
- El PIN se pide en una ventana al guardar, sin perder lo escrito, y vale por 8 horas en ese navegador
- La app NeonBurst para Windows puede agregar, editar y borrar juegos con su propia clave
- Juegos: si falla el guardado de una edición, el historial de fechas ya no se pierde; y si dos fechas se repiten, el mensaje lo dice en vez de culpar al título

## 1.24.1 — 2026-12-28
- Películas y series: las tarjetas sin póster disponible muestran un recuadro "Sin imagen" en vez de quedar vacías. Trakt dejó de servir sus imágenes, y por eso casi todas estaban rotas
- Series: si falla el póster de la temporada, la tarjeta usa el de la serie
- Fichas y buscador: ya no aparecen imágenes rotas en el póster, el fondo, el reparto ni los episodios
- Los próximos syncs no guardan imágenes caídas ni borran las que ya funcionan: si Trakt no trae imagen, se usa la de TMDB

## 1.24.0 — 2026-12-27
- Series: al agregar una serie ahora puedes pegar su URL de TMDB o su id, y se busca directo por ese id en vez de por título. El slug y la URL de Trakt siguen funcionando
- Series: si la serie ya estaba registrada, la temporada nueva se suma a la misma ficha aunque la agregues con un link distinto

## 1.23.3 — 2026-12-09
- Compartir: con la ventana de compartir abierta, el resto de la página deja de ser navegable con el teclado y con lector de pantalla. Antes seguía ahí por detrás, así que se podía tabular hacia contenido tapado

## 1.23.2 — 2026-12-09
- Compartir: un juego jugado en varios años ahora muestra el rango completo (por ejemplo 2022–2026) en la cabecera, en la caja "Jugado en" y en el pie de la imagen. Antes las tres decían solo el primer año, así que una partida de cinco años se anunciaba como si hubiera sido de uno
- Compartir: cuando el rango abarca más de un año, el número se dibuja algo más chico para que la caja no se coma la portada; con un solo año queda igual que antes

## 1.23.1 — 2026-12-09
- Compartir: las tres imágenes usan ahora la tipografía JetBrains Mono del diseño original (autoalojada, solo para estas imágenes), así que los textos ya no se parten en dos líneas (por ejemplo la plataforma o la compañía) y el contenido ocupa todo el alto
- Compartir: se muestran todos los géneros del juego y el año de "Jugado en" es siempre uno solo, como en el diseño
- Compartir: la fecha de lanzamiento sale siempre como DD/MM/AAAA, sin quedar un juego con el mes sin cero adelante

## 1.23.0 — 2026-12-09
- Juegos jugados: nueva sección "Compartir" en la ficha de cada juego, debajo del Historial, con tres diseños de imagen vertical (1080×1920) para historias: Neón centrado, Póster y Panel HUD
- La imagen se arma con los datos del juego (portada, estado, horas, logros, fechas jugadas y la media de tus puntajes) y se muestra en una vista previa antes de compartir
- Desde la vista previa puedes compartir en X, Instagram o WhatsApp (en el celular se abre el menú de compartir con la imagen) o descargar el PNG; en el computador se descarga la imagen y se abre X o WhatsApp para que la adjuntes, y para Instagram debes subirla desde la app

## 1.22.0 — 2026-11-17
- Manga: la sección ahora es privada y pide el mismo PIN que Streaming y TodoList; su tarjeta vuelve al inicio, pero el buscador global solo muestra manga con la sesión abierta

## 1.21.0 — 2026-11-11
- Steam: nuevo filtro "Lista" en la biblioteca para ver solo los juegos de una de las listas del sorteo; se combina con la búsqueda, el estado y cualquier orden, y se actualiza al cerrar el sorteo si creaste, editaste o borraste listas

## 1.20.0 — 2026-11-11
- Steam: las cards de la biblioteca muestran los tres tiempos de HowLongToBeat (Historia, + Extras y 100%)
- Steam: el selector de orden suma ordenar por cada tiempo de HowLongToBeat, de menor a mayor o de mayor a menor; los juegos sin dato quedan al final

## 1.19.0 — 2026-11-11
- Steam, sorteo: botón "Guardar como lista" en la pestaña Sorteo que guarda los juegos que siguen marcados en el bombo como una lista nueva, o reemplaza la lista que estás usando como filtro
- Steam, sorteo: el resultado tiene una presentación nueva, con destello, confeti, anillo neón giratorio alrededor del póster, rayos de luz y el fondo del juego difuminado
- Steam, sorteo: botón "Guardar captura" en el resultado que genera una imagen del juego elegido (en el celular abre el menú de compartir) y "Copiar imagen" para pegarla directo donde quieras
- Accesibilidad: más contraste en todo el sitio — el texto gris tenue ahora se lee bien sobre cualquier fondo, el morado de los textos es más claro, los campos de los formularios tienen un borde visible y el texto de las tarjetas ya no se pierde sobre portadas claras

## 1.18.3 — 2026-10-31
- Home: las tarjetas de Services Web, Wuwa Database y Cartera Mensual apuntan a sus subdominios de neonburst.cl

## 1.18.2 — 2026-10-31
- Home: se quita la tarjeta de DuelBurst, porque el proyecto se dio de baja

## 1.18.1 — 2026-10-31
- Nuevo dominio: el sitio ahora vive en neonburst.cl
- Home: los proyectos externos van en su propia sección, separada por una línea neón
- Home: nuevas tarjetas para List to Buy y Cartera Mensual
- Home: se arregla el link de DuelBurst, que abría una ruta rota dentro del propio sitio

## 1.18.0 — 2026-10-27
- Próximos juegos: nueva pestaña "Por comprar" con los juegos que quieres comprar y su precio en Steam en pesos chilenos, marcando las ofertas (precio original tachado y % de descuento), el total de la lista y cuántos están en oferta
- Los juegos que marcas como destacados se agregan solos a "Por comprar", y se quitan al desmarcarlos; también se puede agregar cualquier juego pegando su URL de la tienda de Steam o su appid
- Por comprar: botón "Agregar lista" para cargar muchos juegos de una pegando un título, URL de Steam o appid por línea; se buscan en Steam y se elige cuáles agregar viendo su precio
- Por comprar: filtros por nombre, rango de precio, solo en oferta y fecha de salida (ya lanzados, por lanzar o un año); el total y el conteo de ofertas siguen a los filtros
- Próximos juegos: botón para ir a Game Library
- Próximos juegos: vuelve a aparecer el link a la tienda de Steam en las tarjetas (IGDB había cambiado el formato y se perdía)
- Steam: al hacer clic en una tarjeta se abre una ficha del juego con descripción, screenshots, link a la tienda, Metacritic, soporte de mando y tiempos de HowLongToBeat
- Steam: la ficha muestra los logros conseguidos sobre el total, con barra de progreso, y la lista de los que faltan (los más comunes primero, con el % de jugadores que los tiene; los ocultos también muestran cómo se consiguen, pero escondido hasta que se pide verlo)
- Steam: las tarjetas de la lista quedan más limpias, sin el ícono de la tienda ni los tiempos de HowLongToBeat
- Steam: los juegos nuevos cuya imagen de cabecera no está en la ruta de siempre ya no se ven sin fondo: se prueba con otra imagen del juego y, si no, con su póster

## 1.17.0 — 2026-10-21
- Manga: la ficha muestra "Mi score" junto al score de AniList, arriba de todo
- Manga: cada tarjeta de la lista muestra el promedio entre AniList y Mi score (al pasar el mouse se ve de qué scores sale), en vez de solo Mi score
- Home: el título "NEON_BURST" ahora usa el cyan del logo, en vez del azul

## 1.16.0 — 2026-10-21
- Ficha de juego: ahora muestra todos los videos, artworks y screenshots del juego en IGDB, no solo uno. Pestañas "Videos (N)", "Artworks (N)" y "Screenshots (N)" (solo las que tienen contenido)
- Videos: reproductor principal con una lista de miniaturas con nombre para cambiar de video; el trailer va primero
- Artworks y screenshots: grilla de miniaturas que abre un visor a pantalla completa con anterior/siguiente, flechas del teclado, Esc para cerrar y foco accesible
- La galería se trae de IGDB la primera vez que se abre la ficha y queda guardada; si IGDB no responde se sigue viendo el trailer y artwork de siempre
- El contenido de la página ahora llega hasta 110rem de ancho en pantallas grandes
- Las grillas de tarjetas (juegos jugados, Steam, próximos juegos, biblioteca, streaming y tareas) llegan a 4 columnas en pantallas xl

## 1.15.1 — 2026-10-06
- Ficha de juego: los nombres de compañía largos ya no ocupan dos líneas; se recortan
  con "…" y muestran el nombre completo al pasar el mouse
- Ficha de juego: el enlace "Ver en IGDB" ahora abre la página del juego por su nombre
  (antes usaba el id, que IGDB no reconoce en la URL)
- Tareas (`/myTodoist`): la Bandeja de entrada y los proyectos muestran las tareas en una
  grilla de hasta 3 columnas en vez de una sola lista a todo el ancho

## 1.15.0 — 2026-09-29
- Sorteo de juegos en `/mySteamGames`: el botón "Sortear" abre un modal con toda la
  biblioteca de Steam y filtros combinables (género, mando o mouse y teclado, un jugador /
  multijugador / cooperativo, duración, sin jugar o jugado, Metacritic mínimo y nombre).
  Una animación tipo tragamonedas elige un juego al azar, con opciones para volver a
  sortear, sacarlo del bombo o abrirlo en Steam
- Listas propias para el sorteo ("Pendientes", "Para el finde"…): se arman buscando juegos
  de la biblioteca y quedan guardadas para usarlas como filtro
- La biblioteca de Steam vuelve a tener los tiempos de HowLongToBeat (268 de 288 juegos),
  además del soporte de mando, las categorías y el Metacritic de cada juego

## 1.14.0 — 2026-09-26
- Buscador global: `Ctrl+K` (o `Cmd+K`) abre una búsqueda en juegos jugados,
  biblioteca, Steam, películas, series y manga a la vez, con los títulos que empiezan
  por lo escrito primero. Se navega con las flechas y Enter. Streaming y Todo no
  aparecen nunca en los resultados
- Las migraciones de la base quedan registradas: cada base sabe cuáles ya corrió, y
  `npm run db:migrations` muestra si local y remoto están al día

## 1.13.2 — 2026-09-26
- Una demo ya puede llamarse igual que su juego final en `/playedGames`: se distinguen
  por la etiqueta Demo, y las demos que llevaban " - DEMO" en el nombre lo perdieron
- Guardar un juego con un título repetido muestra un mensaje claro en vez de un error genérico

## 1.13.1 — 2026-09-25
- Las páginas ya no se corren hacia un costado al terminar de cargar: el espacio de
  la barra de scroll queda reservado desde el principio

## 1.13.0 — 2026-09-23
- Tarjetas de tarea rediseñadas en `/myTodoist`: barra de acento por prioridad, chip
  de vencimiento, recurrencia, etiquetas y proyecto (en vistas que abarcan varios),
  y una barra de progreso de subtareas que se pone verde al llegar al 100%
- Las subtareas ahora viven **dentro** de la tarjeta del padre en todas las vistas
  (bandeja, proyecto, etiqueta, hoy, próximos, búsqueda): checklist con checkbox
  propio, tachado al completar, colapsar/expandir y "Ocultar/Mostrar completadas",
  con el estado de cada tarjeta persistido en `localStorage`. Ya no aparecen como
  filas propias — una búsqueda que matchea una subtarea muestra la tarjeta del padre
- Alta de subtareas inline ("+ Subtarea") con soporte para pegar varias líneas de
  una vez (una subtarea por línea no vacía)
- Renombrar subtareas con doble click o el lápiz, tanto en la tarjeta como en el
  detalle
- Arreglado: crear una etiqueta (o proyecto) desde el "+" del sidebar no hacía nada
  si se escribía justo después de abrir el formulario — el input nunca recibía el
  foco, así que las teclas se las comían los atajos globales de teclado en vez de
  llegar al campo. Ahora el campo se enfoca solo al abrir el formulario
- Arreglado (hallado durante lo anterior): Enter dentro del renombrado o del alta
  de subtarea en la tarjeta reabría el panel de detalle, porque el evento de
  teclado subía hasta el atajo `Enter` de la tarjeta completa
- Arreglado: "Próximos" incluía subtareas con fecha como filas sueltas, en vez de
  quedarse solo con las tareas de primer nivel
- Arreglado: los contadores del sidebar (Bandeja, Hoy, proyectos) sumaban las subtareas
  abiertas y no coincidían con el total de la lista

## 1.12.0 — 2026-09-23
- Nueva sección **Todo** (`/myTodoist`): gestor de tareas personal con proyectos, secciones,
  etiquetas, subtareas (un nivel), prioridades, fechas/horas y recurrencia
- Alta rápida con parser en español (`pagar luz mañana 18:00 p1 #Casa @urgente cada mes`),
  con previsualización de los tokens reconocidos a medida que se escribe
- Vistas Hoy (vencidas + hoy), Próximos (7 días), Completadas (paginado) y Dashboard
  (racha actual/mejor, vencidas, gráfico de los últimos 28 días, desglose por proyecto
  y prioridad)
- Arrastrar y soltar para reordenar (SortableJS), con orden fraccionario para no
  renumerar toda la lista en cada movimiento
- Deshacer (5 s) al completar o borrar una tarea; atajos de teclado (`q`, `/`, `g i/t/u`,
  `e`, `1`-`4`, `Esc`, `?`)
- Reutiliza el PIN y la cookie de sesión de Streaming: desbloquear una sección desbloquea
  la otra. `src/middleware.ts` protege `/api/todo/*`
- Se entra desde la tarjeta del home (igual que Streaming, no está en el menú flotante), pero
  la página sí muestra el menú flotante para moverse al resto del sitio

## 1.11.2 — 2026-09-23
- AniList se consulta desde el navegador (el `User-Agent` de 1.11.1 no arregló el 403: AniList bloquea las IPs de Cloudflare Workers, confirmado en su foro); el servidor ya no llama a AniList, solo valida y guarda lo que el navegador trae
- El detalle de un manga desactualizado se refresca solo, del lado del cliente, y recarga la página cuando termina

## 1.11.1 — 2026-09-23
- Las peticiones a AniList envían un `User-Agent` propio (intento de fix del 403 en producción)
- Relaciones, Recomendaciones y Staff del manga usan el mismo scroll fino que el Reparto de películas y series; el estilo vive una sola vez en `global.css`

## 1.11.0 — 2026-09-23
- Scores de TMDB e IMDb editables a mano en películas y series; un valor manual no lo pisa el refresco automático ni los backfills
- Espaciado unificado en todo el sitio: gutter, margen superior y margen inferior que libera el menú flotante (con safe-area de iOS)
- Modales y toasts siempre por encima del menú
- Versión visible en el home y este CHANGELOG

## 1.10.0 — 2026-09-23
- Scores TMDB, IMDb (vía OMDb) y personal en películas y series, en escala 0-100; la card muestra el promedio
- Botón Editar solo desde la ficha, homologado en juegos, series, películas y manga

## 1.9.0 — 2026-09-23
- Sección Manga / Manhwa / Manhua con metadata de AniList

## 1.8.2 — 2026-09-13
- Títulos de página sin el prefijo del sitio

## 1.8.1 — 2026-09-13
- Ajuste de padding del área principal

## 1.8.0 — 2026-09-12
- Estados `Terminado` (campaña) y `Completado` (100% de logros) separados

## 1.7.0 — 2026-09-12
- Score personal en juegos, con bandas de color

## 1.6.0 — 2026-09-11
- Tabla `movies_watched` (rewatches en varios años) y alta manual de películas

## 1.5.0 — 2026-09-11
- OpenCritic reemplaza al rating de RAWG

## 1.4.0 — 2026-09-11
- Filtros y agrupación en la biblioteca de juegos; backfill de metadata IGDB

## 1.3.0 — 2026-09-06
- Biblioteca de juegos multi-tienda con importación

## 1.2.0 — 2026-08-30
- Página de Streaming con PIN y sprite de logos

## 1.1.0 — 2026-06-19
- Flag Review (`is_testing`) y botón de sync manual reutilizable

## 1.0.0 — 2026-04-06
- Sitio completo en producción: juegos jugados, biblioteca Steam, próximos lanzamientos, películas y series, con cron diario
