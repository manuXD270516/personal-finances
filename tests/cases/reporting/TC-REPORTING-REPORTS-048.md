---
id: TC-REPORTING-REPORTS-048
title: "Con el pronóstico vs real el catálogo informa los 16 reportes disponibles"
spec: reporting/financial-reports
related_specs: []
requirement: "Reportes ampliados en el catálogo"
scenario: "Catálogo completo de Phase 7"
requirement_status: confirmed
fr: ["FR-REPORTING-008", "FR-REPORTING-001"]
nfr: []
invariants: []
priority: medium
type: api
level: api
automation_status: automated
automated_tests:
  - packages/contexts/reporting/src/domain/reports.domain.test.ts
  - apps/api/test/api/financial-reports-extended.api.test.ts
status: automated
regression_suite: true
phase: 7
tags: ["catalog"]
error_code: null
preconditions:
  - "Workspace W1 con moneda de reporte BOB y zona America/La_Paz"
input: {}
steps:
  - "GET W/reports/catalog"
expected_result:
  - "16 reportes AVAILABLE"
  - "\"Pronóstico vs real\" AVAILABLE con endpoint y viewPath, plannedIn null; ninguno queda planificado"
created: 2026-11-04
updated: 2026-11-05
---

# TC-REPORTING-REPORTS-048 — Con el pronóstico vs real el catálogo informa los 16 reportes disponibles

## Intención

Catálogo completo de Phase 7 (docs/24 §5.7).

## Escenario

```gherkin
Dado los reportes ampliados desplegados
Cuando se consulta el catálogo
Entonces los 16 reportes están disponibles y ninguno queda planificado
```

## Notas

- Datos ficticios; fechas fijas con `FixedClock` (TZ America/La_Paz); montos como strings decimales.
- Change `add-financial-reports-extended` (Phase 7); depende de `add-financial-reports`.
