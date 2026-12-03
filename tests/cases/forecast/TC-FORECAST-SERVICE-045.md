---
id: TC-FORECAST-SERVICE-045
title: "Dos periodos vacíos al final dejan sin historia al gasto variable líquido"
spec: forecast/expense-forecasting
related_specs: []
requirement: "Huecos en el gasto variable líquido"
scenario: "Dos periodos sin registros al final"
requirement_status: confirmed
fr: ["FR-FORECAST-005","FR-FORECAST-008"]
nfr: []
invariants: []
priority: high
type: domain
level: domain
automation_status: automated
automated_tests:
  - packages/contexts/forecasting/src/application/insufficient-data.test.ts
  - packages/contexts/forecasting/src/domain/readiness-gate.test.ts
status: automated
regression_suite: false
phase: 8
tags: ["readiness","liquid"]
error_code: null
preconditions:
  - "Workspace \"W1 Personal Demo\" con moneda de reporte BOB, TZ America/La_Paz y día de inicio del mes financiero 1 salvo que el escenario diga otro"
  - "FixedClock en la fecha del escenario (TZ America/La_Paz); servicio de pronósticos simulado; datos ficticios"
input: {}
steps:
  - "el workspace tiene transacciones de 2026-03 a 2026-08 pagadas desde cuentas líquidas en BOB y ninguna en 2026-09 ni en 2026-10"
expected_result:
  - "la serie del gasto variable líquido en BOB no tiene historia y queda con datos insuficientes, con el motivo de historia recortada por huecos"
created: 2026-12-02
updated: 2026-12-02
---

# TC-FORECAST-SERVICE-045 — Dos periodos vacíos al final dejan sin historia al gasto variable líquido

## Intención

Verifica el scenario "Dos periodos sin registros al final" del requirement "Huecos en el gasto variable líquido" de `forecast/expense-forecasting` (FR-FORECAST-005, FR-FORECAST-008).

## Escenario

```gherkin
Dado Workspace "W1 Personal Demo" con moneda de reporte BOB y TZ America/La_Paz
Cuando el workspace tiene transacciones de 2026-03 a 2026-08 pagadas desde cuentas líquidas en BOB y ninguna en 2026-09 ni en 2026-10
Entonces la serie del gasto variable líquido en BOB no tiene historia y queda con datos insuficientes, con el motivo de historia recortada por huecos
```

## Notas

- Change `fix-forecast-run-insufficient-data` (Phase 8, decisión D534 de docs/88). Datos ficticios; fechas fijas con `FixedClock` en America/La_Paz; montos como strings decimales; ningún dato real del owner.
