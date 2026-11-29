# Tareas

> Change 88 de [docs/03](../../../docs/03-openspec-strategy.md) §7; decisiones D530 y D533 en [docs/86](../../../docs/86-ui-lotes-y-seguimientos-decisions.md). Seguimiento del change 76 (`add-category-and-counterparty-merge`, archivado) y del 86 (`add-e2e-https`, archivado). **Lo implementa el agente `implementador`** (toca AUDIT y CLASSIFICATION, además de la UI). Gates: los de `CLAUDE.md`, con `pnpm test:integration` dos veces seguidas en verde y `pnpm test:e2e` con `PF_E2E_PROJECT=pfos-e2e-<nombre>` y puertos con prefijo 3 o 4 (cambia la UI; incluye el proyecto `webkit`). Reglas comunes: claves i18n nuevas en `messages/{es,en,pt}.json` en el mismo commit; ningún `<style>` ni `<script>` en línea ni dependencia nueva.

## 1. SPEC y TEST CASES

- [ ] 1.1 Revisar los deltas de `audit/lifecycle-timeline` y `platform/web-interface` contra D530 y D533; `openspec validate fix-ui-followups-merge-label-escape --strict`
- [ ] 1.2 Revisar TC-AUDIT-LIFECYCLE-030..032 y TC-PLATFORM-WEBUI-025 contra los scenarios y pasarlos a `ready`

## 2. DOMAIN (TDD)

- [ ] 2.1 AUDIT, test-first: `lifecycle-entry.ts` acepta `detailRefs.label` con texto de 1 a 120 caracteres sin caracteres de control (recortado) y sigue rechazando texto en cualquier otra clave, `label` vacío o de más de 120 caracteres con `AUDIT_INVALID_RECORD` (design, decisión 1): TC-AUDIT-LIFECYCLE-030 (parte de dominio), -032

## 3. APPLICATION

- [ ] 3.1 CLASSIFICATION: `MergeCategories` y `MergeCounterparties` escriben `label` con el nombre de la destino en la transición `MERGE` y con el de la origen en la anotación `MERGED_FROM` (decisión 2); actualizar `merge.service.test.ts`: TC-AUDIT-LIFECYCLE-030, -031

## 4. INFRASTRUCTURE

- [ ] 4.1 Sin cambios de persistencia: `detail_refs` ya es JSON. Verificar con un test de integración contra PostgreSQL real que la fusión guarda y devuelve el `label`: TC-AUDIT-LIFECYCLE-030
- [ ] 4.2 Ida y vuelta del export e import del workspace con un recorrido que tiene `label` (decisión 6); anotar aquí si el import vuelve a validar las entradas

## 5. API

- [ ] 5.1 Contrato: descripción de `detailRefs` en `LifecycleTransition` y `LifecycleAnnotation` con la clave `label` (decisión 5); `pnpm contract:breaking` limpio, Spectral y Redocly sin errores
- [ ] 5.2 Test de API: recorridos de la origen y la destino tras fusionar "Super" en "Supermercado" con `detailRefs.label`; renombrar la destino no cambia el `label`: TC-AUDIT-LIFECYCLE-030, -031

## 6. UI (`apps/web`)

- [ ] 6.1 Recorrido: texto de `MERGE` y `MERGED_FROM` con el nombre del `label` y el texto actual sin él (decisión 4); claves i18n con argumento en es, en y pt; tests en `lifecycle.test.tsx`: TC-AUDIT-LIFECYCLE-030, -032
- [ ] 6.2 Menú de la cuenta: `keydown` en `document` mientras está abierto, Escape cierra y enfoca el botón; quitar el `onKeyDown` del contenedor (decisión 7); test de componentes con el foco en `body`: TC-PLATFORM-WEBUI-025 (parte de componentes)

## 7. AUTOMATED TESTS y E2E

- [ ] 7.1 `tests/e2e/specs/app-shell.spec.ts`: quitar `if (browserName === 'webkit') await toggle.focus();` antes de Escape, agregar `[TC-PLATFORM-WEBUI-025]` al nombre del test y correrlo en los proyectos `chromium` y `webkit`: TC-PLATFORM-WEBUI-025
- [ ] 7.2 E2E del recorrido de la categoría fusionada con el nombre de la destino (extender `tests/e2e/specs/category-merge.spec.ts`): TC-AUDIT-LIFECYCLE-030
- [ ] 7.3 Regresión en verde sin cambios: TC-AUDIT-LIFECYCLE-028 y -029, TC-CLASSIFICATION-MERGE-*, TC-PLATFORM-WEBUI-019 y -020; actualizar el front matter de los TC automatizados

## 8. DOCUMENTATION

- [ ] 8.1 docs/38: quitar el hallazgo de WebKit del change 86 y la pregunta (d) del change 76; docs/28 § 6.1 (recorrido) con el nombre en la fusión
- [ ] 8.2 `pnpm spec:validate`, `pnpm traceability:check` y `pnpm format:check`; la fila 88 de docs/03 §7 con el estado del change
