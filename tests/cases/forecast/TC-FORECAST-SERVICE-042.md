---
id: TC-FORECAST-SERVICE-042
title: "Solo el gasto variable líquido con datos no basta para llamar al servicio"
spec: forecast/expense-forecasting
related_specs: []
requirement: "Resultado de la corrida decidido por las series principales"
scenario: "Solo el gasto variable líquido con datos"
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
  - packages/contexts/forecasting/src/domain/readiness-gate.test.ts
status: automated
regression_suite: false
phase: 8
tags: ["run","liquid"]
error_code: null
preconditions:
  - "Workspace \"W1 Personal Demo\" con moneda de reporte BOB, TZ America/La_Paz y día de inicio del mes financiero 1 salvo que el escenario diga otro"
  - "FixedClock en la fecha del escenario (TZ America/La_Paz); servicio de pronósticos simulado; datos ficticios"
input: {}
steps:
  - "en la corrida \"R4\" ninguna serie principal tiene datos suficientes y la serie del gasto variable líquido en BOB tiene 4 periodos con 1152.00 BOB en 2026-10"
expected_result:
  - "\"R4\" termina sin datos suficientes, sin motivo de falla y sin enviar ninguna serie al servicio"
  - "la serie líquida en BOB no se cuenta entre las series de la corrida"
created: 2026-12-02
updated: 2026-12-02
---

# TC-FORECAST-SERVICE-042 — Solo el gasto variable líquido con datos no basta para llamar al servicio

## Intención

Verifica el scenario "Solo el gasto variable líquido con datos" del requirement "Resultado de la corrida decidido por las series principales" de `forecast/expense-forecasting` (FR-FORECAST-002, FR-FORECAST-005).

## Escenario

```gherkin
Dado Workspace "W1 Personal Demo" con moneda de reporte BOB y TZ America/La_Paz
Cuando en la corrida "R4" ninguna serie principal tiene datos suficientes y la serie del gasto variable líquido en BOB tiene 4 periodos con 1152.00 BOB en 2026-10
Entonces "R4" termina sin datos suficientes, sin motivo de falla y sin enviar ninguna serie al servicio
Y la serie líquida en BOB no se cuenta entre las series de la corrida
```

## Notas

- Change `fix-forecast-run-insufficient-data` (Phase 8, decisión D534 de docs/88). Datos ficticios; fechas fijas con `FixedClock` en America/La_Paz; montos como strings decimales; ningún dato real del owner.
