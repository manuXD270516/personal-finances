# 88: Decisión del owner sobre la corrida de pronóstico sin datos suficientes

> **Fecha:** 2026-12-02 · **Origen:** hallazgo del nightly sobre la corrida de pronóstico de un workspace sin gastos en los dos últimos periodos terminados · **Relacionado:** change 64 `add-ml-forecasting-service` (design §11 y §12), change 66 `add-predicted-cash-flow-band`, change `fix-forecast-run-insufficient-data`, [docs/66](66-phase-8-consolidation-decisions.md) (D410–D442), [docs/38](38-estado-y-pendientes.md) §1.5, [docs/03](03-openspec-strategy.md) §7

## Numeración

Los ids siguen al último usado en `origin/main`: D533 ([docs/86](86-ui-lotes-y-seguimientos-decisions.md)). Este documento usa **D534–D537**.

## Pregunta

Si un workspace no tiene ninguna transacción en los dos últimos periodos terminados, la corrida de pronóstico termina `FAILED` con `failureReason = INVALID_OUTPUT` y la vista `/pronosticos` muestra «el servicio devolvió una respuesta inválida», en vez de terminar `INSUFFICIENT_DATA` («sin datos suficientes»). El design del change 64 (§11 y §12) no contempla el caso.

**Causa, verificada en el código el 2026-12-02** (sin reproducirla en producción):

1. `ReadinessGate.applyGaps` (`packages/contexts/forecasting/src/domain/readiness-gate.ts`) corta la historia después del último tramo de 2 o más periodos sin transacciones. Si ese tramo está al final, la historia queda vacía y las series principales (gasto total, ingreso total, grupos y categorías) quedan `INSUFFICIENT`.
2. Las series del gasto variable líquido por moneda (`LIQUID_VARIABLE_OUTFLOW`, change 66) se arman en `ExecuteForecastRun.prepareLiquid` sin pasar por la regla de huecos: los periodos vacíos cuentan como cero y la serie sigue con 3 o más periodos (`SIMPLE` o `MODEL`).
3. `ExecuteForecastRun.process` decide si hay algo que enviar con todas las series, líquidas incluidas. Como la líquida tiene datos, llama al servicio en vez de terminar `INSUFFICIENT_DATA`.
4. `finishComplete` cuenta como publicadas solo las series principales. Con 0 publicadas, marca la corrida `FAILED` (`INVALID_OUTPUT`) sin reintento, aunque el servicio no devolvió nada inválido.

## Opciones

| Opción | Efecto |
|---|---|
| (a) `INSUFFICIENT_DATA` | Si ninguna serie de gasto tiene datos suficientes, la corrida termina `INSUFFICIENT_DATA`, sin error, y la vista muestra el aviso de datos insuficientes. |
| (b) Dejarlo | La corrida sigue terminando `FAILED` (`INVALID_OUTPUT`). El owner ve un error del servicio que no existe. |
| (c) Decidir después | Se anota en docs/38 y no se toca el código. |

**Recomendación:** (a). Es lo que ya pide el requirement «Corrida de pronóstico con ciclo de vida» del change 64 («una corrida sin ninguna serie con datos suficientes DEBE terminar como sin datos suficientes»), y un error falso le quita sentido a la marca «no pudo actualizarse».

## Decisión

| Id | Pregunta | Decisión | Efecto |
|---|---|---|---|
| D534 | Corrida de pronóstico sin gasto en los dos últimos periodos terminados | **(a)**, la recomendada (owner, 2026-12-02). Si todas las series de gasto quedan insuficientes, la corrida termina `INSUFFICIENT_DATA` y la vista muestra el aviso de datos insuficientes, no un error. | Change nuevo `fix-forecast-run-insufficient-data` (`forecast/expense-forecasting`, 3 ADDED). TC-FORECAST-SERVICE-041..047 en `draft`. Sin migraciones, sin contratos nuevos y sin cambios de UI. |

## Cómo se aplica (design del change)

- El resultado de la corrida lo deciden solo las **series principales** (las de `ReadinessGate.evaluate`). Las líquidas nunca deciden si una corrida se completa ni si termina sin datos.
- Sin ninguna serie principal con datos suficientes, la corrida termina `INSUFFICIENT_DATA` **sin llamar al servicio**: `failureReason` nulo, `seriesCount = {published: 0, insufficient: <series principales>, invalid: 0}`, operación `SUCCEEDED`, recorrido `no_data` y ningún hecho `forecast.ForecastGenerated.v1`. La corrida completada vigente, si la hay, no se reemplaza.
- La regla de huecos se aplica también a las series líquidas, como ya exigen el requirement «Huecos en la historia» del change 64 («la historia de todas las series») y el del change 66 («la misma preparación de datos que las demás series»).
- `INVALID_OUTPUT` queda solo para el caso real: se enviaron series principales y el servicio no devolvió ninguna válida.

## Preguntas derivadas (contestadas el 2026-12-02)

El owner las contestó el 2026-12-02, las tres con la recomendación (A); las respuestas están en «Respuestas del owner» al final.

1. **¿El ingreso total cuenta como serie principal?** La decisión habla de «series de gasto». Hoy, si el ingreso total tiene datos suficientes y ninguna serie de gasto los tiene (por ejemplo, un workspace que cargó solo sus sueldos de meses anteriores), la corrida se completa y publica solo el ingreso. Con la regla de huecos el caso no se da en el escenario del nightly, porque los huecos cortan el gasto y el ingreso por igual.
   - (A) El ingreso cuenta: la corrida se completa con el ingreso y cada serie de gasto muestra su aviso de datos insuficientes. Es lo que hace hoy y lo que dice el requirement del change 64.
   - (B) Solo cuenta el gasto: sin ninguna serie de gasto con datos, la corrida termina `INSUFFICIENT_DATA` aunque el ingreso tenga datos, y el pronóstico del ingreso no se publica.
   - **Recomendación: (A).** No pierde un pronóstico válido y no cambia el comportamiento actual. Afecta las tareas 2.2 y 3.1 del change.
2. **Series líquidas con datos y ninguna serie principal.** Tras aplicar la regla de huecos a las líquidas, el caso solo se da sin huecos y con muy poca historia principal (por ejemplo, gasto clasificado como recurrente resuelto que deja la historia variable en cero). Hoy la corrida falla con `INVALID_OUTPUT`.
   - (A) `INSUFFICIENT_DATA` sin llamar al servicio. Las series líquidas con datos no se guardan en esa corrida, porque no se pronosticaron y la banda del flujo de caja lee solo la corrida completada vigente.
   - (B) Llamar al servicio solo con las líquidas y completar la corrida con ellas, para que el flujo de caja tenga banda aunque la vista `/pronosticos` no tenga series.
   - **Recomendación: (A).** Cumple la decisión D534 y el requirement del change 64; (B) exigiría que una corrida completada tenga 0 series publicadas, lo que hoy prohíbe la máquina de estados. Afecta la tarea 3.1.
3. **Explicar el motivo en la vista cuando no hay pronóstico vigente.** Con una corrida `INSUFFICIENT_DATA` y sin ninguna completada antes, la vista muestra «Todavía no hay un pronóstico» y, en el panel del servicio, «Última corrida: sin datos suficientes». No dice que faltan registros en los dos últimos periodos.
   - (A) Dejarlo así en este change.
   - (B) Agregar un aviso con los periodos que faltan (necesita leer las series de esa corrida en la consulta del pronóstico vigente: cambio aditivo de contrato).
   - **Recomendación: (A).** Cumple la decisión (aviso de datos insuficientes, sin error). (B) puede ir en un change Could aparte si el owner lo pide.

## Respuestas del owner

El owner contestó el 2026-12-02 las tres preguntas derivadas, las tres con la opción recomendada (A).

| Id | Pregunta | Decisión | Efecto |
|---|---|---|---|
| D535 | 1: ¿el ingreso total cuenta como serie principal? | (A) Sí. Un workspace con ingreso con datos suficientes y sin ninguna serie de gasto con datos completa la corrida con el pronóstico del ingreso y el aviso de datos insuficientes en cada serie de gasto. | Change `fix-forecast-run-insufficient-data`, decisión 1 del design (`isPrincipalSeries` incluye `TOTAL_INCOME`); tareas 2.2 y 3.1 sin cambios. |
| D536 | 2: series líquidas con datos y ninguna principal | (A) `INSUFFICIENT_DATA` sin llamar al servicio; las series líquidas con datos no se guardan en esa corrida. | Decisiones 2 y 3 del design; tarea 3.1 y TC-FORECAST-SERVICE-042 sin cambios. |
| D537 | 3: explicar en la vista los periodos que faltan sin pronóstico vigente | (A) No en este change: la vista sigue mostrando «Todavía no hay un pronóstico» y «Última corrida: sin datos suficientes». Si el owner lo pide más adelante, va en un change Could aparte. | Fuera de alcance del change; tarea 6.1 sin cambios. |
