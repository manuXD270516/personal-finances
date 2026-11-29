# 86: Decisiones del owner sobre los lotes de UI y los seguimientos de los changes 75, 76, 81 y 86

> **Fecha:** 2026-11-29 · **Preguntas:** [docs/85](85-ui-lotes-l6-l7-questions.md) (1 a 8), [docs/82](82-ui-lotes-l3-l5-questions.md) (4 y 5), el informe del change 76 `add-category-and-counterparty-merge` (a a d), la pregunta abierta del change 75 `fix-phase-4-debt-followups` (tags del cargo de tarjeta), la nota de TC-PLATFORM-TABLES-008 del change 81 `refine-data-tables` (L5) y el hallazgo de WebKit del change 86 `add-e2e-https`, todos en [docs/38](38-estado-y-pendientes.md) · **Relacionado:** [docs/79](79-ui-ux-modern-web-decisions.md) (D500–D512), [docs/81](81-anomaly-calibration-decisions.md) (D513–D515), D516 ([docs/84](84-webkit-e2e-questions.md)), [docs/03](03-openspec-strategy.md) §7

El owner contestó el 2026-11-29, en el chat: «Sigamos tus recomendaciones y avancemos». Eso adopta la opción recomendada en cada pregunta de la lista de abajo, tal como está escrita en su documento.

## Numeración

Los ids siguen al último usado en `origin/main`: D516 (change 86, docs/84 y docs/38). Este documento usa **D517–D533**.

## Decisiones

### Lotes L6, L7 y navegación ([docs/85](85-ui-lotes-l6-l7-questions.md))

| Id | Pregunta | Decisión | Efecto |
|---|---|---|---|
| D517 | 85-1: diseño de los íconos de la app | (A) Los diseña el agente `ui-ux`: un monograma simple sobre el color primario, con su fuente SVG en el repositorio; el agente `frontend` genera los PNG con el script existente. El owner aprueba una captura del ícono en claro y en oscuro en el PR antes de fusionar. | Change 82 `add-pwa-install`, tareas 5.2 y 5.3 desbloqueadas. Al tener las dos hechas, el change se archiva. |
| D518 | 85-2: dominio definitivo antes de instalar | (A) Confirmada la opción ya aplicada el 2026-11-27: el change 82 se implementó sin esperar el dominio; se instala solo desde el dominio de D452, como dice el runbook de N1. | Sin cambio. |
| D519 | 85-3: ayuda para instalar en iPhone | (B) Confirmada la opción ya aplicada el 2026-11-27: texto fijo en Mis preferencias, sin detectar el navegador (TC-PLATFORM-PWA-017). | Sin cambio. |
| D520 | 85-4: margen de «abrir fila» y medición con procesador lento | (A) No optimizar dentro del change 83; medir con la CPU ×4. La medición ya se hizo (tarea 7.7 del 83) y su resultado es la pregunta 8 (D524). | Sin cambio en el 83. |
| D521 | 85-5: ¿se hace `adopt-client-navigation`? | (B) con el resultado de la etapa 1: el teléfono modesto («Fast 4G» y CPU ×4) **no supera 2.5 s** en ningún destino (medianas de 1 386 a 1 718 ms de contenido y de 1 397 a 1 745 ms de LCP), así que **no se migra**. **Cierra D511** con la navegación por documento completo. | Change 84: se retiran del delta los 5 requirements de la etapa 2, TC-PLATFORM-CLIENTNAV-003..014 pasan a `deprecated`, la tarea 4.2 y los grupos 5 a 7 se marcan con la nota y el change queda archivable con 1 requirement (la medición). La medición sigue en el proyecto `inp` como verificación informativa de NFR-PERF-004. Si una medición futura supera 2.5 s, se abre un change nuevo. |
| D522 | 85-6: M-29 con navegación por documento | (A) Se agrega en el change 83 como mejora progresiva: `@view-transition { navigation: auto; }` dentro de `prefers-reduced-motion: no-preference`. | Change 83, grupo 6 desbloqueado; TC-PLATFORM-PERCEIVED-023 y -024 pasan a `ready`. |
| D523 | 85-7: formato de los montos en la tabla alternativa de los gráficos | (A) Se conserva el código ISO de las tablas de reportes (docs/28 § 8.2). Se corrige el texto del scenario «Valor exacto de un punto del gráfico» a «1.234,56 BOB». | Change 83: scenario, tarea 7.4 y TC-PLATFORM-PERCEIVED-014 corregidos. La implementación no cambia. |
| D524 | 85-8: respuesta con CPU ×4 de «abrir fila» y «filtrar» | (B) Un change chico, **87 `refine-preview-interaction-cpu4`**, para «abrir fila» y «filtrar» de la vista previa del import, con objetivo de mediana ≤ 500 ms con la CPU ×4 (hoy 736 y 640 ms) y sin regresión: los cuatro flujos siguen ≤ 200 ms en escritorio y «aprobar» y la edición masiva no pasan de 500 ms con la CPU ×4. | Change 87 nuevo. La medición sigue informativa (no hace fallar la suite). Si el objetivo no se alcanza con el enfoque del design, se pregunta al owner antes de virtualizar o paginar. |

### Lote L4 ([docs/82](82-ui-lotes-l3-l5-questions.md))

| Id | Pregunta | Decisión | Efecto |
|---|---|---|---|
| D525 | 82-4: grupo de las secciones que docs/28 no ubica | (A) Flujo de caja en Planificar, Gastos atípicos en Analizar y Clasificación en Organizar. | Change 80 `refine-mobile-navigation`: la tabla de la decisión 1 del design pasa de recomendación a decisión; tareas 5.2 y 5.3 desbloqueadas; TC-PLATFORM-MOBNAV-006 a -009 pasan a `ready` en la tarea 1.2 del change (TC-009 ya tiene la ubicación de las tres secciones). |
| D526 | 82-5: selector de workspace en el teléfono | (A) Arriba del todo en el cajón «Más», antes de los grupos. Con un solo workspace, el cajón muestra solo su nombre. | Change 80: tarea 5.6 desbloqueada; TC-PLATFORM-MOBNAV-015 y -016 pasan a `ready` en la tarea 1.2. |

### Seguimientos de changes ya implementados

| Id | Origen | Decisión | Efecto |
|---|---|---|---|
| D527 | Change 76, informe (a): duración de la fusión | Se acepta que la fusión de una categoría con 10 000 porciones tarde 14–15 s en la máquina de desarrollo (objetivo de diseño 10 s) y se mantiene el aumento de `version` de cada transacción tocada, porque conserva la concurrencia optimista (`If-Match`) de las ediciones que compiten con la fusión. | Sin cambio de código. El test de API conserva el tope de 30 s. Si con los datos del owner la fusión resulta molesta, se abre un change de optimización. |
| D528 | Change 76, informe (b): migraciones extra | Se aceptan las dos migraciones extra, `20261127120100_commitments_definition_version_merge_update.sql` y `20261127120200_txn_conversion_provider_merge_grant.sql`, como excepciones estrechas de inmutabilidad. | Sin cambio. Ya documentadas en docs/08. |
| D529 | Change 76, informe (c): confirmación de la fusión | Se acepta la confirmación con una casilla y el nombre de la destino en el botón (en vez de escribir el nombre). | Sin cambio. |
| D530 | Change 76, informe (d): nombre en el recorrido | Sí: se agrega un `label` en `detailRefs` de la transición `MERGE` y de la anotación `MERGED_FROM` con el nombre de la otra parte en el momento de la fusión, para mostrarlo en el recorrido. | Change 88 nuevo, `fix-ui-followups-merge-label-escape` (`audit/lifecycle-timeline`, 1 ADDED). |
| D531 | Change 75, pregunta abierta: tags del cargo de tarjeta | (a) El formulario del cargo de tarjeta no edita los tags (lo implementado): viven en las porciones y reenviarlas arriesga `TRANSACTION_MANAGED_EXTERNALLY`. | Spec principal `transactions/transaction-recording` corregida al as-built en el requirement «Edición descriptiva de transacciones administradas desde la pantalla» (el change 75 está archivado). La API sigue aceptando tags por el requirement de los cargos de tarjeta. |
| D532 | Change 81 (L5), TC-PLATFORM-TABLES-008 | Se ajusta el escenario: Transacciones es una lista y no se convierte en tabla. El scenario pasa a verificar el cronograma de un préstamo a 360 px, que es lo que ya prueba el E2E. | Spec principal `platform/web-interface` (scenario renombrado a «Cronograma de un préstamo a 360 px») y TC-PLATFORM-TABLES-008 corregidos (el change 81 está archivado). |
| D533 | Change 86, hallazgo de WebKit | Se corrige en la app: el menú de la cuenta abierto con el ratón se cierra con Escape en WebKit y Safari (`apps/web/src/ui/AppFrame.tsx`), y se quita el foco manual del botón en el test de WebKit. | Change 88 (`platform/web-interface`, 1 ADDED). El change 80 (menú con `popover`, tarea 5.7) debe conservar el comportamiento. |

## Qué cambia en la práctica

- **Changes desbloqueados:** 80 (grupos y selector de workspace), 82 (íconos), 83 (M-29) y 84 (queda archivable tras retirar la etapa 2).
- **Changes nuevos:** 87 `refine-preview-interaction-cpu4` y 88 `fix-ui-followups-merge-label-escape`. Orden y paralelismo en [docs/03](03-openspec-strategy.md) §7.
- **Specs principales corregidas al as-built:** `transactions/transaction-recording` (D531) y `platform/web-interface` (D532).
- **Breakpoints del change 80:** el change 83 pasó los cortes de `globals.css` a em. El 80 escribe los suyos en em (768 px → 48em, 640 px → 40em), según la nota que deja su design.

## Preguntas que siguen abiertas

Ninguna bloquea. No estaban en la lista que contestó el owner:

1. **docs/82, pregunta 6** («Registrar» de la barra superior en el teléfono): sigue con su recomendación (A), mantener los dos accesos, que es lo que ya describe el change 80. No se toca ningún requirement.
2. **docs/82, preguntas 1 a 3 y 7:** aplicadas con la recomendación en los changes 79 y 81 (archivados), sin confirmación explícita del owner.
