# Tareas

> Change 87 de [docs/03](../../../docs/03-openspec-strategy.md) §7; decisión D524 en [docs/86](../../../docs/86-ui-lotes-y-seguimientos-decisions.md) (pregunta 8 de [docs/85](../../../docs/85-ui-lotes-l6-l7-questions.md)). **Lo implementa el agente `frontend` (D512).** Depende del change 83 `refine-perceived-performance` (medición con la CPU ×4 y transiciones; se archiva después de él). Gates: los de `CLAUDE.md`, más `pnpm test:e2e` con `PF_E2E_PROJECT=pfos-e2e-<nombre>` y puertos con prefijo 3 o 4 (cambia la UI). Reglas comunes: ningún `<style>` ni `<script>` en línea ni dependencia nueva (CSP de `apps/web/proxy.ts`); política de navegadores de D500; claves i18n nuevas, si las hay, en `messages/{es,en,pt}.json` en el mismo commit.

## 1. SPEC y TEST CASES

- [ ] 1.1 Revisar el delta de `platform/web-interface` contra D524 y los requirements del change 83 «Respuesta a la interacción sin empeorar» y «Medición de la respuesta con un procesador lento»; `openspec validate refine-preview-interaction-cpu4 --strict`
- [ ] 1.2 Revisar TC-PLATFORM-PREVIEWCPU-001..005 contra los scenarios y pasarlos a `ready`

## 2. DOMAIN

- [ ] 2.1 Sin lógica de dominio: el change es de la capa interface de `apps/web` y de `tests/e2e`

## 3. APPLICATION (perfil y lógica de la vista previa)

- [ ] 3.1 Perfil con la CPU ×4 y 2 000 filas de «abrir fila» y «filtrar» (design, decisión 1). Anotar aquí el reparto del tiempo (React, estilos y diseño, transición) de cada flujo
- [ ] 3.2 Test-first: tests de componentes de la revisión con 2 000 filas sintéticas: decidir tres filas seguidas (las tres con decisión, foco en el último control) y contador de renders que muestra que decidir una fila no vuelve a dibujar las demás (design, decisión 7). Criterio: fallan sobre `origin/main` (el contador) y pasan tras 4.1: TC-PLATFORM-PREVIEWCPU-004 (parte de componentes)
- [ ] 3.3 Si el perfil de 3.1 lo justifica, agregar la vista previa del import a `VIEW_TRANSITION_EXCLUDED` (decisión 4) y anotarlo aquí; si no, anotar que no hizo falta

## 4. UI (`apps/web`)

- [ ] 4.1 Fila de la vista previa memorizada, con propiedades estables y actualización por id (decisión 2) en `src/ui/imports/PreviewTable.tsx` y `ReviewStep.tsx`. Criterio: 3.2 en verde, TC-PLATFORM-PREVIEWCPU-001 y los tests de imports existentes en verde
- [ ] 4.2 Filtro en dos tiempos (decisión 3): control activo en el mismo cuadro y la actualización de la lista como trabajo de baja prioridad, con la lista reemplazada entera al llegar la respuesta. Criterio: TC-PLATFORM-PREVIEWCPU-002 y -005
- [ ] 4.3 Solo si tras 4.1 y 4.2 queda una tarea larga propia: ceder el hilo (decisión 5). Si no hace falta, anotarlo aquí

## 5. AUTOMATED TESTS de componentes

- [ ] 5.1 Test del filtro con una respuesta simulada que tarda: el botón activo enseguida y la lista sin filas de los dos resultados, con el TC-id al inicio del nombre: TC-PLATFORM-PREVIEWCPU-005
- [ ] 5.2 `inpReport` con el estado frente al objetivo de 500 ms en la columna con la CPU ×4 (decisión 6), test unitario en `tests/e2e/src/inp.test.ts`: TC-PLATFORM-PREVIEWCPU-003 (parte unitaria)

## 6. E2E (Playwright, Chromium)

- [ ] 6.1 `inp.spec.ts` con el TC-id de este change en el nombre; correr 3 veces en local con `PF_E2E_PROJECT=pfos-e2e-<nombre> … --project=inp --no-deps` y anotar aquí las medianas de los cuatro flujos en las dos columnas: TC-PLATFORM-PREVIEWCPU-001..003. Si «abrir fila» o «filtrar» siguen por encima de 500 ms con la CPU ×4, parar y preguntar al owner (design, preguntas abiertas)
- [ ] 6.2 E2E de decidir tres posibles duplicados seguidos y del filtro de filas nuevas con 2 000 filas (puede ir en `inp.spec.ts` o en el spec de imports): TC-PLATFORM-PREVIEWCPU-004, -005
- [ ] 6.3 Suite E2E completa en verde dos veces con `PF_E2E_PROJECT=pfos-e2e-<nombre>`; actualizar el front matter de los TC automatizados

## 7. DOCUMENTATION

- [ ] 7.1 docs/78 § 5.7 (M-30) y docs/28 § 4.7 con el resultado de la medición
- [ ] 7.2 `pnpm spec:validate`, `pnpm traceability:check` y `pnpm format:check`; docs/38 y la fila 87 de docs/03 §7 con el estado del change
