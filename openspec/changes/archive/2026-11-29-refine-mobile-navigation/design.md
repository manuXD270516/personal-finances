# Diseño

## Contexto

Lote L4 de [docs/78](../../../docs/78-propuesta-mejora-ui-ux-modern-web.md) (change 80 de docs/03 §7). Reúne M-11, M-12, M-13, M-08 y M-27 con las condiciones de docs/78 § 11.1 punto 11 y el supuesto de § 11.3 (teclado virtual y área segura solo verificables en un dispositivo). Decisiones del owner ([docs/79](../../../docs/79-ui-ux-modern-web-decisions.md)): D500 (política de navegadores), D503 (barra inferior de 5 destinos y cajón «Más» con los grupos de docs/28 §2.1) y D512 (lo implementa el agente `frontend`).

As-built: `AppFrame.tsx` (cliente, dentro de `SessionProvider`) dibuja la barra superior (marca, selector de workspace, campana, menú de usuario como disclosure con escuchas propias de documento) y la barra lateral (`nav` con nombre). Bajo 768 px, un botón `.pf-nav-toggle` muestra la lista como panel en flujo (`globals.css:652-700`). `shell/nav.ts` define 16 `NAV_ITEMS` planos y `activeNav()`. `.pf-shell { min-height: 100vh }` y la barra lateral con `calc(100vh - …)`. `scroll-padding-top` ya reserva la barra superior. Los breakpoints son 640, 768 y 1024 px.

Depende del change 78 (L2) por el acceso «＋ Registrar» (enlace a `/transacciones/nueva`, solo con `ctx.canEdit`, oculto en la propia página de alta). Usa el `ConfirmDialog` y la región de avisos de los changes 77 y 78 solo para la decisión 8 (transiciones). Si el change 79 (L3) ya creó `generateViewport`, este change lo extiende; si no, lo crea.

Capa afectada: solo **interface** de `apps/web`. Sin contextos, agregados, puertos, tablas, eventos ni contratos.

## Objetivos / No objetivos

**Objetivos**
- Navegación de una mano en el teléfono, con «Registrar» a un toque.
- Las 16 secciones agrupadas por tarea, iguales en el cajón y en la barra lateral.
- Marco estable con la barra dinámica del navegador, el teclado virtual y el área segura.
- Foco nunca tapado por una barra fija.

**No objetivos**
- Alta rápida en una hoja sobre la página: el ＋ abre `/transacciones/nueva`, como en L2.
- Búsqueda global, `Ctrl+K` y atajos (NFR-USAB-008).
- `next/link` y transiciones entre documentos (change 84 y D511).
- `interactive-widget=resizes-content` (opcional en § 11.1; la barra se oculta con el foco, que resuelve el caso).

## Decisiones

1. **Grupos en `shell/nav.ts` (lógica pura).** Se agrega `NAV_GROUPS: readonly { key: NavGroupKey; items: readonly NavKey[] }[]` con `NavGroupKey = 'daily' | 'plan' | 'analyze' | 'organize' | 'settings'`, en el orden de docs/28 §2.1, y `BOTTOM_BAR: readonly ('home' | 'transactions' | 'register' | 'planning' | 'more')[]`. Ubicación de partida de las 16 secciones:

   | Grupo (docs/28) | Secciones |
   |---|---|
   | Día a día | Inicio, Transacciones, Cuentas |
   | Planificar | Planificación, Recurrentes, Metas, Deudas, **Flujo de caja** |
   | Analizar | Reportes, Pronósticos, **Gastos atípicos**, Cripto & FX |
   | Organizar | Documentos, Reglas, **Clasificación** |
   | Ajustes | Configuración |

   Las tres en negrita no figuran en docs/28 §2.1: era la pregunta 4 de [docs/82](../../../docs/82-ui-lotes-l3-l5-questions.md). **Decidido por el owner el 2026-11-29 (D525, [docs/86](../../../docs/86-ui-lotes-y-seguimientos-decisions.md)): la tabla es la decisión.** Una función `groupOf(key)` y un test garantizan que cada `NavKey` está en exactamente un grupo, así una sección nueva no queda fuera. Las secciones de fases no habilitadas siguen ocultas como hoy.

2. **Barra inferior.** `<nav aria-label="Navegación principal (móvil)">` con una lista de 5 elementos, fija abajo (`position: fixed; inset-inline: 0; bottom: 0`), visible solo con `@media (width < 48em)` (decisión 9). Inicio, Transacciones y Plan son enlaces con `aria-current="page"` según `activeNav()`. «＋ Registrar» es el mismo enlace del change 78 (el «＋» con `aria-hidden`, nombre accesible «Registrar») y solo se dibuja con `ctx.canEdit`. «Más» es un `<button aria-haspopup="dialog">`. Si `activeNav()` devuelve una sección que no es directa de la barra, «Más» lleva la clase `.is-current` (marca visible) y su nombre accesible pasa a «Más, sección actual: {sección}» (clave i18n con argumento). Etiquetas cortas (`BottomBar.*`, es/en/pt) con `text-overflow: ellipsis`; objetivo táctil mínimo de 2,75 rem (44 px) en alto y ancho. El panel en flujo y el botón `.pf-nav-toggle` se quitan.

   El acceso «Registrar» de la barra superior del change 78 no cambia. Si en pantallas angostas queda duplicado o se oculta es la pregunta 6 de docs/82 (no bloquea; sigue con su recomendación A, mantener los dos): el spec no lo toca.

3. **Cajón «Más».** `<dialog class="pf-drawer">` con `showModal()`, nombre con `aria-labelledby` a su encabezado («Más secciones», i18n). Mismo patrón que el `ConfirmDialog` del change 77: se monta al abrir, `showModal()` en un efecto con la guarda `if (!el.open)`, foco inicial en el botón «Cerrar» por script tras `showModal()` (no `autoFocus`), `onCancel` con `preventDefault()` y una sola llamada al cierre de React. Cierre por clic fuera: `onClick` en el `<dialog>` que cierra si `event.target === dialog` (el `::backdrop` recibe el clic como el propio diálogo); `closedby="any"` es Limited y no se usa (D500). El foco vuelve a «Más» al cerrarse (nativo). Contenido: cada grupo es un `<section aria-labelledby>` con un `<h2>` y una lista de enlaces con `aria-current` en la sección actual. En menos de 640 px, el selector de workspace va arriba del primer grupo (decisión 6). Al elegir un enlace, la navegación por documento completo cierra el diálogo; no hace falta lógica extra. Se presenta anclado abajo, a todo el ancho y con alto máximo `min(80dvh, 40rem)` con desplazamiento propio.

4. **Barra lateral agrupada.** Desde 768 px, la lista actual pasa a una lista por grupo con su encabezado (`<h2 class="pf-nav-group">` visible, tamaño `--pf-text-xs`, mayúsculas por CSS). La `nav` conserva su `aria-label`. El contador de «Por aprobar» de Recurrentes y el borde del ítem activo (change 77, colores forzados) no cambian.

5. **Alto dinámico, área segura y foco no tapado (M-12).**
   - `globals.css`: `min-height: 100dvh` en `.pf-shell` y `calc(100dvh - var(--pf-topbar-h))` en la barra lateral (`dvh` es Widely 2022-12-05).
   - `generateViewport`: `viewportFit: 'cover'`.
   - Token `--pf-bottombar-h: 3.5rem`. La barra tiene `padding-block-end: env(safe-area-inset-bottom, 0px)` y alto `calc(var(--pf-bottombar-h) + env(safe-area-inset-bottom, 0px))`.
   - Bajo 768 px: `html { scroll-padding-bottom: calc(var(--pf-bottombar-h) + env(safe-area-inset-bottom, 0px) + var(--pf-space-2)) }` y `main` con el mismo `padding-block-end` para que el último contenido no quede bajo la barra.
   - Con `viewport-fit=cover`, la barra superior gana `padding-block-start: env(safe-area-inset-top, 0px)` en modo horizontal con muesca.

6. **Barra superior de una fila (M-13).** Bajo 640 px, el selector de workspace se quita de la barra superior y se dibuja dentro del cajón «Más», con el mismo componente y el mismo comportamiento de cambio. Era la pregunta 5 de docs/82; **decidido por el owner el 2026-11-29 (D526): arriba del todo en el cajón, antes de los grupos.** Con un solo workspace, el cajón muestra solo su nombre. La barra superior queda en una fila de `--pf-topbar-h`: marca, «Registrar» (L2), campana y menú de usuario.

7. **Barra oculta al escribir (§ 11.1 punto 11, c).** Regla en `globals.css`:

   ```css
   .pf-shell:has(:is(input:not([type='checkbox'], [type='radio'], [type='button'], [type='submit']), select, textarea):focus) .pf-bottombar { display: none; }
   ```

   `:has()` es Widely (2023-12-19). En `/transacciones/nueva`, `AppFrame` no dibuja la barra (misma comprobación de ruta que usa L2 para ocultar «Registrar»). Al ocultarse, `scroll-padding-bottom` deja de hacer falta, pero se mantiene: es inocuo.

8. **Menú de usuario con `popover` (M-08) y transiciones de la capa superior (M-27).**
   - Menú: el contenedor gana `popover="auto"` e `id`; el botón, `popoverTarget` (tipado en `@types/react` 19.3.0). Se quitan las escuchas de documento de `AppFrame.tsx` para clic afuera y Esc. El foco vuelve al botón al cerrarse con Esc (comportamiento nativo de `popover="auto"`). `aria-expanded` se sincroniza con `onToggle`. Respaldo (D500, ≤ 20 líneas): si `!('popover' in HTMLElement.prototype)`, se conserva el disclosure con `hidden` y las escuchas actuales, sin dependencias.
   - Transiciones: para `.pf-drawer`, `.pf-confirm-dialog` (change 77) y los avisos (change 78), dentro de `@media (prefers-reduced-motion: no-preference)`: `transition: opacity 150ms, transform 200ms, overlay 200ms allow-discrete, display 200ms allow-discrete` (con `transition-behavior: allow-discrete` como propiedad aparte), estado de entrada con `@starting-style { opacity: 0; transform: translateY(1rem) }` y lo mismo para `::backdrop` solo con `opacity`. Con `reduce`, solo `opacity` o nada. `@starting-style` es Newly (2024-08-06): sin soporte, aparecen sin animación. El test de hojas de estilo del change 77 (`styles.test.ts`) ya exige que toda transición de `transform` esté dentro de `no-preference`.

9. **Breakpoints en em (nota del change 83, M-24).** El change 83 pasó todos los cortes de `globals.css` a em y su test estático (`perceived-css.test.ts`, TC-PLATFORM-PERCEIVED-016) falla con un breakpoint en px. Los cortes nuevos de este change se escriben en em con base 16 px: «bajo 768 px» es `@media (width < 48em)` (en vez de `max-width: 767.98px`), «desde 768 px» es `@media (min-width: 48em)` y «bajo 640 px» es `@media (width < 40em)`. Los anchos en px del spec y de los TC son los del viewport con el texto a 16 px. Con el texto del sistema al 200 %, la barra inferior y el cajón aparecen también en escritorio, que es lo que pide el requirement «Diseño que respeta el tamaño de texto del sistema».

10. **i18n y CSP.** Claves nuevas en `BottomBar.*`, `Drawer.*` y `Nav.groups.*` en es, en y pt en el mismo commit. Probadas a 320, 360 y 375 px. Sin `<style>` ni `<script>` en línea, sin dependencias nuevas.

11. **Pruebas.** Spec nuevo `tests/e2e/specs/mobile-navigation.spec.ts` a 360 × 800 (y 360 × 640 donde se indica) con el TC-id al inicio de cada `test(...)`. Los objetivos táctiles se miden con `boundingBox()`. El foco no tapado se mide comparando el `boundingBox()` del elemento enfocado con el de la barra. `app-shell.spec.ts` (bloque móvil) se reescribe para la barra inferior y conserva sus capturas. Las capturas a 360 y 1280 px se guardan con `testInfo.outputPath`. Verificación manual en un teléfono Android y uno iOS (o emulación de Chrome DevTools) del teclado virtual y del área segura, anotada en la tarea 7.6 (Playwright no simula el teclado virtual, § 11.3).

## Riesgos / Trade-offs

- **Specs E2E que usan el menú móvil.** Se reescriben con la barra y el cajón. Se revisan con `grep -rn "nav-toggle\|setViewportSize" tests/e2e`.
- **Etiquetas que no entran a 320 px.** Etiquetas cortas por idioma y `text-overflow`; si una no entra en pt, se acorta el texto en el catálogo, no el objetivo táctil.
- **La barra tapa contenido al pie.** `padding-block-end` en `main` y `scroll-padding-bottom`; TC-PLATFORM-MOBNAV-010 lo prueba.
- **`popover` sin soporte.** Respaldo propio de ≤ 20 líneas (D500).

## Plan de migración

Sin migraciones de datos ni de contratos. Vuelta atrás: revertir el PR. Se puede partir en dos PR dentro de la rama del change: (1) barra inferior, alto dinámico, área segura y barra oculta al escribir; (2) grupos (D525), barra superior de una fila (D526), menú con `popover` y transiciones.

## Preguntas abiertas y respuestas

En [docs/82](../../../docs/82-ui-lotes-l3-l5-questions.md):

4. Grupo de Flujo de caja, Gastos atípicos y Clasificación: **contestada el 2026-11-29 (D525, opción A)**.
5. Selector de workspace en el teléfono: **contestada el 2026-11-29 (D526, opción A: cajón «Más»)**.
6. «Registrar» de la barra superior en pantallas angostas: mantenerlo junto al de la barra inferior u ocultarlo. No bloquea.

## As-built (2026-11-29)

Desvíos menores respecto de las decisiones, sin cambio de alcance:

- **Cajón persistente.** El `<dialog>` queda en el documento y su contenido (grupos y selector de workspace) se monta al abrir y se desmonta 250 ms después de cerrar, para que la transición de salida se vea (decisión 3 decía «se monta al abrir», como el `ConfirmDialog`, que no puede animar la salida). El foco vuelve a «Más» con una llamada explícita además de la nativa: en WebKit el clic no enfoca el botón.
- **Tab en círculo.** Un `onKeyDown` del cajón lleva el foco del último enlace al primero (y al revés con Mayús), para que «el foco no sale del cajón» sea cierto también hacia la interfaz del navegador; Escape sigue disponible (sin trampa de teclado).
- **Cierre por clic en el fondo.** Se cierra solo si el clic cae fuera de la caja del `<dialog>` (el relleno interno también tiene al diálogo como destino).
- **Transiciones (decisión 8).** El cajón anima opacidad y desplazamiento; el `ConfirmDialog` y los avisos solo se desplazan (la opacidad parcial al abrir hacía fallar el contraste de axe lanzado justo al abrir un diálogo). La salida animada solo se ve en el cajón.
- **Menú de usuario.** Como un `popover` va a la capa superior, deja de posicionarse respecto del botón: `position: fixed` bajo la barra superior (`--pf-topbar-h` más el área segura), alineado a la derecha. Escape devuelve el foco con una escucha en `document` mientras está abierto (WebKit, D533).
- **Barra superior de alto exacto.** El relleno vertical baja de `--pf-space-2` a `--pf-space-1` para que la barra mida exactamente `--pf-topbar-h` (antes medía 60 px con el botón de 44 px); la barra lateral pegajosa ya asumía 56 px.
- **Avisos sobre la barra.** Bajo 48em el grupo de avisos (capa superior) se apoya sobre la barra inferior.
- **Harness.** El regex `(inp|navigation)\.spec\.ts$` de `playwright.config.ts` también capturaba `mobile-navigation.spec.ts` (lo excluía de Chromium y lo metía en el proyecto `inp`): se ancla al inicio del nombre del archivo.

