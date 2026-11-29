# Diseño: fix-ui-followups-merge-label-escape

## Contexto

Change 88 de [docs/03](../../../docs/03-openspec-strategy.md) §7, con D530 y D533 ([docs/86](../../../docs/86-ui-lotes-y-seguimientos-decisions.md)). Son dos arreglos independientes que se agrupan por tamaño; pueden ir en dos commits del mismo PR.

As-built de la fusión (change 76, archivado el 2026-11-27):

- `packages/contexts/classification/src/application/merge.service.ts` registra en el recorrido de la origen la transición `MERGE` con `detailRefs: { operationId, mergedInto: <id de la destino> }` y en el de la destino la anotación `MERGED_FROM` con `detailRefs: { mergedFrom: <id de la origen>, operationId, reassigned }`. Lo mismo para contrapartes.
- `packages/contexts/audit/src/domain/lifecycle-entry.ts` valida cada clave de `detailRefs` con `REF = /^[a-z][a-zA-Z0-9]{0,63}$/` y exige que cada valor sea un UUID o un entero seguro (`AUDIT_INVALID_RECORD` si no).
- El contrato ya admite texto: `LifecycleTransition.detailRefs` y `LifecycleAnnotation.detailRefs` son `additionalProperties: oneOf [string, integer]`.
- `apps/web/src/ui/lifecycle` rotula `MERGE`, «Fusión desde» (`MERGED_FROM`) y «Movida» (`MOVED`) (TC-AUDIT-LIFECYCLE-028), pero no puede mostrar el nombre: solo tiene el id.
- Los nombres de categoría y contraparte miden de 1 a 80 caracteres (`NAME_MAX` del dominio de CLASSIFICATION).

As-built del menú de la cuenta (`apps/web/src/ui/AppFrame.tsx`, `UserMenu`): disclosure con `aria-expanded`; un `pointerdown` en `document` cierra al hacer clic fuera; Escape se atiende en el `onKeyDown` del contenedor `.pf-user`, que solo recibe la tecla si el foco está dentro. En WebKit el clic no enfoca el botón, el foco queda en `body` y Escape no llega. `tests/e2e/specs/app-shell.spec.ts` hace `if (browserName === 'webkit') await toggle.focus();` antes de pulsar Escape.

## Objetivos / No objetivos

**Objetivos:** nombre de la otra parte en la fusión, congelado al fusionar, con lectura de los recorridos sin nombre; Escape del menú de la cuenta sin depender del foco; test de WebKit sin foco manual.

**No objetivos:** ver la propuesta, «Fuera de alcance».

## Decisiones

1. **Clave `label` en `detailRefs`, solo texto acotado.** `lifecycle-entry.ts` acepta la clave `label` con un texto de 1 a 120 caracteres sin caracteres de control (se recorta; vacío ⇒ `AUDIT_INVALID_RECORD`). El tope de 120 deja margen sobre los 80 de los nombres actuales sin abrir la puerta a textos libres largos. Las demás claves siguen exigiendo UUID o entero. Se elige una sola clave genérica (lo que pidió el owner) en vez de `mergedIntoName` y `mergedFromName`: en cada entrada hay una sola otra parte, que ya indican `mergedInto` o `mergedFrom`.
2. **CLASSIFICATION escribe el nombre al fusionar.** `MergeCategories` y `MergeCounterparties` agregan `label: target.name` a la transición `MERGE` de la origen y `label: source.name` a la anotación `MERGED_FROM` de la destino, dentro de la misma unidad de trabajo. Las subcategorías movidas y las anotaciones de transacciones no cambian.
3. **Nombre congelado.** El recorrido es de solo agregado: el `label` es el nombre en el instante de la fusión y no se recalcula al leer. No se consulta el nombre vigente de la destino.
4. **UI.** `src/ui/lifecycle/logic.ts` forma el texto de la entrada con el `label` si existe: «Fusionada en «Supermercado»» para `MERGE` y «Fusión desde «Super»» para `MERGED_FROM` (con la cuenta de porciones reasignadas, como hoy). Sin `label`, el texto es el actual. Claves i18n nuevas con argumento en `messages/{es,en,pt}.json`.
5. **Contrato.** Solo cambia la descripción de los dos `detailRefs` en `contracts/openapi/finance-api.v1.yaml` («`label`: nombre de la otra parte de una fusión, texto de hasta 120 caracteres»). Las descripciones con comas dentro de un flow mapping van entre comillas (regla del repo). `pnpm contract:breaking` limpio, Spectral y Redocly sin errores.
6. **Export e import del workspace.** El recorrido viaja en el export del workspace con `detail_refs` como JSON libre (`contracts/export/v1/lifecycle-transitions.schema.json`), así que el formato no cambia. La tarea 4.2 verifica que un `label` pase la ida y vuelta (export, import y lectura del recorrido) y que la validación del dominio no lo rechace si el import vuelve a construir las entradas.
7. **Escape del menú de la cuenta.** El efecto que hoy registra `pointerdown` en `document` mientras el menú está abierto registra también `keydown`: con Escape, cierra el menú y enfoca el botón. Se quita el `onKeyDown` del contenedor para no atender la tecla dos veces. El comportamiento con teclado no cambia (el foco ya estaba en el botón o en el menú). El test de `app-shell.spec.ts` pierde el `toggle.focus()` de WebKit y lleva TC-PLATFORM-WEBUI-025 en su nombre; el otro `focus()` de WebKit del mismo spec (el enlace «Saltar al contenido», por la preferencia de Safari de no tabular enlaces) se queda.
8. **Relación con el change 80.** La tarea 5.7 del 80 reemplaza este menú por uno con `popover="auto"`, que cierra con Escape sin depender del foco. El 80 debe mantener verde TC-PLATFORM-WEBUI-025 (lo dice su tarea 5.7). Si el 80 se fusiona antes que este change, la decisión 7 se reduce a quitar el foco manual del test y verificar el TC.

## Riesgos / Trade-offs

- **Texto libre en `detailRefs`.** Abre la clave `label` a texto. Mitigación: clave única, longitud acotada, sin caracteres de control y un test de dominio que rechaza texto en cualquier otra clave.
- **Escape con otra capa abierta.** Con el `ConfirmDialog` (change 77) abierto, el menú de la cuenta está cerrado (el diálogo es modal); el `keydown` de `document` solo se registra con el menú abierto.

## Plan de migración

Sin migraciones de datos ni de contratos (solo descripciones del OpenAPI). Las fusiones hechas antes de este change quedan sin `label` y se muestran como hoy. Vuelta atrás: revertir la escritura del `label` y la UI. La validación de la decisión 1 se conserva al revertir, para que los `label` ya escritos se sigan leyendo si alguna ruta vuelve a validar las entradas.

## Preguntas abiertas

Ninguna.
