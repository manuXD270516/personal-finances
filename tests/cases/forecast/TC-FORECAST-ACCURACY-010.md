---
id: TC-FORECAST-ACCURACY-010
title: "Un periodo sin registros no se evalúa hasta que recibe transacciones dentro de la ventana"
spec: forecast/expense-forecasting
related_specs: []
requirement: "Evaluación al terminar el periodo con reevaluación acotada"
scenario: "Periodo sin registros"
requirement_status: confirmed
fr: ["FR-FORECAST-009"]
nfr: []
invariants: []
priority: medium
type: integration
level: application
automation_status: automated
automated_tests:
  - packages/contexts/forecasting/src/application/forecast-accuracy.test.ts
status: automated
regression_suite: false
phase: 8
tags: ["accuracy","scheduler"]
error_code: null
preconditions:
  - "Workspace \"W1 Personal Demo\" con moneda de reporte BOB, TZ America/La_Paz y día de inicio del mes financiero 1 salvo que el escenario diga otro"
  - "FixedClock en la fecha del escenario (TZ America/La_Paz); datos ficticios"
input: {}
steps:
  - "el workspace no tiene ninguna transacción de 2026-11 el 2026-12-06 y el 2026-12-20 se importan sus gastos"
expected_result:
  - "el trabajo del 2026-12-06 no evalúa 2026-11 y el del 2026-12-21 lo evalúa por primera vez"
created: 2026-12-03
updated: 2026-12-03
---

# TC-FORECAST-ACCURACY-010 — Un periodo sin registros no se evalúa hasta que recibe transacciones dentro de la ventana

## Intención

Verifica el scenario "Periodo sin registros" del requirement "Evaluación al terminar el periodo con reevaluación acotada" de `forecast/expense-forecasting` (FR-FORECAST-009).

## Escenario

```gherkin
Dado Workspace "W1 Personal Demo" con moneda de reporte BOB y TZ America/La_Paz
Cuando el workspace no tiene ninguna transacción de 2026-11 el 2026-12-06 y el 2026-12-20 se importan sus gastos
Entonces el trabajo del 2026-12-06 no evalúa 2026-11 y el del 2026-12-21 lo evalúa por primera vez
```

## Notas

- Change `add-forecast-accuracy` (Phase 8). Datos ficticios; fechas fijas con `FixedClock` en America/La_Paz; montos como strings decimales; ningún dato real del owner.
- Decisiones: D440 (docs/66: gracia y reevaluación de los 3 últimos periodos) y la regla de huecos del change 64 (un periodo sin transacciones es un hueco); supuesto 1 del design.
