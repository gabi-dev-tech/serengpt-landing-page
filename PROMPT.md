# Prompt: landing inmersiva de SerenGPT (three.js)

Construye en esta carpeta la landing de SerenGPT, una plataforma de búsqueda de empleo para el mercado laboral suizo. La página cuenta una sola historia: un maletín de cuero se abre, dentro hay cinco portfolios, y cada portfolio es una de las cinco primeras herramientas de la plataforma. El visitante controla la historia con el scroll.

Objetivo de la página: que quien busca trabajo en Suiza entienda en menos de un minuto qué resuelve SerenGPT y pulse el botón para empezar.

Trabaja por fases (sección 11). Al final de cada una, abre la página en un navegador, saca capturas en 1440×900 y 390×844, compáralas con `referencia/storyboard.png` y corrige antes de seguir.

---

## 1. Qué hay en la carpeta

| Ruta | Qué es |
|---|---|
| `modelo-stl/` | Las piezas del maletín en STL, en milímetros y con Z hacia arriba |
| `referencia/ensamblado.png` | Cómo queda el maletín bien armado, cerrado y abierto, y los portfolios desplegados |
| `referencia/storyboard.png` | Encuadre, color y texto de las ocho secciones en escritorio. Es un boceto de composición: los materiales y la luz finales deben ser mucho mejores |
| `marca/` | Logos, símbolo, fuente Manrope y `globals.scss` con los tokens de la app |

No uses `00_prueba_bisagra.stl`: es una prueba de impresión, no una pieza del maletín.

## 2. Stack

- Vite + TypeScript, sin framework de interfaz.
- `three` importado por módulos, `gsap` con `ScrollTrigger`. Nada más en tiempo de ejecución salvo que lo justifiques.
- Scroll nativo del navegador. La suavidad sale de `scrub` y de los resortes de la escena, no de secuestrar el scroll.
- Salida estática en `dist/`, desplegable en cualquier hosting.
- `npm run dev`, `npm run build` y `npm run build:model` (convierte los STL en un GLB).

Estructura sugerida:

```
LandingPage/
  index.html  es/  fr/  en/
  src/config.ts          enlaces y opciones
  src/i18n/{es,fr,en}.json
  src/scene/             escena, materiales, cámara, portfolios
  src/sections/          línea de tiempo de cada sección
  src/styles/            tokens y estilos
  scripts/build-model.mjs
  public/models/maletin.glb
```

## 3. Modelo 3D

### 3.1 Conversión

Los STL no traen materiales, UV, jerarquía ni articulaciones. `scripts/build-model.mjs` debe:

1. Leer cada STL y soldar vértices.
2. Separar cada archivo de portfolio en sus piezas por conectividad. Cada uno trae la base y las solapas en una sola malla.
3. Calcular normales con ángulo de quiebre de 32°, para que las curvas se vean suaves y los cantos sigan marcados.
4. Generar UV por proyección de caja en milímetros, para que el grano del cuero tenga la misma escala en todas las piezas.
5. Crear la jerarquía de nodos con los pivotes de abajo.
6. Exportar un único GLB con compresión Meshopt. Son unos 40 000 triángulos en total: no hace falta simplificar la malla. Objetivo: menos de 350 KB.

### 3.2 Ensamblado

Valores en el sistema del STL (milímetros, Z arriba, el frente mira a −Y). Mételo todo en un grupo raíz con `rotation.x = -90°` y `scale = 0.01`, de modo que 100 mm son 1 unidad de three.js y el frente mira a +Z. La rotación se aplica antes que la posición, como en `Object3D`.

| Pieza | Rotación | Posición | Padre |
|---|---|---|---|
| `01_cuerpo` | ninguna | (0, 0, 0) | raíz |
| `02_tapa` | x = 180° | (0, 0.2, 87.6) | bisagra |
| `03_manija` | x = −90° | (0, −6.09, 95.3) | bisagra |
| `04_base_manija_x2` | ninguna | (22, −2.09, 87.6) y (−22, −2.09, 87.6) | bisagra |
| `05_cierre_giratorio` | x = −90° | (0, −32.94, 42) | raíz |

- **Bisagra de la tapa:** eje paralelo a X que pasa por (y = 26.39, z = 84.2). Cerrada en 0°. Se abre girando en X en sentido negativo, hasta −135°. Con menos de 130° el portfolio 5 choca con la tapa al salir.
- **Cierre:** gira sobre su propio eje Y. En 90° queda horizontal y bloquea la tapa. En 0° queda vertical y pasa por la muesca. Tiene que girar antes de que la tapa se mueva.

### 3.3 Portfolios dentro del maletín

El cuerpo tiene cinco ranuras con separadores. El portfolio 1 va adelante y el 5 atrás. Cada uno necesita un grupo con esta posición y rotación, y dentro la malla desplazada por el centro con signo negativo:

| Portfolio | Archivo | Posición del grupo | Rotación | Centro de la pieza plegada |
|---|---|---|---|---|
| 1 | `06_portfolio1_diptico` | (0, −20.99, 43.35) | x = 90° | (48.81, 0, 2.5) |
| 2 | `07_portfolio2_sobre` | (0, −12.09, 43.25) | x = 90° | (0, 11.35, 3.6) |
| 3 | `08_portfolio3_triptico` | (0, −2.09, 43.2) | x = 90°, z = 180° | (0, −9.86, 3.6) |
| 4 | `09_portfolio4_cuatro_solapas` | (0, 7.91, 43.2) | x = 90° | (0, 3.21, 3.6) |
| 5 | `10_portfolio5_doble_puerta` | (0, 16.81, 43.35) | x = 90° | (0, 0, 2.5) |

Para sacarlos, súbelos en Z al menos 90 mm antes de girarlos o abrirlos. El 3 va guardado cabeza abajo, así que da media vuelta en el aire al salir. Su número queda mirando hacia atrás: ponle un «3» impreso en la cara frontal de la pestaña.

### 3.4 Solapas

En el STL los portfolios vienen abiertos y planos: esa pose es 0°. Los ejes están en las coordenadas propias de cada archivo.

| Portfolio | Solapa | Eje y punto | Ángulo plegado | Orden al abrir |
|---|---|---|---|---|
| 1 | tapa (lado −X) | paralelo a Y por (x 0, z 2.5) | +180° | 1 |
| 2 | superior | paralelo a X por (y 39.11, z 3.6) | +180° | 1 |
| 2 | inferior | paralelo a X por (y −26.3, z 2.5) | −180° | 2 |
| 3 | superior | paralelo a X por (y 26.65, z 3.6) | +180° | 1 |
| 3 | inferior | paralelo a X por (y −40.75, z 2.5) | −180° | 2 |
| 4 | superior e inferior | paralelo a X por (y 33.3, z 3.6) y (y −33.3, z 3.6) | +180° y −180° | 1 |
| 4 | izquierda y derecha | paralelo a Y por (x −49.11, z 2.5) y (x 49.11, z 2.5) | +180° y −180° | 2 |
| 5 | puerta izquierda y derecha | paralelo a Y por (x −49.11, z 2.5) y (x 49.11, z 2.5) | +180° y −180° | juntas |

El orden importa: las solapas con eje en z 3.6 van por encima de las otras. Al cerrar, invierte el orden. Con estos valores no hay ningún cruce de piezas en todo el recorrido. Si ves alguno, el error está en la jerarquía o en el sentido de giro.

### 3.5 Materiales y luz

- **Maletín:** cuero marrón clásico, base `#6a4128`. Grano fino en el mapa de normales, rugosidad irregular entre 0.45 y 0.65, y un barniz muy leve. Cantos algo más claros, como cuero usado. Interior más oscuro y mate, tipo gamuza.
- **Costuras:** ya vienen grabadas en la malla. Dales un tono más claro que el cuero para que se lean.
- **Manija, bases y cierre:** latón envejecido, base `#b8935a`, metálico, rugosidad 0.35.
- **Portfolios:** cartón entelado mate, cada uno de un color (sección 5).
- **Texturas:** procedurales o con licencia CC0, 1024 px como máximo y comprimidas en KTX2. Anota el origen en el README.
- **Luz:** entorno PMREM generado en código, una luz principal cálida con sombra, una de relleno y una de contorno. En las secciones oscuras sube el contorno para que el cuero no se pierda en el fondo.
- **Sombra:** de contacto y suave bajo el maletín y bajo cada portfolio que flota.

## 4. Sistema de diseño

`marca/globals.scss` manda en colores, radios, bordes y sombras. Copia a la landing solo los tokens que uses, con sus mismos nombres.

- **Tipografía:** Manrope variable, servida desde el proyecto. Es la única familia.
- **Títulos:** peso 700, interlineado 0.95, tracking −0.045em, tamaño `clamp(3.5rem, 13vw, 16rem)` ajustado por sección y por idioma. Francés e inglés tienen palabras más largas o más cortas: mide el texto y ajusta el tamaño, sin cortar palabras.
- **Texto de apoyo:** entre 1.125 y 1.5rem, 34 caracteres por línea aproximadamente.
- **Controles:** compactos, en forma de píldora, con estados visibles de hover, foco y activo.
- El color a página completa es solo para los fondos de sección. La interfaz se mantiene sobria, como en la app.
- Sin etiquetas en mayúsculas sobre los títulos, sin tarjetas repetidas, sin degradados decorativos y sin fundidos con desplazamiento en cada bloque.

**Contraste.** El rojo `#e44230` con blanco da 4.1:1. Sobre ese fondo usa solo texto de 24 px o más, o de 19 px o más en negrita. Para botones con texto blanco usa `--primary-700` (`#be2817`), que da 6:1.

**Logo.** Usa `marca/logo.svg` en línea, con el color del símbolo y el del texto en variables CSS. Símbolo rojo con texto tinta en fondos claros, símbolo rojo con texto blanco en fondo tinta, y todo blanco sobre el rojo y el burdeos. En la cabecera puedes ocultar el lema «Finding your way».

## 5. Las ocho secciones

| # | Sección | Fondo | Texto | Portfolio |
|---|---|---|---|---|
| 1 | Portada | `#f7f6f3` surface-warm | `#212739` | guardados |
| 2 | Apertura | `#ffcdc8` primary-200 | `#212739` | asoman las cinco pestañas |
| 3 | Crea tu perfil | `#e44230` primary-600 | `#ffffff` | 1, crema `#f7f6f3` |
| 4 | Crea tu CV | `#ebe7df` map-neutral | `#212739` | 2, rojo `#e44230` |
| 5 | Descubre tus matches | `#212739` color-ink | `#ffffff` | 3, coral `#fc7b6d` |
| 6 | Conoce tu Job Fitness | `#ffaba2` primary-300 | `#470e08` | 4, tinta `#212739` |
| 7 | Explora el mercado laboral | `#470e08` primary-950 | `#ffe4e1` | 5, rosa `#ffcdc8` |
| 8 | Cierre | `#f7f6f3` surface-warm | `#212739` | guardados |

### Qué pasa en cada una

1. **Portada.** Maletín cerrado, de tres cuartos y a ras de suelo. El título está detrás del maletín y el maletín lo tapa en parte, sin que deje de leerse. Un balanceo mínimo sigue al puntero.
2. **Apertura.** El cierre gira, la tapa se levanta y la cámara sube hasta mirar dentro. Las cinco pestañas asoman una tras otra.
3. **Perfil.** El díptico sale, gira y se abre como un libro. Sobre las líneas grabadas de la tapa se escriben los datos. En la base se coloca una foto genérica, sin ninguna persona real.
4. **CV.** Se abre el sobre y sale una hoja de CV que se va componiendo: nombre, experiencia, competencias.
5. **Matches.** Se despliega el tríptico. Tres tarjetas de oferta se levantan desde los tres marcos grabados de la solapa inferior, cada una con su barra de ajuste. La mejor queda más alta.
6. **Job Fitness.** Vista cenital. Las cuatro solapas se abren como una flor y en el centro se dibuja un hexágono de competencias, la misma forma que usa Job Fitness en la app.
7. **Mercado laboral.** Se abren las dos puertas. Sobre la cuadrícula grabada se traza una línea de demanda. En las puertas, un gráfico de barras y una lista corta.
8. **Cierre.** Vuelve el último portfolio, la tapa baja con peso y un rebote corto, y el cierre gira. Queda el maletín listo junto al botón.

**Contenido sobre los portfolios.** Son ilustraciones con el estilo de la app, no datos reales. No muestres cifras del mercado, porcentajes, empresas ni testimonios como si fueran ciertos. Donde haga falta un dato para que se entienda, añade la palabra «Ejemplo» traducida.

Zonas grabadas donde encaja el contenido, en milímetros y en coordenadas de cada archivo:

| Portfolio | Zona | Esquinas (x, y) |
|---|---|---|
| 1 | líneas de la tapa | (−94, −34) a (−9, 26) |
| 3 | tres marcos de la solapa inferior | 22 × 37 cada uno, centros en x −28, 0 y 28, y −73.5 |
| 4 | marco central | (−40, −23) a (40, 23) |
| 5 | cuadrícula central | (−38, −32) a (38, 24) |
| 5 | marcos de las puertas | (−89, −34) a (−58, 26) y (58, −34) a (89, 26) |

## 6. Cámara y poses

Valores en unidades de three.js (Y arriba), para una pantalla 16:9. Son los que producen `referencia/storyboard.png`. Úsalos como punto de partida y afínalos mirando.

| # | Cámara | Mira a | FOV vertical | Maletín: posición, giro en Y |
|---|---|---|---|---|
| 1 | (−2.40, 0.62, 3.85) | (−0.82, 0.60, 0) | 32° | (0, 0, 0), 0° |
| 2 | (0.58, 3.08, 2.22) | (−0.62, 0.64, −0.14) | 36° | (0, 0, 0), 0° |
| 3 | (−0.84, 1.20, 3.65) | (0.04, 0.90, 0.40) | 32° | (1.70, −0.30, −2.50), −28° |
| 4 | (0.90, 0.60, 3.30) | (−0.08, 1.00, 0.40) | 36° | (−1.90, −0.10, −2.30), 30° |
| 5 | (−0.40, 2.30, 3.30) | (0.04, 0.66, 0.40) | 32° | (−2.30, −0.60, −2.60), 20° |
| 6 | (−0.34, 4.30, 0.66) | (−0.34, 0.60, 0.26) | 30° | fuera de cuadro |
| 7 | (−1.30, 1.50, 3.00) | (−0.04, 0.70, 0.30) | 36° | (4.30, 0.30, −4.30), −30° |
| 8 | (2.05, 1.50, 3.52) | (−0.92, 0.58, −0.04) | 30° | (0, 0, 0), 0° |

Pose del portfolio abierto. Rotación en orden `YXZ`. El punto de anclaje es la coordenada del archivo que queda en esa posición:

| Portfolio | Posición | Giro Y | Giro X | Anclaje (mm) | Apertura final |
|---|---|---|---|---|---|
| 1 | (0.78, 0.95, 0.60) | 20° | −10° | (25, 0, 2) | 158° |
| 2 | (−0.62, 1.00, 0.60) | −22° | −14° | (0, 8, 2) | superior 175°, inferior 162° |
| 3 | (0.62, 0.70, 0.40) | 26° | −48° | (0, −45, 2) | superior 126°, inferior 169° |
| 4 | (0, 0.60, 0) | 0° | −82° | (0, 0, 2) | 162° |
| 5 | (0.10, 0.40, 0.40) | −24° | −58° | (0, 0, 2) | 162° |

La apertura se mide desde la posición plegada. 180° sería completamente plano.

Entre secciones la cámara viaja por curvas, nunca en línea recta, y pasa cerca del maletín para que se note la escala. Interpola posición, punto de mira y FOV por separado. En las secciones 3, 4, 5 y 7 el maletín queda desenfocado al fondo.

## 7. Movimiento

**Ritmo del scroll.** Secciones 1 y 8: 100vh. Sección 2: 150vh. Cada portfolio: 220vh con la escena fija, repartidos así:

- 0 a 25 %: sale del maletín y cambia el color de fondo.
- 25 a 55 %: se abre.
- 55 a 85 %: aparece el contenido y la cámara se mueve apenas. Aquí se lee.
- 85 a 100 %: se pliega y vuelve a su ranura mientras asoma el siguiente.

**Realismo.** El scroll marca un objetivo y cada pieza lo persigue con un resorte amortiguado (rigidez cercana a 120, amortiguación cercana a 16). Así las solapas llegan con un pequeño retraso y un rebote mínimo, y todo funciona igual hacia atrás. La tapa pesa más: menos rigidez y más amortiguación. El cierre retrocede unos grados antes de girar. Las hojas se curvan un poco al salir.

**Cambio de color.** El color nuevo nace en la pestaña del portfolio que sale y crece en círculo hasta llenar la pantalla. Hazlo con `clip-path` en una capa detrás del canvas transparente, con el centro calculado a partir de la posición de la pestaña en pantalla. Cambia a la vez el color del texto, de la cabecera y de la luz de relleno.

**Títulos.** Cada línea entra desde una máscara, movida por el scroll, y sale por el lado contrario. En las secciones 1 y 6 el título va detrás del canvas para que el objeto lo tape en parte.

## 8. Textos

Los nombres de las herramientas son los de la app. Todo sale de `src/i18n`, sin textos en el código. Francés e inglés necesitan revisión de una persona antes de publicar.

| # | Español | Francés | Inglés |
|---|---|---|---|
| 1 título | Trabaja en Suiza | Travaillez en Suisse | Work in Switzerland |
| 1 texto | Cinco herramientas para encontrar empleo, en un solo lugar. | Cinq outils pour trouver un emploi, réunis au même endroit. | Five tools to find a job, all in one place. |
| Botón | Empieza ahora | Commencer | Get started |
| 2 título | Ábrelo | Ouvrez-la | Open it |
| 2 texto | Dentro hay cinco portfolios. Cada uno resuelve un paso de tu búsqueda. | À l’intérieur, cinq portfolios. Chacun règle une étape de votre recherche. | Inside are five portfolios. Each one handles a step of your search. |
| 3 título | Crea tu perfil | Créez votre profil | Create your profile |
| 3 texto | Sube tu CV, importa tu LinkedIn o empieza desde cero. | Téléversez votre CV, importez votre LinkedIn ou partez de zéro. | Upload your CV, import your LinkedIn or start from scratch. |
| 4 título | Crea tu CV | Créez votre CV | Build your CV |
| 4 texto | Completa tu información y genera un CV que destaque tu experiencia y tus fortalezas. | Complétez vos informations et générez un CV qui met en valeur votre expérience et vos points forts. | Complete your details and generate a CV that highlights your experience and strengths. |
| 5 título | Descubre tus matches | Découvrez vos matchs | Discover your matches |
| 5 texto | Compara tu perfil con oportunidades seleccionadas por la IA. | Comparez votre profil aux offres sélectionnées par l’IA. | Compare your profile with opportunities selected by AI. |
| 6 título | Conoce tu Job Fitness | Découvrez votre Job Fitness | Know your Job Fitness |
| 6 texto | Identifica tus fortalezas y las habilidades que te harán avanzar. | Identifiez vos points forts et les compétences qui vous feront progresser. | Identify your strengths and the skills that will move you forward. |
| 7 título | Explora el mercado laboral | Explorez le marché du travail | Explore the job market |
| 7 texto | Consulta la demanda y las tendencias de tu puesto objetivo. | Consultez la demande et les tendances du poste que vous visez. | See demand and trends for your target role. |
| 8 título | Listo para salir | En route | Ready to go |
| 8 texto | Tu próximo trabajo en Suiza empieza aquí. | Votre prochain emploi en Suisse commence ici. | Your next job in Switzerland starts here. |

## 9. Navegación, enlaces e idiomas

- **Enlaces:** todos los botones y enlaces externos van a `https://serengpt.ai`. La dirección está una sola vez en `src/config.ts`, con una clave por enlace (`primary`, `login`, `privacy`, `contact` y una por herramienta), para poder cambiarlos después sin tocar nada más.
- **Cabecera fija:** logo a la izquierda y, a la derecha, una píldora con el selector de idioma y el botón. Cambia de color con la sección.
- **Índice lateral:** cinco pestañas con forma de separador de archivo, como las de los portfolios, numeradas del 1 al 5. Llevan a cada herramienta y marcan la actual.
- **Pie:** © 2026 SerenGPT, privacidad y contacto, junto a la sección 8.
- **Idiomas:** `/es/`, `/fr/` y `/en/`, cada uno con su HTML ya escrito al compilar, `lang`, título, descripción, imagen para compartir y `hreflang`. La raíz lleva al idioma del navegador y, si no es ninguno de los tres, a inglés.

## 10. Rendimiento, móvil y accesibilidad

**Presupuesto**

| Qué | Límite |
|---|---|
| JavaScript inicial, comprimido | 260 KB |
| Modelo | 350 KB |
| Texturas | 400 KB |
| Primera carga completa | 1.2 MB |
| LCP en móvil 4G simulado | 2.0 s |
| CLS | 0.05 |
| Lighthouse móvil: rendimiento / accesibilidad | 85 / 95 |

- El título de la portada es HTML y se pinta antes que el 3D. El maletín entra cuando está listo, sin pantalla de carga.
- Dibuja solo cuando algo cambia. Con la página quieta o la pestaña oculta, cero fotogramas.
- Limita el `devicePixelRatio` a 2 en escritorio y 1.5 en móvil. Si bajan los fotogramas, reduce primero la sombra y el desenfoque.
- Objetivo: 60 fps en un portátil normal y 45 o más en un móvil de gama media.

**Móvil.** Composición propia: texto arriba, objeto abajo, sin solaparse, con la cámara más lejos. Secciones de portfolio a 170vh. El índice lateral pasa a una barra inferior pequeña. Usa `svh` para que la barra del navegador no provoque saltos.

**Accesibilidad**

- Todo el contenido está en HTML real y en orden, con un solo `h1`. El canvas lleva `aria-hidden`.
- Se recorre entera con teclado y el foco siempre se ve. El índice lateral funciona con Enter.
- Con `prefers-reduced-motion`, cada sección muestra el portfolio ya abierto, sin viaje de cámara, y el color cambia con un fundido corto.
- Sin WebGL o si falla el modelo, se muestra una imagen fija por sección, generada desde la propia escena.

## 11. Plan de trabajo

1. **Modelo.** Script de conversión, GLB y una página de prueba con controles para la tapa, el cierre y cada solapa. Termina cuando coincide con `referencia/ensamblado.png` y nada se cruza.
2. **Aspecto.** Cuero, latón, portfolios y luz. Termina cuando una captura fija del maletín parece una foto de producto sobre los ocho fondos.
3. **Página sin animar.** HTML, tokens, textos en tres idiomas y las ocho secciones con su encuadre fijo. Termina cuando se lee y se entiende sin mover nada.
4. **Movimiento.** Línea de tiempo de scroll, resortes, cámara y cambio de color. Termina cuando se recorre fluida hacia adelante, hacia atrás y a saltos.
5. **Móvil y accesibilidad.** Composición vertical, teclado, movimiento reducido e imágenes de reserva.
6. **Ajuste final.** Presupuesto de rendimiento, SEO, README y revisión completa.

## 12. Revisión final

- [ ] La tapa, el cierre, la manija y los cinco portfolios se mueven sobre sus ejes reales, sin cruces.
- [ ] Cada herramienta tiene su portfolio, su color y su ángulo de cámara.
- [ ] Los títulos se leen completos en los tres idiomas en 1440, 1024 y 390 px de ancho.
- [ ] El scroll hacia atrás deja todo igual que hacia adelante. Saltar con el índice no rompe la escena.
- [ ] El contraste cumple AA en las ocho secciones, incluida la cabecera.
- [ ] No hay errores en la consola ni enlaces fuera de `src/config.ts`.
- [ ] El presupuesto de la sección 10 se cumple, con las cifras medidas en el README.
- [ ] `npm run build` funciona desde cero y `dist/` se ve igual que en desarrollo.

Si algo de este documento no funciona al verlo en pantalla, cámbialo y anota qué cambiaste y por qué. Lo que no se cambia: el maletín de cuero marrón, los cinco portfolios con su herramienta, Manrope, los tokens de la marca y los textos.
