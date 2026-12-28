# Landing de SerenGPT

Landing inmersiva con three.js. Sigue `PROMPT.md` y se construye por fases.

**Estado:** fase 3 de 6 terminada. La página está completa en español, francés e inglés, sin animación entre secciones.

## Comandos

Necesita Node 22.12 o posterior.

```
npm install
npm run dev          abre la landing en el idioma del navegador
npm run build        compila en dist/, lista para cualquier hosting estático
npm run preview      abre la versión compilada
npm run build:model  convierte modelo-stl/ en public/models/maletin.glb
npm run test:model   comprueba que ninguna pieza atraviesa a otra (alrededor de un minuto)
npm run typecheck    revisa los tipos
```

Las direcciones de la landing son `/es/`, `/fr/` y `/en/`. Las páginas de prueba solo existen en desarrollo:

| Página | Para qué | Opciones en la dirección |
|---|---|---|
| `/pruebas/aspecto.html` | Ver materiales y luz en los ocho encuadres. Flechas o botones para cambiar | `?seccion=1..8`, `&zoom=3`, `&mira=x,y,z` |
| `/pruebas/modelo.html` | Mover la tapa, el cierre y cada solapa | `?vista=cerrado\|abierto\|ranuras\|medio\|desplegado\|trasera`, `&portfolio=1..5`, `&mascaras`, `&quieto` |

## Qué se cambia y dónde

- **Enlaces:** `src/config.ts`. Hay una clave por enlace y por herramienta.
- **Textos:** `src/i18n/es.json`, `fr.json` y `en.json`. Incluyen los textos de las ilustraciones (`art`). El tamaño de los títulos se recalcula solo al compilar.
- **Dominio:** `site` en `src/config.ts`. Se usa en `canonical` y `hreflang`.
- **Video de inicio:** `intro` en `src/config.ts`. Con `enabled: false` se apaga. Para volver a verlo, borra `serengpt-intro` del almacenamiento del navegador o abre una ventana privada.
- **Subcarpeta:** si no se publica en la raíz, compila con la variable `BASE=/carpeta/`.

## Dónde está cada cosa

| Archivo | Qué hace |
|---|---|
| `src/page/render.ts` | Escribe el HTML de cada idioma al compilar |
| `src/styles/page.css` | Composición de las ocho secciones, cabecera, índice y pie |
| `src/main.ts` | Sección activa, índice, teclado y carga de la escena |
| `src/intro.ts` | Video de inicio y vuelo del logo a la cabecera |
| `src/scene/landing.ts` | Une la escena con la página |
| `src/scene/framing.ts` | Encuadre en pantallas horizontales y verticales |
| `src/scene/content.ts` | Ilustraciones sobre los cinco portfolios |
| `src/scene/assembly.json` | Posiciones, ejes y ángulos del ensamblado. Lo usan el conversor, la página y la prueba |
| `scripts/build-model.mjs` | Suelda, separa piezas, calcula normales y máscaras, arma la jerarquía y comprime |
| `src/scene/joints.ts` | Resortes, topes y bloqueos entre piezas |
| `src/scene/path.ts` | Recorrido de un portfolio desde su ranura hasta fuera |
| `src/scene/rig.ts` | Carga el GLB y mueve sus nodos |
| `src/scene/textures.ts` | Genera el grano del cuero, la tela y el latón en la tarjeta gráfica |
| `src/scene/materials.ts` | Cuero, gamuza, hilo, latón y cartón entelado |
| `src/scene/studio.ts` | Paneles de luz, luces directas y sombra de contacto |
| `src/scene/sections.ts` | Cámara, poses, colores y luz de las ocho secciones |
| `src/scene/stage.ts` | Junta todo lo anterior. Lo usará la landing |

## Cifras medidas

| Qué | Límite | Medido |
|---|---|---|
| Modelo | 350 KB | 301 KB |
| Texturas | 400 KB | 0 KB, se generan al cargar |
| JavaScript, comprimido | 260 KB | 188 KB: 2.5 iniciales y 185 de la escena, que se piden después del primer pintado. Falta GSAP |
| Video de inicio | | 168 KB, solo en la primera visita |
| Primera carga completa | 1.2 MB | 0.7 MB |
| Triángulos | unos 40 000 | 40 078 |
| Diferencia entre el GLB y los STL | | 0.007 mm como máximo |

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
| Al cargar se verá el video del logo, solo la primera vez y sin bloquear la página | Decisión del 23/12/2026. Reemplaza «sin pantalla de carga». Dura 5.5 s, sin sonido, y se puede saltar con el botón, con Escape o al hacer scroll |
| Enlaces a las páginas reales de serengpt.ai por idioma. Las herramientas y el botón principal van a `/{idioma}/onboarding` | Decisión del 23/12/2026 |
| Las texturas se generan en la tarjeta gráfica en lugar de ir en KTX2 | No pesan nada en la descarga. Solo el decodificador de KTX2 sumaba unos 300 KB |
| La sombra de contacto se calcula con una fórmula, sin mapa de sombras | Es más suave, más barata y sirve para cualquier altura |
| Las caras planas de la manija y del cierre se sombrean con una curvatura leve | Planas reflejaban un solo tono y parecían pintura |
| Los cartones se dibujan un 7 % más oscuros que su color de marca | Compensa la luz del estudio y en pantalla queda más cerca del color de la marca |
| Portada y Job Fitness pueden pasar de 16rem en pantallas grandes | A 1920 px el tope dejaba el título chico frente al maletín |
| Los títulos de las secciones 2, 5, 7 y 8 no pisan el cuero | Tinta sobre cuero da 1.7:1 y no se lee |
| En la sección 5 el maletín está más abajo y más lejos | Quedaba detrás del logo |
| El selector de idioma y el botón van en una píldora blanca | Así cumplen AA sobre los ocho fondos, incluidos el rojo y el burdeos |
| En vertical, la cámara calcula la distancia según el hueco que deja el texto | El objeto llena el espacio en cualquier teléfono y en los tres idiomas |

## Pendiente

- Revisión del francés y el inglés por una persona, incluidos los textos nuevos: interfaz, descripción e ilustraciones.
- Imagen para compartir por idioma (fase 6) e imágenes de reserva sin WebGL (fase 5).
