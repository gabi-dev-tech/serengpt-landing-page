# Landing de SerenGPT

Landing inmersiva con three.js. Sigue `PROMPT.md` y se construye por fases.

**Estado:** fase 1 de 6 terminada (modelo 3D). Todavía no hay landing: hay una página de prueba del maletín.

## Comandos

Necesita Node 22.12 o posterior.

```
npm install
npm run dev          abre la página de prueba del modelo
npm run build:model  convierte modelo-stl/ en public/models/maletin.glb
npm run test:model   comprueba que ninguna pieza atraviesa a otra (alrededor de un minuto)
npm run typecheck    revisa los tipos
```

La página está en `/pruebas/modelo.html`. Admite `?vista=cerrado|abierto|ranuras|medio|desplegado|trasera`, `&portfolio=1..5`, `&mascaras` y `&quieto` (sin animación).

## Dónde está cada cosa

| Archivo | Qué hace |
|---|---|
| `src/scene/assembly.json` | Posiciones, ejes y ángulos del ensamblado. Lo usan el conversor, la página y la prueba |
| `scripts/build-model.mjs` | Suelda, separa piezas, calcula normales y máscaras, arma la jerarquía y comprime |
| `src/scene/joints.ts` | Resortes, topes y bloqueos entre piezas |
| `src/scene/path.ts` | Recorrido de un portfolio desde su ranura hasta fuera |
| `src/scene/rig.ts` | Carga el GLB y mueve sus nodos |
| `src/scene/materials.ts` | Materiales provisionales, se reemplazan en la fase 2 |

## Cifras medidas

| Qué | Límite | Medido |
|---|---|---|
| Modelo | 350 KB | 300 KB |
| Triángulos | unos 40 000 | 40 078 |
| Diferencia entre el GLB y los STL | | 0.007 mm como máximo |

## Cambios respecto a PROMPT.md

| Cambio | Por qué |
|---|---|
| El GLB no lleva UV. La proyección de caja se calculará en el shader, también en milímetros | Con UV pesaba 437 KB y superaba el límite |
| Cada vértice lleva una máscara: costura o grabado, canto e interior | Permite dar un material distinto a cada zona sin partir la malla |
| Las piezas tienen un tope en su posición cerrada y rebotan hacia afuera | Con los resortes pedidos se pasaban unos 5° y atravesaban la base |
| La segunda solapa espera a que la primera pase de 60° (portfolio 2), 70° (3) u 80° (4) | Antes de esos ángulos se cruzan |
| La tapa espera a que el cierre baje de 5°; los portfolios esperan a que la tapa pase de 130° | Lo mismo, aunque se haga scroll muy rápido |
| Al cargar se verá el video del logo, solo la primera vez y sin bloquear la página | Decisión del 23/12/2026. Reemplaza «sin pantalla de carga». Entra en la fase 3 |
| Enlaces a las páginas reales de serengpt.ai por idioma. Las herramientas y el botón principal van a `/{idioma}/onboarding` | Decisión del 23/12/2026. Entra en la fase 3 |
