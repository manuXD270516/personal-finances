# Tareas

> Change 88 de [docs/03](../../../docs/03-openspec-strategy.md) §7; decisiones D530 y D533 en [docs/86](../../../docs/86-ui-lotes-y-seguimientos-decisions.md). Seguimiento del change 76 (`add-category-and-counterparty-merge`, archivado) y del 86 (`add-e2e-https`, archivado). **Lo implementa el agente `implementador`** (toca AUDIT y CLASSIFICATION, además de la UI). Gates: los de `CLAUDE.md`, con `pnpm test:integration` dos veces seguidas en verde y `pnpm test:e2e` con `PF_E2E_PROJECT=pfos-e2e-<nombre>` y puertos con prefijo 3 o 4 (cambia la UI; incluye el proyecto `webkit`). Reglas comunes: claves i18n nuevas en `messages/{es,en,pt}.json` en el mismo commit; ningún `<style>` ni `<script>` en línea ni dependencia nueva.

## 1. SPEC y TEST CASES

- [x] 1.1 Revisar los deltas de `audit/lifecycle-timeline` y `platform/web-interface` contra D530 y D533; `openspec validate fix-ui-followups-merge-label-escape --strict` _Nota: Revisado y `openspec validate --strict` en verde (2026-11-29)._
- [x] 1.2 Revisar TC-AUDIT-LIFECYCLE-030..032 y TC-PLATFORM-WEBUI-025 contra los scenarios y pasarlos a `ready` _Nota: TC-AUDIT-LIFECYCLE-030..032 y TC-PLATFORM-WEBUI-025 revisados y pasados a `automated` (2026-11-29)._

## 2. DOMAIN (TDD)

- [x] 2.1 AUDIT, test-first: `lifecycle-entry.ts` acepta `detailRefs.label` con texto de 1 a 120 caracteres sin caracteres de control (recortado) y sigue rechazando texto en cualquier otra clave, `label` vacío o de más de 120 caracteres con `AUDIT_INVALID_RECORD` (design, decisión 1): TC-AUDIT-LIFECYCLE-030 (parte de dominio), -032 _Nota: Hecho el 2026-11-29: `lifecycle-entry.test.ts` (nuevo) y `lifecycle-entry.ts`._

## 3. APPLICATION

- [x] 3.1 CLASSIFICATION: `MergeCategories` y `MergeCounterparties` escriben `label` con el nombre de la destino en la transición `MERGE` y con el de la origen en la anotación `MERGED_FROM` (decisión 2); actualizar `merge.service.test.ts`: TC-AUDIT-LIFECYCLE-030, -031 _Nota: Hecho el 2026-11-29: `merge.service.ts` y `merge.service.test.ts` (categorías y contrapartes)._

## 4. INFRASTRUCTURE

- [x] 4.1 Sin cambios de persistencia: `detail_refs` ya es JSON. Verificar con un test de integración contra PostgreSQL real que la fusión guarda y devuelve el `label`: TC-AUDIT-LIFECYCLE-030 _Nota: Verificado el 2026-11-29 con `apps/api/test/api/category-merge.api.test.ts` contra PostgreSQL real (Testcontainers)._
- [x] 4.2 Ida y vuelta del export e import del workspace con un recorrido que tiene `label` (decisión 6); anotar aquí si el import vuelve a validar las entradas _Nota: 2026-11-29: el export copia `audit.lifecycle_transition.detail_refs` como JSON libre (`contracts/export/v1/lifecycle-transitions.schema.json`) y el import inserta las filas sin volver a construir `LifecycleEntry`, así que un `label` pasa la ida y vuelta sin cambios; no hizo falta código ni test nuevo (el test de ida y vuelta del workspace sigue en verde)._

## 5. API

- [x] 5.1 Contrato: descripción de `detailRefs` en `LifecycleTransition` y `LifecycleAnnotation` con la clave `label` (decisión 5); `pnpm contract:breaking` limpio, Spectral y Redocly sin errores _Nota: Hecho el 2026-11-29: `pnpm contract:breaking` limpio (solo cambian descripciones)._
- [x] 5.2 Test de API: recorridos de la origen y la destino tras fusionar "Super" en "Supermercado" con `detailRefs.label`; renombrar la destino no cambia el `label`: TC-AUDIT-LIFECYCLE-030, -031 _Nota: Hecho el 2026-11-29 en `category-merge.api.test.ts` (incluye el renombrado de la destino con PATCH)._

## 6. UI (`apps/web`)

- [x] 6.1 Recorrido: texto de `MERGE` y `MERGED_FROM` con el nombre del `label` y el texto actual sin él (decisión 4); claves i18n con argumento en es, en y pt; tests en `lifecycle.test.tsx`: TC-AUDIT-LIFECYCLE-030, -032 _Nota: Hecho el 2026-11-29: `mergeNote` en `logic.ts`, línea `lifecycle-entry-merge` en `LifecycleReport.tsx`, claves `timeline.mergedInto|mergedFrom|mergedFromCount|mergedFromTransactions` en es/en/pt (las contrapartes dicen «transacciones», las categorías «porciones»)._
- [x] 6.2 Menú de la cuenta: `keydown` en `document` mientras está abierto, Escape cierra y enfoca el botón; quitar el `onKeyDown` del contenedor (decisión 7); test de componentes con el foco en `body`: TC-PLATFORM-WEBUI-025 (parte de componentes) _Nota: Hecho el 2026-11-29: `dismissOnOutsideOrEscape` (en `AppFrame.tsx`) escucha `pointerdown` y `keydown` en `document`; el repo no tiene jsdom ni Testing Library y la tarea prohíbe dependencias nuevas, así que la prueba de componentes (`AppFrame.test.ts`) ejercita el helper con un `EventTarget` y el foco fuera del menú; el comportamiento real lo cubre el E2E._

## 7. AUTOMATED TESTS y E2E

- [x] 7.1 `tests/e2e/specs/app-shell.spec.ts`: quitar `if (browserName === 'webkit') await toggle.focus();` antes de Escape, agregar `[TC-PLATFORM-WEBUI-025]` al nombre del test y correrlo en los proyectos `chromium` y `webkit`: TC-PLATFORM-WEBUI-025 _Nota: Hecho el 2026-11-29: `app-shell.spec.ts` pasa en `chromium` y en `webkit` sin el `focus()` manual._
- [x] 7.2 E2E del recorrido de la categoría fusionada con el nombre de la destino (extender `tests/e2e/specs/category-merge.spec.ts`): TC-AUDIT-LIFECYCLE-030 _Nota: Hecho el 2026-11-29 en `category-merge.spec.ts` (pasa en `chromium`)._
- [x] 7.3 Regresión en verde sin cambios: TC-AUDIT-LIFECYCLE-028 y -029, TC-CLASSIFICATION-MERGE-*, TC-PLATFORM-WEBUI-019 y -020; actualizar el front matter de los TC automatizados _Nota: Verificado el 2026-11-29: TC-AUDIT-LIFECYCLE-028 y -029, TC-CLASSIFICATION-MERGE-* y a11y en verde; front matter de los TC actualizado._

## 8. DOCUMENTATION

- [x] 8.1 docs/38: quitar el hallazgo de WebKit del change 86 y la pregunta (d) del change 76; docs/28 § 6.1 (recorrido) con el nombre en la fusión _Nota: Hecho el 2026-11-29 (docs/38, docs/28 §6.1)._
- [x] 8.2 `pnpm spec:validate`, `pnpm traceability:check` y `pnpm format:check`; la fila 88 de docs/03 §7 con el estado del change _Nota: Hecho el 2026-11-29: `spec:validate`, `traceability:check` y `format:check` en verde; fila 88 de docs/03 §7 actualizada._
