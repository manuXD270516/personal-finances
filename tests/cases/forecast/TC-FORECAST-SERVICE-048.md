---
id: TC-FORECAST-SERVICE-048
title: "La vista con pronóstico vigente no lo marca desactualizado por una corrida sin datos"
spec: forecast/expense-forecasting
related_specs: []
requirement: "Corrida sin datos suficientes informada sin error"
scenario: "Vista con el pronóstico vigente"
requirement_status: confirmed
fr: ["FR-FORECAST-005","FR-FORECAST-006"]
nfr: []
invariants: []
priority: medium
type: unit
level: unit
automation_status: automated
automated_tests:
  - packages/contexts/forecasting/src/application/insufficient-data.test.ts
  - apps/web/src/ui/forecasts/forecasts.test.tsx
  - apps/api/test/api/forecasting.api.test.ts
status: automated
regression_suite: false
phase: 8
tags: ["ui","stale"]
error_code: null
preconditions:
  - "Workspace \"W1 Personal Demo\" con moneda de reporte BOB, TZ America/La_Paz y día de inicio del mes financiero 1 salvo que el escenario diga otro"
  - "FixedClock en la fecha del escenario (TZ America/La_Paz); servicio de pronósticos simulado; datos ficticios"
input: {}
steps:
  - "\"R2\", completada el 2026-10-20, es el pronóstico vigente y la corrida posterior \"R3\" terminó sin datos suficientes"
expected_result:
  - "la vista muestra el pronóstico de \"R2\" sin la marca de que no pudo actualizarse"
  - "informa que la última corrida terminó sin datos suficientes, sin motivo de falla"
created: 2026-12-02
updated: 2026-12-02
---

# TC-FORECAST-SERVICE-048 — La vista con pronóstico vigente no lo marca desactualizado por una corrida sin datos

## Intención

Verifica el scenario "Vista con el pronóstico vigente" del requirement "Corrida sin datos suficientes informada sin error" de `forecast/expense-forecasting` (FR-FORECAST-005, FR-FORECAST-006).

## Escenario

```gherkin
Dado Workspace "W1 Personal Demo" con moneda de reporte BOB y TZ America/La_Paz
Cuando "R2", completada el 2026-10-20, es el pronóstico vigente y la corrida posterior "R3" terminó sin datos suficientes
Entonces la vista muestra el pronóstico de "R2" sin la marca de que no pudo actualizarse
Y informa que la última corrida terminó sin datos suficientes, sin motivo de falla
```

## Notas

- Change `fix-forecast-run-insufficient-data` (Phase 8, decisión D534 de docs/88). Datos ficticios; fechas fijas con `FixedClock` en America/La_Paz; montos como strings decimales; ningún dato real del owner.
