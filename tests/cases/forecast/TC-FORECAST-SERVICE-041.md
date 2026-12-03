---
id: TC-FORECAST-SERVICE-041
title: "La corrida sin registros en los dos últimos periodos termina sin datos suficientes y sin llamar al servicio"
spec: forecast/expense-forecasting
related_specs: []
requirement: "Resultado de la corrida decidido por las series principales"
scenario: "Sin registros en los dos últimos periodos terminados"
requirement_status: confirmed
fr: ["FR-FORECAST-002","FR-FORECAST-005"]
nfr: []
invariants: []
priority: critical
type: integration
level: api
automation_status: automated
automated_tests:
  - packages/contexts/forecasting/src/application/insufficient-data.test.ts
  - packages/contexts/forecasting/src/domain/forecast-run.test.ts
  - packages/contexts/forecasting/src/domain/readiness-gate.test.ts
  - apps/api/test/api/forecasting.api.test.ts
status: automated
regression_suite: false
phase: 8
tags: ["run","readiness"]
error_code: null
preconditions:
  - "Workspace \"W1 Personal Demo\" con moneda de reporte BOB, TZ America/La_Paz y día de inicio del mes financiero 1 salvo que el escenario diga otro"
  - "FixedClock en la fecha del escenario (TZ America/La_Paz); servicio de pronósticos simulado; datos ficticios"
input: {}
steps:
  - "el workspace tiene transacciones de 2026-03 a 2026-08, ninguna en 2026-09 ni en 2026-10, la corrida \"R2\" completada el 2026-10-20 es la vigente y la corrida \"R3\" se ejecuta el 2026-11-02"
expected_result:
  - "\"R3\" termina sin datos suficientes, sin motivo de falla, con 0 series publicadas, 2 con datos insuficientes (gasto total e ingreso total) y 0 inválidas"
  - "no se envía ninguna petición al servicio de pronósticos"
  - "\"R2\" sigue siendo el pronóstico vigente"
created: 2026-12-02
updated: 2026-12-02
---

# TC-FORECAST-SERVICE-041 — La corrida sin registros en los dos últimos periodos termina sin datos suficientes y sin llamar al servicio

## Intención

Verifica el scenario "Sin registros en los dos últimos periodos terminados" del requirement "Resultado de la corrida decidido por las series principales" de `forecast/expense-forecasting` (FR-FORECAST-002, FR-FORECAST-005).

## Escenario

```gherkin
Dado Workspace "W1 Personal Demo" con moneda de reporte BOB y TZ America/La_Paz
Cuando el workspace tiene transacciones de 2026-03 a 2026-08, ninguna en 2026-09 ni en 2026-10, la corrida "R2" completada el 2026-10-20 es la vigente y la corrida "R3" se ejecuta el 2026-11-02
Entonces "R3" termina sin datos suficientes, sin motivo de falla, con 0 series publicadas, 2 con datos insuficientes (gasto total e ingreso total) y 0 inválidas
Y no se envía ninguna petición al servicio de pronósticos
Y "R2" sigue siendo el pronóstico vigente
```

## Notas

- Change `fix-forecast-run-insufficient-data` (Phase 8, decisión D534 de docs/88). Datos ficticios; fechas fijas con `FixedClock` en America/La_Paz; montos como strings decimales; ningún dato real del owner.
