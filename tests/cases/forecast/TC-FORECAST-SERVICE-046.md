---
id: TC-FORECAST-SERVICE-046
title: "La corrida sin datos deja la operación exitosa, su recorrido y ningún hecho"
spec: forecast/expense-forecasting
related_specs: []
requirement: "Corrida sin datos suficientes informada sin error"
scenario: "Operación y recorrido de la corrida sin datos"
requirement_status: confirmed
fr: ["FR-FORECAST-005","FR-FORECAST-006"]
nfr: []
invariants: []
priority: high
type: integration
level: api
automation_status: automated
automated_tests:
  - packages/contexts/forecasting/src/application/insufficient-data.test.ts
  - apps/api/test/api/forecasting.api.test.ts
status: automated
regression_suite: false
phase: 8
tags: ["run","lifecycle","outbox"]
error_code: null
preconditions:
  - "Workspace \"W1 Personal Demo\" con moneda de reporte BOB, TZ America/La_Paz y día de inicio del mes financiero 1 salvo que el escenario diga otro"
  - "FixedClock en la fecha del escenario (TZ America/La_Paz); servicio de pronósticos simulado; datos ficticios"
input: {}
steps:
  - "la corrida \"R3\" termina sin datos suficientes el 2026-11-02"
expected_result:
  - "la operación de \"R3\" termina exitosa al 100 %"
  - "el recorrido de \"R3\" muestra el paso de en curso a sin datos suficientes"
  - "no se publica ningún hecho de pronóstico generado de \"R3\""
created: 2026-12-02
updated: 2026-12-02
---

# TC-FORECAST-SERVICE-046 — La corrida sin datos deja la operación exitosa, su recorrido y ningún hecho

## Intención

Verifica el scenario "Operación y recorrido de la corrida sin datos" del requirement "Corrida sin datos suficientes informada sin error" de `forecast/expense-forecasting` (FR-FORECAST-005, FR-FORECAST-006).

## Escenario

```gherkin
Dado Workspace "W1 Personal Demo" con moneda de reporte BOB y TZ America/La_Paz
Cuando la corrida "R3" termina sin datos suficientes el 2026-11-02
Entonces la operación de "R3" termina exitosa al 100 %
Y el recorrido de "R3" muestra el paso de en curso a sin datos suficientes
Y no se publica ningún hecho de pronóstico generado de "R3"
```

## Notas

- Change `fix-forecast-run-insufficient-data` (Phase 8, decisión D534 de docs/88). Datos ficticios; fechas fijas con `FixedClock` en America/La_Paz; montos como strings decimales; ningún dato real del owner.
