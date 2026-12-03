---
id: TC-FORECAST-SERVICE-047
title: "La vista sin pronóstico anterior informa la corrida sin datos sin motivo de falla"
spec: forecast/expense-forecasting
related_specs: []
requirement: "Corrida sin datos suficientes informada sin error"
scenario: "Vista sin pronóstico anterior"
requirement_status: confirmed
fr: ["FR-FORECAST-005","FR-FORECAST-006"]
nfr: []
invariants: []
priority: medium
type: unit
level: unit
automation_status: automated
automated_tests:
  - apps/web/src/ui/forecasts/forecasts.test.tsx
status: automated
regression_suite: false
phase: 8
tags: ["ui"]
error_code: null
preconditions:
  - "Workspace \"W1 Personal Demo\" con moneda de reporte BOB, TZ America/La_Paz y día de inicio del mes financiero 1 salvo que el escenario diga otro"
  - "FixedClock en la fecha del escenario (TZ America/La_Paz); servicio de pronósticos simulado; datos ficticios"
input: {}
steps:
  - "\"R3\" es la primera corrida del workspace y terminó sin datos suficientes"
expected_result:
  - "la vista indica que todavía no hay un pronóstico y que la última corrida terminó sin datos suficientes"
  - "no muestra ningún motivo de falla"
created: 2026-12-02
updated: 2026-12-02
---

# TC-FORECAST-SERVICE-047 — La vista sin pronóstico anterior informa la corrida sin datos sin motivo de falla

## Intención

Verifica el scenario "Vista sin pronóstico anterior" del requirement "Corrida sin datos suficientes informada sin error" de `forecast/expense-forecasting` (FR-FORECAST-005, FR-FORECAST-006).

## Escenario

```gherkin
Dado Workspace "W1 Personal Demo" con moneda de reporte BOB y TZ America/La_Paz
Cuando "R3" es la primera corrida del workspace y terminó sin datos suficientes
Entonces la vista indica que todavía no hay un pronóstico y que la última corrida terminó sin datos suficientes
Y no muestra ningún motivo de falla
```

## Notas

- Change `fix-forecast-run-insufficient-data` (Phase 8, decisión D534 de docs/88). Datos ficticios; fechas fijas con `FixedClock` en America/La_Paz; montos como strings decimales; ningún dato real del owner.
