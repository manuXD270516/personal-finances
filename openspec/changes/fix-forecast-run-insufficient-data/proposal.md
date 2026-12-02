# Propuesta: fix-forecast-run-insufficient-data

## Why

Si un workspace no tiene ninguna transacción en los dos últimos periodos terminados, la corrida de pronóstico termina `FAILED` con `failureReason = INVALID_OUTPUT` y la vista `/pronosticos` muestra «el servicio devolvió una respuesta inválida». Lo correcto es `INSUFFICIENT_DATA` («sin datos suficientes»), como ya pide el requirement «Corrida de pronóstico con ciclo de vida» del change `add-ml-forecasting-service`. El owner lo decidió el 2026-12-02 (D534, [docs/88](../../../docs/88-forecast-insufficient-data-decision.md)): si todas las series de gasto quedan insuficientes, la corrida termina sin datos suficientes y la vista muestra el aviso, no un error.

Causa, verificada en el código: la regla de huecos corta la historia de las series principales y las deja vacías, pero las series del gasto variable líquido (`LIQUID_VARIABLE_OUTFLOW`, change `add-predicted-cash-flow-band`) no pasan por esa regla y siguen con datos. El ejecutor decide si hay algo que enviar mirando todas las series, llama al servicio y, como solo cuenta las series principales publicadas, marca la corrida `FAILED` (`INVALID_OUTPUT`) sin reintento.

## What Changes

- El resultado de la corrida lo deciden solo las series principales (gasto total, ingreso total, grupos, categorías y «Otras categorías»). Sin ninguna con datos suficientes, la corrida termina `INSUFFICIENT_DATA` **sin llamar al servicio**, aunque haya series líquidas con datos.
- La regla de huecos se aplica también a las series líquidas (lo exigen ya «Huecos en la historia» del change 64 y «la misma preparación de datos» del change 66).
- `INVALID_OUTPUT` queda para el caso real: se enviaron series principales y ninguna volvió válida.
- La corrida sin datos se informa sin error: operación `SUCCEEDED`, recorrido con el paso a sin datos suficientes, sin hecho `forecast.ForecastGenerated.v1`, sin marca de pronóstico desactualizado y con el estado «sin datos suficientes» en el panel del servicio.

**Fuera de alcance:** explicar en la vista los periodos que faltan cuando no hay pronóstico vigente (pregunta 3 de docs/88); pronosticar las series líquidas sin series principales (pregunta 2); cambios de umbrales, de la regla de huecos para las series principales o del servicio Python; migraciones y contratos.

## Capabilities

### New Capabilities

- Ninguna.

### Modified Capabilities

- `forecast/expense-forecasting`: 3 requirements ADDED (resultado decidido por las series principales, huecos en el gasto variable líquido y corrida sin datos informada sin error). La capability todavía no está en `openspec/specs/`: la crea el change 64 al archivarse (ver design, «Plan de migración»).

## Impact

**Specs impactadas:** `forecast/expense-forecasting` (3 ADDED: 2 Must y 1 Should).

**Componentes/contextos impactados:** `@pf/forecasting`, capa de dominio (`ReadinessGate.evaluateLiquid`) y de aplicación (`ExecuteForecastRun`: `process`, `prepare`, `prepareLiquid`, `finishNoData`, `storedFor`). La UI no cambia: ya muestra `INSUFFICIENT_DATA` como «sin datos suficientes» sin motivo de falla; se agrega su prueba.

**APIs impactadas (contracts/openapi):** ninguna. `ForecastRunStatus` ya incluye `INSUFFICIENT_DATA` y los motivos de preparación (`GAP_TRUNCATED`) ya existen.

**Tablas impactadas:** ninguna en su esquema. `forecasting.forecast_run` y `forecasting.forecast_series` reciben filas con valores que ya admiten.

**Eventos impactados (contracts/events):** ninguno. `forecast.ForecastGenerated.v1` se sigue publicando solo al completarse una corrida.

**Migraciones requeridas:** ninguna.

**Test cases:** AÑADIDOS TC-FORECAST-SERVICE-041..048 (`draft`). MODIFICADOS: ninguno. DEPRECADOS: ninguno.

**Impacto de regresión:** las series líquidas de un workspace con un tramo de 2 o más periodos vacíos empiezan después de ese tramo, así que la banda del flujo de caja puede tener menos historia (o ninguna) que hoy. Los workspaces sin huecos no cambian. La corrida con series principales enviadas y ninguna válida sigue terminando `FAILED` (`INVALID_OUTPUT`).

**Riesgos introducidos:** ninguno registrado. No toca dinero, ledger, FX ni redondeo (sin invariantes INV afectadas).
