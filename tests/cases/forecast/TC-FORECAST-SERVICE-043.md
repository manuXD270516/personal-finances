---
id: TC-FORECAST-SERVICE-043
title: "Con series principales enviadas y ninguna válida la corrida sigue fallando por salida inválida"
spec: forecast/expense-forecasting
related_specs: []
requirement: "Resultado de la corrida decidido por las series principales"
scenario: "Series principales enviadas y ninguna válida"
requirement_status: confirmed
fr: ["FR-FORECAST-002","FR-FORECAST-005"]
nfr: []
invariants: []
priority: high
type: domain
level: application
automation_status: automated
automated_tests:
  - packages/contexts/forecasting/src/application/insufficient-data.test.ts
status: automated
regression_suite: false
phase: 8
tags: ["run","validation","regression"]
error_code: null
preconditions:
  - "Workspace \"W1 Personal Demo\" con moneda de reporte BOB, TZ America/La_Paz y día de inicio del mes financiero 1 salvo que el escenario diga otro"
  - "FixedClock en la fecha del escenario (TZ America/La_Paz); servicio de pronósticos simulado; datos ficticios"
input: {}
steps:
  - "la corrida \"R5\" envía el gasto total con 8 periodos y la serie líquida en BOB, y el servicio devuelve para el gasto total de 2026-11 un valor esperado de 900.00 BOB con intervalo del 80 % de 950.00 BOB a 1100.00 BOB y una serie líquida válida"
expected_result:
  - "\"R5\" termina fallida con el motivo de salida inválida"
created: 2026-12-02
updated: 2026-12-02
---

# TC-FORECAST-SERVICE-043 — Con series principales enviadas y ninguna válida la corrida sigue fallando por salida inválida

## Intención

Verifica el scenario "Series principales enviadas y ninguna válida" del requirement "Resultado de la corrida decidido por las series principales" de `forecast/expense-forecasting` (FR-FORECAST-002, FR-FORECAST-005).

## Escenario

```gherkin
Dado Workspace "W1 Personal Demo" con moneda de reporte BOB y TZ America/La_Paz
Cuando la corrida "R5" envía el gasto total con 8 periodos y la serie líquida en BOB, y el servicio devuelve para el gasto total de 2026-11 un valor esperado de 900.00 BOB con intervalo del 80 % de 950.00 BOB a 1100.00 BOB y una serie líquida válida
Entonces "R5" termina fallida con el motivo de salida inválida
```

## Notas

- Change `fix-forecast-run-insufficient-data` (Phase 8, decisión D534 de docs/88). Datos ficticios; fechas fijas con `FixedClock` en America/La_Paz; montos como strings decimales; ningún dato real del owner.
