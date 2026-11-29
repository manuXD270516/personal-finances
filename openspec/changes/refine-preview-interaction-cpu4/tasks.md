# Tareas

> Change 87 de [docs/03](../../../docs/03-openspec-strategy.md) §7; decisión D524 en [docs/86](../../../docs/86-ui-lotes-y-seguimientos-decisions.md) (pregunta 8 de [docs/85](../../../docs/85-ui-lotes-l6-l7-questions.md)). **Lo implementa el agente `frontend` (D512).** Depende del change 83 `refine-perceived-performance` (medición con la CPU ×4 y transiciones; se archiva después de él). Gates: los de `CLAUDE.md`, más `pnpm test:e2e` con `PF_E2E_PROJECT=pfos-e2e-<nombre>` y puertos con prefijo 3 o 4 (cambia la UI). Reglas comunes: ningún `<style>` ni `<script>` en línea ni dependencia nueva (CSP de `apps/web/proxy.ts`); política de navegadores de D500; claves i18n nuevas, si las hay, en `messages/{es,en,pt}.json` en el mismo commit.

## 1. SPEC y TEST CASES

- [x] 1.1 Revisar el delta de `platform/web-interface` contra D524 y los requirements del change 83 «Respuesta a la interacción sin empeorar» y «Medición de la respuesta con un procesador lento»; `openspec validate refine-preview-interaction-cpu4 --strict`
- [x] 1.2 Revisar TC-PLATFORM-PREVIEWCPU-001..005 contra los scenarios y pasarlos a `ready`

## 2. DOMAIN

- [x] 2.1 Sin lógica de dominio: el change es de la capa interface de `apps/web` y de `tests/e2e`

## 3. APPLICATION (perfil y lógica de la vista previa)

- [x] 3.1 Perfil con la CPU ×4 y 2 000 filas de «abrir fila» y «filtrar» (design, decisión 1). Anotar aquí el reparto del tiempo (React, estilos y diseño, transición) de cada flujo
  - _Nota (2026-11-29):_ perfil de Chromium (`browser.startTracing`, CPU ×4, 2 000 filas, imagen de `origin/main`), ventana de 2,5 s desde el clic y tiempo propio por tipo de evento del hilo principal. **Abrir fila** (INP 696–776 ms bajo traza): RunTask 4,96 s, de los que JS de React (`EvaluateScript` + `FunctionCall`) 4,16 s (84 %) —cuatro pasadas seguidas sobre las 2 000 filas: fila ocupada, resultado, versión del import y resumen— y estilos y diseño (`UpdateLayoutTree` + `Layout` + `PrePaint` + `Paint`) 0,53 s (11 %). **Filtrar** (INP 488–496 ms): RunTask 2,57 s, JS 2,15 s (84 %; la pasada del clic sobre las 2 000 filas y el desmontaje de la tabla por `loading`) y estilos y diseño 0,10 s (4 %). La captura de la transición del 83 no aparece como costo propio del hilo principal. Reparto: el costo es React volviendo a dibujar todas las filas, no el navegador ni la transición.
- [x] 3.2 Test-first: tests de componentes de la revisión con 2 000 filas sintéticas: decidir tres filas seguidas (las tres con decisión, foco en el último control) y contador de renders que muestra que decidir una fila no vuelve a dibujar las demás (design, decisión 7). Criterio: fallan sobre `origin/main` (el contador) y pasan tras 4.1: TC-PLATFORM-PREVIEWCPU-004 (parte de componentes)
  - _Nota (2026-11-29):_ el proyecto no tiene entorno de DOM para componentes (ni jsdom ni testing-library, y no se agregan dependencias), así que el contador de renders se hizo sobre lo que decide si React vuelve a dibujar una fila: `previewRowProps` (las propiedades que la tabla le pasa) y `previewRowPropsEqual` (la comparación de `memo`), en `apps/web/src/ui/imports/preview-rows.test.tsx` con 2 000 filas sintéticas: decidir una fila vuelve a dibujar 1 de 2 000 (ocupada, resultado y liberada), tres decisiones seguidas registran las tres y tocan solo tres filas, y un dato que la fila muestra cambia sus propiedades. Sobre `origin/main` el archivo no compila (no existen `PreviewRow` ni `previewRowProps`). El foco en el último control se prueba en el E2E de la tarea 6.2.
- [x] 3.3 Si el perfil de 3.1 lo justifica, agregar la vista previa del import a `VIEW_TRANSITION_EXCLUDED` (decisión 4) y anotarlo aquí; si no, anotar que no hizo falta
  - _Nota (2026-11-29):_ no hizo falta: el perfil de 3.1 no muestra la captura de la transición como parte relevante del costo y con las filas memorizadas los dos flujos quedan muy por debajo de 500 ms; `VIEW_TRANSITION_EXCLUDED` sigue vacío.

## 4. UI (`apps/web`)

- [x] 4.1 Fila de la vista previa memorizada, con propiedades estables y actualización por id (decisión 2) en `src/ui/imports/PreviewTable.tsx` y `ReviewStep.tsx`. Criterio: 3.2 en verde, TC-PLATFORM-PREVIEWCPU-001 y los tests de imports existentes en verde
  - _Nota (2026-11-29):_ `PreviewRow` (`memo` con `previewRowPropsEqual`) en `PreviewTable.tsx`; `ReviewStep.tsx` con `onDecide` estable (`useRef` de la última `decide` + `useCallback`) y actualización por id (`applyDecision` ya conservaba la identidad de las demás filas). **Desvío menor:** las decisiones seguidas se encolan y la versión del import va en un `useRef` (`versionRef`), porque el scenario pide decidir «sin esperar» y con un `If-Match` viejo la segunda decisión recibiría 412.
- [x] 4.2 Filtro en dos tiempos (decisión 3): control activo en el mismo cuadro y la actualización de la lista como trabajo de baja prioridad, con la lista reemplazada entera al llegar la respuesta. Criterio: TC-PLATFORM-PREVIEWCPU-002 y -005
  - _Nota (2026-11-29):_ no hizo falta el `startTransition`: el perfil mostró que el costo del clic era volver a dibujar las 2 000 filas y desmontar la tabla mientras `loading` era verdadero. Con las filas memorizadas el control se activa en el mismo cuadro (`aria-pressed` sale del estado `filter`), y al recargar la tabla ya no se desmonta (`loading && rows.length === 0` para el aviso de carga; `aria-busy` y un aviso solo para lectores sobre la tabla anterior); la lista nueva sigue reemplazando entera a la anterior con `swap`. TC-PLATFORM-PREVIEWCPU-002 y -005 cumplidos; se evita agregar una segunda ruta de actualización diferida sin necesidad (design, decisión 3: se para al alcanzar el objetivo).
- [x] 4.3 Solo si tras 4.1 y 4.2 queda una tarea larga propia: ceder el hilo (decisión 5). Si no hace falta, anotarlo aquí
  - _Nota (2026-11-29):_ no hizo falta: con 4.1 y 4.2 no queda una tarea larga propia en los dos flujos (INP con la CPU ×4: 248 y 56 ms); no se usó `scheduler.yield()` ni `setTimeout(0)`.

## 5. AUTOMATED TESTS de componentes

- [x] 5.1 Test del filtro con una respuesta simulada que tarda: el botón activo enseguida y la lista sin filas de los dos resultados, con el TC-id al inicio del nombre: TC-PLATFORM-PREVIEWCPU-005
  - _Nota (2026-11-29):_ sin entorno de DOM para componentes (ver 3.2), el test del filtro con una respuesta que tarda es un E2E de Playwright: `tests/e2e/specs/import-preview-cpu.spec.ts` (TC-PLATFORM-PREVIEWCPU-005) retrasa 2 s la respuesta del filtro de nuevas con `page.route`, comprueba que el botón queda activo y que la lista sigue siendo la anterior completa (2 000 filas), y muestrea el número de filas de cada cuadro para comprobar que solo se ven el total anterior o la primera página del resultado nuevo, nunca una mezcla.
- [x] 5.2 `inpReport` con el estado frente al objetivo de 500 ms en la columna con la CPU ×4 (decisión 6), test unitario en `tests/e2e/src/inp.test.ts`: TC-PLATFORM-PREVIEWCPU-003 (parte unitaria)
  - _Nota (2026-11-29):_ `INP_SLOW_TARGET_MS` (500) y `slowGoal` (`met`/`missed`) en `inpReport`, con la línea «objetivo 500 con la CPU ×4: cumplido/no cumplido»; test `[TC-PLATFORM-PREVIEWCPU-003]` en `tests/e2e/src/inp.test.ts`. TC-PLATFORM-PERCEIVED-005 y -022 siguen en verde sin cambios.

## 6. E2E (Playwright, Chromium)

- [x] 6.1 `inp.spec.ts` con el TC-id de este change en el nombre; correr 3 veces en local con `PF_E2E_PROJECT=pfos-e2e-<nombre> … --project=inp --no-deps` y anotar aquí las medianas de los cuatro flujos en las dos columnas: TC-PLATFORM-PREVIEWCPU-001..003. Si «abrir fila» o «filtrar» siguen por encima de 500 ms con la CPU ×4, parar y preguntar al owner (design, preguntas abiertas)
  - _Nota (2026-11-29):_ tres corridas locales completas (`--project=inp --no-deps specs/inp.spec.ts`, stack propio `pfos-e2e-cpu87`, imagen web de este PR), 2 000 filas. Escritorio / CPU ×4, mediana (corridas): **abrir fila 48 ms (56, 48, 40) / 248 ms (216, 248, 280)**; **filtrar 16 ms (16, 16, 16) / 56 ms (56, 48, 80)**; aprobar 48 ms (24, 96, 48) / 136 ms (120, 136, 144); edición masiva 32 ms (40, 32, 24) / 144 ms (144, 152, 136). Antes (change 83, mediana de 3): abrir fila 128 / 736, filtrar 96 / 640, aprobar 32 / 144, edición masiva 32 / 136; una corrida de referencia sobre `origin/main` en esta máquina dio 128 / 680, 120 / 536, 32 / 152 y 32 / 152. Objetivo cumplido: abrir fila y filtrar quedan por debajo de 500 ms con la CPU ×4; ningún flujo de escritorio supera 200 ms; aprobar y la edición masiva con la CPU ×4 quedan por debajo de 500 ms.
- [x] 6.2 E2E de decidir tres posibles duplicados seguidos y del filtro de filas nuevas con 2 000 filas (puede ir en `inp.spec.ts` o en el spec de imports): TC-PLATFORM-PREVIEWCPU-004, -005
  - _Nota (2026-11-29):_ `tests/e2e/specs/import-preview-cpu.spec.ts` (proyecto `chromium`): decidir los tres posibles duplicados con 2 000 filas sin esperar entre clics (las tres con decisión, foco en el control de la tercera, sin alertas y aprobar habilitado) y el filtro de nuevas con la respuesta retrasada (TC-PLATFORM-PREVIEWCPU-004 y -005).
- [ ] 6.3 Suite E2E completa en verde dos veces con `PF_E2E_PROJECT=pfos-e2e-<nombre>`; actualizar el front matter de los TC automatizados

## 7. DOCUMENTATION

- [x] 7.1 docs/78 § 5.7 (M-30) y docs/28 § 4.7 con el resultado de la medición
  - _Nota (2026-11-29):_ docs/78 § 5.7 (estado del change 87) y docs/28 § 4.7 (vista previa con 2 000 filas, filas memorizadas y mediciones).
- [x] 7.2 `pnpm spec:validate`, `pnpm traceability:check` y `pnpm format:check`; docs/38 y la fila 87 de docs/03 §7 con el estado del change
  - _Nota (2026-11-29):_ `format:check`, `spec:validate`, `traceability:check` (10 advertencias ajenas, de FX), `arch:check`, `config:docs:check` y `turbo typecheck lint test build` en verde (el único fallo local, `@pf/traceability#test`, es un `EPERM` de `symlinkSync` propio de Windows sin privilegios y también falla en el checkout principal); docs/38 y la fila 87 de docs/03 §7 con el estado.
