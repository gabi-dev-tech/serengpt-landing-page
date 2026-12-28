# Landing de SerenGPT

Landing inmersiva con three.js. Sigue `PROMPT.md` y se construye por fases.

**Estado:** las seis fases y el rediseño del 28/12/2026 están terminados. No está publicada. Antes de hacerlo, mira «Pendiente» y «Publicar».

## Comandos

Necesita Node 22.12 o posterior.

```
npm install
npm run dev          abre la landing en el idioma del navegador
npm run build        compila en dist/, lista para cualquier hosting estático
npm run preview      abre la versión compilada
npm run build:model  convierte modelo-stl/ en public/models/maletin.glb
npm run test:model   comprueba que ninguna pieza atraviesa a otra (unos diez minutos)
npm run typecheck    revisa los tipos
```

Las direcciones de la landing son `/es/`, `/fr/` y `/en/`. Las páginas de prueba solo existen en desarrollo:

| Página | Para qué | Opciones en la dirección |
|---|---|---|
| `/pruebas/aspecto.html` | Ver materiales y luz en los ocho encuadres. Flechas o botones para cambiar | `?seccion=1..8`, `&zoom=3`, `&mira=x,y,z` |
| `/pruebas/reserva.html` | Volver a generar las imágenes de reserva, las de compartir, el icono de teléfono y el dibujo de la carga. Se guardan solas en `public/` | |
| `/pruebas/modelo.html` | Mover la tapa, el cierre y cada solapa | `?vista=cerrado\|abierto\|ranuras\|medio\|desplegado\|trasera`, `&portfolio=1..5`, `&mascaras`, `&quieto` |

Para probar en el teléfono: `npm run dev -- --host` y abre en él la dirección «Network», con los dos equipos en la misma red.

La landing baja la calidad sola si los cuadros tardan. Con `?calidad=alta` se queda siempre en la máxima.

## Diseño

La idea es **«de línea a materia»**: todo aparece primero como línea fina y después toma cuerpo.

- **Carga.** El maletín se traza a línea roja en el lugar exacto que va a ocupar. Cuando la escena está lista, el cuero lo llena de abajo hacia arriba. A la vez, el título de la portada pasa de fino a grueso y el botón, de contorno a relleno. Si la red es lenta, el trazado avanza cada vez más despacio. Si alguien hace scroll, el dibujo se retira.
- **Títulos.** Manrope, todos del mismo tamaño y con el mismo grosor (500). En cada sección entran finos (200) y engrosan al llegar.
- **Composición.** El texto se apoya abajo a la izquierda y el objeto tiene su propio espacio: nada tapa el texto en ningún punto del recorrido (medido en 30 puntos a 1920 × 945, y en reposo desde el móvil hasta 2560 px). Solo cambian de lugar los textos de las secciones 4 y 7, porque ahí el portfolio ocupa esa esquina.
- **Cabecera e índice.** Sin cajas. Los idiomas van junto al logo, porque a la derecha pasan los portfolios abiertos. El índice son cinco líneas con los números de las pestañas; la de la herramienta actual es más larga.
- **Color.** El azul `#212739` se sustituyó por grafito `#1d1b1c`. **En la app, `--color-ink` sigue siendo el azul.** Si se quiere igualar, el cambio va en el SCSS de la app.

El dibujo de la carga sale del modelo 3D y pesa 2 KB. **Hay que rehacerlo si cambia el modelo o la cámara de la portada:** `/pruebas/reserva.html`, botón «Solo el dibujo de la carga».

## Cómo se muestra según el equipo

La elección se hace antes de pintar y se repite si algo cambia: girar el teléfono, ampliar la página o tocar los ajustes del sistema. Siempre conserva la sección.

| Modo | Cuándo | Qué se ve |
|---|---|---|
| Animado | Lo normal | El recorrido completo |
| Quieto | Movimiento reducido en el sistema | Cada sección con su portfolio ya abierto, sin viaje de cámara y con un fundido corto |
| Quieto, con imágenes | Sin WebGL, si el modelo no carga, si la tarjeta gráfica se pierde tres veces o si no llega a 10 cuadros por segundo con la calidad mínima | Lo mismo, con una imagen fija por sección |
| Plano | Sin JavaScript, zoom de 300 % o más, letra del teléfono muy agrandada, estilos de lectura propios o pantallas diminutas | Un documento normal: texto e imagen, sin nada fijo |

Las imágenes de reserva salen de la propia escena. El navegador solo las descarga si las necesita. **Hay que generarlas de nuevo si cambia el modelo, la luz, un encuadre, el título de la portada o los textos de las ilustraciones (`art`):** `npm run dev`, abre `/pruebas/reserva.html` y pulsa el botón. El mismo botón rehace las imágenes para compartir (`public/compartir/`).

## Qué se cambia y dónde

- **Enlaces:** `src/config.ts`. Hay una clave por enlace y por herramienta.
- **Textos:** `src/i18n/es.json`, `fr.json` y `en.json`. Incluyen los textos de las ilustraciones (`art`). El tamaño de los títulos se recalcula solo al compilar.
- **Color grafito:** `--color-ink` en `src/styles/tokens.css` para la página. En la escena está en `src/scene/sections.ts` (textos y fondo de la sección 5), `src/scene/content.ts` (ilustraciones) y `src/scene/assembly.json` (portfolio 4). Después hay que regenerar las imágenes.
- **Tiempos de la carga:** las constantes del principio de `src/drawing.ts`.
- **Ritmo del recorrido:** los altos de cada sección son `--largo` en `src/styles/page.css`. Qué hace cada pieza en cada tramo está en `WINDOWS`, en `src/sections/score.ts`.
- **Dominio:** `site` en `src/config.ts`. Se usa en `canonical`, `hreflang`, la imagen para compartir, `sitemap.xml` y `robots.txt`.
- **Título, descripción y texto de la imagen para compartir:** `meta` en cada archivo de `src/i18n`.
- **Video de inicio:** `intro` en `src/config.ts`. Con `enabled: false` se apaga. Para volver a verlo, borra `serengpt-intro` del almacenamiento del navegador o abre una ventana privada.
- **Subcarpeta:** si no se publica en la raíz, compila con la variable `BASE=/carpeta/`.

## Dónde está cada cosa

| Archivo | Qué hace |
|---|---|
| `src/page/render.ts` | Escribe el HTML de cada idioma al compilar, con sus metadatos, y también `sitemap.xml` y `robots.txt` |
| `src/styles/page.css` | Composición de las ocho secciones, cabecera, índice y pie |
| `src/main.ts` | Elige el modo, carga la escena, lleva la sección activa, el índice y el teclado |
| `src/page/modes.ts` | Los tres modos y cuándo toca cada uno |
| `src/page/reserva.json` | Dónde va cada imagen de reserva. Lo escribe `/pruebas/reserva.html` |
| `src/sections/journey.ts` | Une el scroll con la página: títulos, círculo de color, saltos con el índice |
| `src/sections/score.ts` | La partitura: qué se le pide a cada pieza en cada punto del recorrido |
| `src/sections/playhead.ts` | Hace que textos, color y cámara esperen a las piezas |
| `src/sections/wipe.ts`, `reading.ts` | Cuándo cambia el color y dónde se lee cada sección |
| `src/intro.ts` | Video de inicio y vuelo del logo a la cabecera |
| `src/drawing.ts` | Dibujo a línea del maletín durante la carga y cómo se llena de cuero |
| `public/plano.json` | Los trazos de ese dibujo. Lo escribe `pruebas/plano.ts` |
| `src/scene/landing.ts` | Lleva el recorrido a la escena: cámara, balanceo, calidad y dibujo solo cuando algo cambia |
| `src/scene/choreography.ts` | Coloca maletín y portfolios según lo que salió cada uno |
| `src/scene/backdrop.ts` | Desenfoque del maletín del fondo |
| `src/scene/framing.ts` | Encuadres y viajes de cámara, en horizontal y en vertical |
| `src/scene/content.ts` | Ilustraciones sobre los cinco portfolios y cómo se componen |
| `src/scene/assembly.json` | Posiciones, ejes y ángulos del ensamblado. Lo usan el conversor, la página y la prueba |
| `scripts/build-model.mjs` | Suelda, separa piezas, calcula normales y máscaras, arma la jerarquía y comprime |
| `src/scene/joints.ts` | Resortes, topes y bloqueos entre piezas |
| `src/scene/path.ts` | Recorrido de un portfolio desde su ranura hasta fuera |
| `src/scene/rig.ts` | Carga el GLB y mueve sus nodos |
| `src/scene/textures.ts` | Genera el grano del cuero, la tela y el latón en la tarjeta gráfica |
| `src/scene/materials.ts` | Cuero, gamuza, hilo, latón y cartón entelado |
| `src/scene/studio.ts` | Paneles de luz, luces directas y sombra de contacto |
| `src/scene/sections.ts` | Cámara, poses, colores y luz de las ocho secciones |
| `src/scene/stage.ts` | Junta todo lo anterior y dibuja |
| `src/scene/breathe.ts` | Pausas entre los pasos de la carga, para que la página responda mientras se prepara la escena |

## Cifras medidas

| Qué | Límite | Medido |
|---|---|---|
| Modelo | 350 KB | 301 KB |
| Texturas | 400 KB | 0 KB, se generan al cargar |
| JavaScript, comprimido | 260 KB | 243 KB: 6 iniciales; 46 del recorrido, con GSAP, y 191 de la escena se piden después del primer pintado |
| Imágenes de reserva | | 0.4 MB en vertical y 0.7 MB en horizontal, solo si no hay escena 3D |
| Imagen para compartir | | 3 de unos 78 KB, 1200 × 630 |
| Dibujo de la carga | | 2 KB |
| LCP, móvil 4G simulado | 2.0 s | 1.7 s |
| CLS | 0.05 | 0 |
| Lighthouse móvil: accesibilidad, buenas prácticas y SEO | 95 | 100, 100 y 100 en los tres idiomas |
| Lighthouse móvil: rendimiento | 85 | Entre 88 y 95, **con una tarjeta gráfica simulada e instantánea** (ver abajo) |
| Video de inicio | | 77 KB, solo en la primera visita |
| Primera carga completa | 1.2 MB | 0.7 MB |
| Dibujos con la página quieta | 0 | 0 |
| Triángulos | unos 40 000 | 40 078 |
| Diferencia entre el GLB y los STL | | 0.007 mm como máximo |

El rendimiento se midió en un servidor sin tarjeta gráfica, sustituyéndola por una que no tarda nada. Es la parte que depende del código de la página. Una tarjeta real suma su propio tiempo, así que la cifra que vale es la de un equipo de verdad: `npm run build`, `npm run preview` y, en Chrome, Herramientas para desarrolladores > Lighthouse > Móvil.

## Texturas

Ninguna es descargada ni de terceros. El cuero, la tela y el latón son ruido periódico calculado en `textures.ts`: 1024 px los dos primeros y 512 px el último.

## Cambios respecto a PROMPT.md

| Cambio | Por qué |
|---|---|
| El GLB no lleva UV. La proyección de caja se calculará en el shader, también en milímetros | Con UV pesaba 437 KB y superaba el límite |
| Cada vértice lleva una máscara: costura o grabado, canto e interior | Permite dar un material distinto a cada zona sin partir la malla |
| Las piezas tienen un tope en su posición cerrada y rebotan hacia afuera | Con los resortes pedidos se pasaban unos 5° y atravesaban la base |
| La segunda solapa espera a que la primera pase de 60° (portfolio 2), 70° (3) u 80° (4) | Antes de esos ángulos se cruzan |
| La tapa espera a que el cierre baje de 5°; los portfolios esperan a que la tapa pase de 130° | Lo mismo, aunque se haga scroll muy rápido |
| Al cargar se verá el video del logo, solo la primera vez y sin bloquear la página | Decisión del 23/12/2026. Reemplaza «sin pantalla de carga». Dura 2.3 s (el original, 5.5), sin sonido, y se puede saltar con el botón, con Escape o al hacer scroll |
| Enlaces a las páginas reales de serengpt.ai por idioma. Las herramientas y el botón principal van a `/{idioma}/onboarding` | Decisión del 23/12/2026 |
| Las texturas se generan en la tarjeta gráfica en lugar de ir en KTX2 | No pesan nada en la descarga. Solo el decodificador de KTX2 sumaba unos 300 KB |
| La sombra de contacto se calcula con una fórmula, sin mapa de sombras | Es más suave, más barata y sirve para cualquier altura |
| Las caras planas de la manija y del cierre se sombrean con una curvatura leve | Planas reflejaban un solo tono y parecían pintura |
| Los cartones se dibujan un 7 % más oscuros que su color de marca | Compensa la luz del estudio y en pantalla queda más cerca del color de la marca |
| Rediseño: ningún título va detrás del objeto, y todos miden lo mismo, con un tope de 6rem | Pedido del 28/12/2026. En la portada, el maletín tapaba hasta un 12 % del texto al empezar el scroll. Ahora es 0 % en los 30 puntos medidos |
| Rediseño: el azul `#212739` pasa a grafito `#1d1b1c` | Pedido del 28/12/2026. Combina mejor con el rojo de la marca y con el cuero |
| Rediseño: el maletín se traza a línea mientras carga | La espera muestra lo que viene, en su sitio, en lugar de un hueco |
| En la sección 5 el maletín está más abajo y más lejos | Quedaba detrás del logo |
| Cabecera e índice toman el color del texto de cada sección, salvo en la roja, donde van en casi negro | Sin la píldora blanca, así cumplen AA: el blanco sobre ese rojo da 4.1:1 y el casi negro, 4.8:1 |
| El índice lateral son líneas con número, no pestañas de archivo | Rediseño del 28/12/2026. El actual se distingue por el largo de la línea, no solo por el color |
| En vertical, la cámara calcula la distancia según el hueco que deja el texto | El objeto llena el espacio en cualquier teléfono y en los tres idiomas |
| Textos, color y cámara esperan a las piezas | Con un scroll rápido, el título entraba encima del maletín. Ahora entra cuando el portfolio ya está en su sitio |
| La cámara y el maletín siguen al portfolio, no al scroll | A cualquier velocidad hay sitio y nada se cruza |
| El cierre mide 200vh, no 100vh | El recorrido termina a mitad de la última sección: con 100vh la tapa no tenía scroll para bajar |
| El índice y los enlaces directos cortan con un fundido de 0.17 s | Recorrer cinco secciones de golpe mareaba y tardaba |
| Cabecera e índice se duplican, ocultos para lectores de pantalla, mientras crece el círculo | Es lo que permite que cambien de color justo en su borde |
| Hay una página plana para zoom alto, letra muy grande y pantallas diminutas | La composición fija no cabía y los textos se encimaban. WCAG pide que se pueda leer con zoom de 400 % |
| En el teléfono apaisado, el índice va debajo de la cabecera y más compacto | Pisaba el botón y parte de los textos |
| Al saltar con el índice, el foco va al título de la sección | El lector de pantalla dice a dónde se llegó |
| Con el ahorro de datos del navegador no se muestra el video de inicio | Son 77 KB que esa persona pidió no gastar |
| En la primera visita, la escena se pide cuando el video ya puede reproducirse entero | Compitiendo por la red, el LCP pasaba de 1.7 a 3.4 s |
| `x-default` apunta a `/en/`, no a la raíz | La raíz solo redirige y no se indexa. El inglés es el idioma de reserva |

## Revisión final (PROMPT.md, sección 12)

| Punto | Resultado |
|---|---|
| La tapa, el cierre, la manija y los portfolios se mueven sobre sus ejes, sin cruces | Sí. `npm run test:model` mide el volumen real de intersección: cero en todo el recorrido, a tres velocidades, en los dos sentidos y con saltos al azar |
| Cada herramienta tiene su portfolio, su color y su ángulo de cámara | Sí |
| Los títulos se leen completos en los tres idiomas a 1440, 1024 y 390 px | Sí, medidos palabra por palabra. Ningún objeto tapa texto |
| Volver atrás deja todo igual, y saltar con el índice no rompe la escena | Sí, comparado imagen contra imagen |
| Contraste AA en las ocho secciones, incluida la cabecera | Sí. El blanco sobre el rojo de la sección 3 da 4.1:1 y solo se usa en texto grande o en negrita |
| Sin errores en la consola ni enlaces fuera de `src/config.ts` | Sí |
| Presupuesto de la sección 10 | Sí, salvo los cuadros por segundo y el rendimiento con una tarjeta gráfica real, que faltan medir |
| `npm run build` funciona desde cero y `dist/` se ve igual que en desarrollo | Sí, comparado imagen contra imagen |

## Publicar

`dist/` sirve en cualquier hosting estático. Conviene:

1. **Revisar el dominio.** `site` dice `https://serengpt.ai`, y la landing usa `/es/`, `/fr/` y `/en/`. Si la app ya usa esas direcciones, hay que decidir dónde va cada una antes de subir nada.
2. **Juntar `robots.txt` y `sitemap.xml`** con los que ya tenga el dominio. No subas estos encima. En una subcarpeta, `robots.txt` no tiene efecto.
3. **Activar la compresión** (gzip o brotli) para HTML, CSS, JS y SVG, y guardar en caché por un año lo que está en `assets/`.
4. **Comprobar la imagen para compartir** pegando el enlace en un chat. Solo funciona con la página ya publicada, porque la dirección es absoluta.

## Pendiente

- Medir la fluidez en equipos reales: 60 cuadros por segundo en escritorio y 45 en móvil.
- Revisión del francés y el inglés por una persona, incluidos los textos nuevos: interfaz, descripción, imagen para compartir e ilustraciones.
- Probar en un iPhone con Safari y en Firefox: aquí solo se pudo probar con Chrome.
- Enlaces propios de cada herramienta: de momento todos van a `/{idioma}/onboarding`.
