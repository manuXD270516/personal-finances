# Propuesta: refine-preview-interaction-cpu4

## Why

La medición informativa del change 83 (`refine-perceived-performance`, tarea 7.7) repitió los flujos de la vista previa del import con 2 000 filas y el procesador ralentizado cuatro veces, para estimar un teléfono modesto. «Abrir fila» (decidir un posible duplicado) dio una mediana de **736 ms** (1112 / 688 / 736) y «filtrar», **640 ms** (856 / 640 / 528), por encima del aviso de 500 ms del informe. «Aprobar» (144 ms) y la edición masiva (136 ms) quedan bien, y en escritorio ningún flujo pasa de 200 ms (abrir fila 128, filtrar 96). El owner eligió hacer un change chico con objetivo **≤ 500 ms con la CPU ×4** (D524, pregunta 8 de [docs/85](../../../docs/85-ui-lotes-l6-l7-questions.md), respuesta en [docs/86](../../../docs/86-ui-lotes-y-seguimientos-decisions.md)).

## What Changes

- **Objetivo con procesador lento:** con 2 000 filas cargadas y la CPU ×4, la mediana de tres mediciones locales de «abrir fila» y de «filtrar» DEBE quedar ≤ 500 ms.
- **Sin regresión:** los cuatro flujos siguen ≤ 200 ms en escritorio (la regla del change 83) y «aprobar» y la edición masiva no pasan de 500 ms con la CPU ×4.
- **Mismo resultado:** decidir filas seguidas registra todas las decisiones, el foco queda en el botón usado y el filtro muestra las mismas filas que hoy.
- **Enfoque (design):** primero perfilar con la CPU ×4 para ubicar el costo; después, que decidir una fila vuelva a dibujar solo esa fila (filas memorizadas con propiedades estables) y que el filtro marque su botón en el mismo cuadro y deje el resto de la actualización como trabajo de baja prioridad. Sin dependencias nuevas.
- **Fuera de alcance:** virtualizar o paginar la vista previa (la pregunta 7 de docs/82 la dejó sin paginar), `content-visibility` en filas, cambios de API o del contrato de la vista previa, otras pantallas, y volver la medición un gate de CI (sigue informativa).

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities
- `platform/web-interface`: 2 ADDED (Could): respuesta de la vista previa del import con un procesador lento, y resultado correcto con la actualización diferida.

## Impact

**Specs impactadas:** `platform/web-interface` (2 ADDED). Lee sin modificar los requirements del change 83 «Respuesta a la interacción sin empeorar» y «Medición de la respuesta con un procesador lento», y `imports/import-pipeline` (revisión de la vista previa).

**Componentes/contextos impactados:** `apps/web` (capa interface): `src/ui/imports/ReviewStep.tsx`, `PreviewTable.tsx`, `ReviewTools.tsx` y `RowDetail.tsx` según lo que muestre el perfil; `tests/e2e/specs/inp.spec.ts` y `tests/e2e/src/inp.ts` (estado frente al objetivo de 500 ms en la columna con la CPU ×4). Ningún contexto de dominio.

**APIs impactadas:** ninguna (`contracts/openapi` no cambia).

**Tablas impactadas:** ninguna.

**Eventos impactados:** ninguno.

**Migraciones requeridas:** ninguna.

**Test cases:** AÑADIDOS — TC-PLATFORM-PREVIEWCPU-001..005. MODIFICADOS — ninguno (TC-PLATFORM-PERCEIVED-004, -005 y -022 siguen igual y deben quedar en verde). DEPRECADOS — ninguno.

**Impacto de regresión:** medio y acotado a la revisión de la vista previa del import. Mitigación: los TC de imports existentes (`imports.spec.ts`, tests de componentes de `ReviewStep`), la suite `inp` con las dos columnas y la suite E2E completa dos veces.

**Riesgos introducidos:** sin RISK-id registrado. Una fila memorizada que no se vuelve a dibujar cuando cambia un dato que no está en sus propiedades (mitigado con TC-PLATFORM-PREVIEWCPU-004 y -005) y una lista que muestra el resultado anterior durante un instante tras filtrar (mitigado: el botón del filtro se marca en el mismo cuadro y la lista nueva reemplaza entera a la anterior, nunca un estado mezclado; TC-PLATFORM-PREVIEWCPU-005).

**Invariantes afectadas:** ninguna (no toca dinero, ledger, FX ni periodos).
