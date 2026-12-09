# Imágenes para compartir (Stories 1080×1920) – Zelda: Ocarina of Time

Tres diseños en HTML/CSS autónomos (sin dependencias salvo la fuente JetBrains Mono de Google Fonts).
Cada archivo es una única "tarjeta" de 1080×1920 px con estilos inline. Son el diseño final: hoy tienen los datos de
Zelda OoT escritos a mano y hay que convertirlos en una plantilla que reciba los datos de cualquier juego.

- `A-neon-centrado.html`  – portada con marco neón y datos flotando
- `B-poster.html`         – portada a pantalla completa, "media" gigante de contorno neón
- `C-panel-hud.html`      – panel tipo página: logro 100%, portada, logros, historial, descripción, detalles
- `cover.jpg`             – portada (810×1080)

## Datos que cambian por juego (hoy hardcodeados)
| Campo | Dónde aparece |
|---|---|
| título | A, B, C |
| estado ("Completado", chip dorado) | A (arriba der.), B (arriba der.), C (cabecera de la ventana y banner) |
| compañía, fecha de lanzamiento, plataforma | A, B, C |
| géneros (chips) | A, B, C |
| horas totales (35h) | A, B, C |
| logros (100%, 45/45) | A, B, C |
| rango de fechas jugado (05/11/2026 → 28/11/2026) y año | A, C |
| descripción | C |
| **media de puntajes** = (Metacritic + OpenCritic + Mi score) / 3, 1 decimal (96.7) | A, B (2 sitios), C |
| portada | A, B, C (`./cover.jpg`) |

Los puntajes individuales NO se muestran: solo la media.

## Estilo (igual que la página)
Fondo `#050812`, fuente monoespaciada (JetBrains Mono 400–800), azul `#2f8bff`, cian `#22d3ee`, verde `#2bff55`
(puntajes), dorado `#ffd84a` (estado Completado / logros), bordes `rgba(120,170,255,.3)`.

## Cómo generar el PNG
Recomendado en servidor (Playwright/Puppeteer, Chrome): abrir el HTML con viewport 1080×1920, esperar a
`document.fonts.ready` y a que cargue la portada, y hacer `page.screenshot({ type: 'png' })`. Los diseños usan
`filter: blur`, `-webkit-text-stroke` y `perspective`, que funcionan bien en Chrome; `html-to-image` en el
navegador puede fallar con alguno de ellos, así que hay que probarlo si se usa.
La portada debe venir del mismo origen o con CORS permitido para que no "manche" el canvas.
