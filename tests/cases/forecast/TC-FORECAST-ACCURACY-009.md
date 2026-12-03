---
id: TC-FORECAST-ACCURACY-009
title: "Una corrida sin datos suficientes no aporta evaluaciones y se evalúa la conservada anterior"
spec: forecast/expense-forecasting
related_specs: []
requirement: "Precisión de los pronósticos frente al real"
scenario: "Corrida del periodo sin datos suficientes"
requirement_status: confirmed
fr: ["FR-FORECAST-009"]
nfr: []
invariants: []
priority: medium
type: domain
level: application
automation_status: automated
automated_tests:
  - packages/contexts/forecasting/src/application/forecast-accuracy.test.ts
status: automated
regression_suite: false
phase: 8
tags: ["accuracy","insufficient-data"]
error_code: null
preconditions:
  - "Workspace \"W1 Personal Demo\" con moneda de reporte BOB, TZ America/La_Paz y día de inicio del mes financiero 1 salvo que el escenario diga otro"
  - "FixedClock en la fecha del escenario (TZ America/La_Paz); datos ficticios"
input: {}
steps:
  - "la corrida del 2026-11-01 terminó sin datos suficientes y la última corrida completada hasta ese día, la del 2026-10-20, pronosticó el gasto total de 2026-11 a 2 periodos hacia adelante"
expected_result:
  - "la evaluación de 2026-11 no tiene filas a 1 periodo hacia adelante"
  - "evalúa el gasto total de 2026-11 de la corrida del 2026-10-20 a 2 periodos hacia adelante"
created: 2026-12-03
updated: 2026-12-03
---

# TC-FORECAST-ACCURACY-009 — Una corrida sin datos suficientes no aporta evaluaciones y se evalúa la conservada anterior

## Intención

Verifica el scenario "Corrida del periodo sin datos suficientes" del requirement "Precisión de los pronósticos frente al real" de `forecast/expense-forecasting` (FR-FORECAST-009).

## Escenario

```gherkin
Dado Workspace "W1 Personal Demo" con moneda de reporte BOB y TZ America/La_Paz
Cuando la corrida del 2026-11-01 terminó sin datos suficientes y la última corrida completada hasta ese día, la del 2026-10-20, pronosticó el gasto total de 2026-11 a 2 periodos hacia adelante
Entonces la evaluación de 2026-11 no tiene filas a 1 periodo hacia adelante
  Y evalúa el gasto total de 2026-11 de la corrida del 2026-10-20 a 2 periodos hacia adelante
```

## Notas

- Change `add-forecast-accuracy` (Phase 8). Datos ficticios; fechas fijas con `FixedClock` en America/La_Paz; montos como strings decimales; ningún dato real del owner.
- Decisiones: D420 (docs/66: corridas conservadas) y D534/D536 (docs/88: una corrida sin datos suficientes no guarda series ni puntos).
