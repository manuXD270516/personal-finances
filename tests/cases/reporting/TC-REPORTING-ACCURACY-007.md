---
id: TC-REPORTING-ACCURACY-007
title: "Sin ninguna corrida completada el reporte 16 indica que no hay pronóstico que evaluar"
spec: reporting/financial-reports
related_specs: []
requirement: "Pronóstico vs real sin periodos evaluados"
scenario: "Sin ninguna corrida completada"
requirement_status: confirmed
fr: ["FR-FORECAST-009","FR-REPORTING-008"]
nfr: []
invariants: []
priority: medium
type: api
level: api
automation_status: automated
automated_tests:
  - packages/contexts/reporting/src/application/forecast-vs-actual.queries.test.ts
  - apps/web/src/ui/forecasts/forecast-accuracy.test.tsx
status: automated
regression_suite: false
phase: 8
tags: ["reports","insufficient-data"]
error_code: null
preconditions:
  - "Workspace \"W1 Personal Demo\" con moneda de reporte BOB, TZ America/La_Paz y día de inicio del mes financiero 1 salvo que el escenario diga otro"
  - "FixedClock en la fecha del escenario (TZ America/La_Paz); datos ficticios"
input: {}
steps:
  - "las dos corridas del workspace, del 2026-11-01 y del 2026-12-01, terminaron sin datos suficientes"
expected_result:
  - "el reporte indica que todavía no hay un pronóstico que evaluar, sin primer periodo ni cifras"
created: 2026-12-03
updated: 2026-12-03
---

# TC-REPORTING-ACCURACY-007 — Sin ninguna corrida completada el reporte 16 indica que no hay pronóstico que evaluar

## Intención

Verifica el scenario "Sin ninguna corrida completada" del requirement "Pronóstico vs real sin periodos evaluados" de `reporting/financial-reports` (FR-FORECAST-009, FR-REPORTING-008).

## Escenario

```gherkin
Dado Workspace "W1 Personal Demo" con moneda de reporte BOB y TZ America/La_Paz
Cuando las dos corridas del workspace, del 2026-11-01 y del 2026-12-01, terminaron sin datos suficientes
Entonces el reporte indica que todavía no hay un pronóstico que evaluar, sin primer periodo ni cifras
```

## Notas

- Change `add-forecast-accuracy` (Phase 8). Datos ficticios; fechas fijas con `FixedClock` en America/La_Paz; montos como strings decimales; ningún dato real del owner.
- Decisiones: D534 (docs/88: la corrida sin datos suficientes no es un error) y D537 (la vista no explica los periodos que faltan).
