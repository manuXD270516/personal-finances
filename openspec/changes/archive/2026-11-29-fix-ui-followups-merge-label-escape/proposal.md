# Propuesta: fix-ui-followups-merge-label-escape

## Why

Dos seguimientos chicos que el owner aprobó el 2026-11-29 ([docs/86](../../../docs/86-ui-lotes-y-seguimientos-decisions.md)):

- **D530 (change 76, informe, punto d).** La fusión de categorías y contrapartes (`add-category-and-counterparty-merge`, archivado) registra en el recorrido la transición `MERGE` con el id de la destino (`detailRefs.mergedInto`) y la anotación `MERGED_FROM` con el id de la origen (`detailRefs.mergedFrom`). El dominio del recorrido solo admite en `detailRefs` ids y enteros, así que el recorrido no puede mostrar el **nombre** de la otra parte, que es lo que pide el scenario «Recorrido de una categoría fusionada» («con la destino "Supermercado"»). Además, una origen fusionada queda archivada y su nombre puede cambiar después: el nombre que importa es el que tenía al fusionar.
- **D533 (change 86, hallazgo de WebKit).** En WebKit y Safari un clic en un botón no le da el foco. El menú de la cuenta (`AppFrame.tsx`) cierra con Escape desde un `onKeyDown` de su contenedor, así que, abierto con el ratón, Escape no lo cierra. El test de WebKit de `app-shell.spec.ts` enfoca el botón a mano para pasar; eso oculta el defecto.

## What Changes

- **Nombre en el recorrido de la fusión:** la transición `MERGE` de la origen y la anotación `MERGED_FROM` de la destino guardan en `detailRefs.label` el nombre de la otra parte en el momento de la fusión, y el recorrido lo muestra. Los recorridos anteriores, sin `label`, se ven como hasta ahora. Renombrar después no cambia el nombre registrado.
- **Escape del menú de la cuenta:** con el menú abierto, Escape lo cierra y devuelve el foco al botón aunque el foco no esté dentro del menú (abierto con el ratón en WebKit). El test de WebKit deja de enfocar el botón a mano.
- **Fuera de alcance:** el nombre en las anotaciones de cada transacción tocada por la fusión (`MOVED` y la del `operationId`), el `label` en los exports CSV y PDF del recorrido (hoy no muestran `detailRefs`), rellenar el `label` en las fusiones ya hechas, el menú con `popover` (tarea 5.7 del change 80) y el foco con Tab en los enlaces de WebKit (preferencia del navegador, no un defecto de la app).

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities
- `audit/lifecycle-timeline`: 1 ADDED (Could): nombre de la otra parte en el recorrido de una fusión.
- `platform/web-interface`: 1 ADDED (Should): menú de la cuenta que se cierra con Escape en todos los navegadores.

## Impact

**Specs impactadas:** `audit/lifecycle-timeline` (1 ADDED) y `platform/web-interface` (1 ADDED). Lee sin modificar `classification/categories` y `classification/counterparties` (fusión).

**Componentes/contextos impactados:** AUDIT (domain: validación de `detailRefs` en `lifecycle-entry.ts`, que admite la clave `label` como texto); CLASSIFICATION (application: `merge.service.ts` escribe `label` en la transición y en la anotación); `apps/web` (interface: `src/ui/lifecycle` muestra el nombre; `src/ui/AppFrame.tsx`, Escape del menú); `tests/e2e/specs/app-shell.spec.ts`.

**APIs impactadas:** `contracts/openapi/finance-api.v1.yaml`: solo la descripción de `detailRefs` en `LifecycleTransition` y `LifecycleAnnotation` (el esquema ya admite texto: `additionalProperties: oneOf [string, integer]`). Aditivo; `oasdiff` limpio. Sin códigos de error nuevos.

**Tablas impactadas:** ninguna (`detailRefs` ya es JSON en la tabla del recorrido).

**Eventos impactados:** ninguno (`classification.CategoriesMerged.v1` y `CounterpartiesMerged.v1` no cambian).

**Migraciones requeridas:** ninguna.

**Test cases:** AÑADIDOS — TC-AUDIT-LIFECYCLE-030..032 y TC-PLATFORM-WEBUI-025. MODIFICADOS — ninguno (TC-AUDIT-LIFECYCLE-028 y -029 siguen en verde). DEPRECADOS — ninguno.

**Impacto de regresión:** bajo. La validación de `detailRefs` se amplía solo para la clave `label`; las demás claves siguen exigiendo id o entero (test existente). El export e import del workspace incluye el recorrido: un `label` debe pasar la ida y vuelta.

**Riesgos introducidos:** sin RISK-id registrado. El nombre es un dato del usuario dentro del workspace (mismo alcance y RLS que el recorrido); no sale en logs ni en métricas.

**Invariantes afectadas:** ninguna (no toca dinero, ledger, FX ni periodos).
