---
id: TC-PLATFORM-TABLES-008
title: "A 360 px el cronograma de un préstamo conserva la semántica de tabla y solo desplaza su región"
spec: platform/web-interface
related_specs: []
requirement: "Semántica de tabla en pantallas angostas"
scenario: "Cronograma de un préstamo a 360 px"
requirement_status: confirmed
fr: []
nfr: ["NFR-USAB-006", "NFR-USAB-107"]
invariants: []
priority: medium
type: e2e
level: e2e
automation_status: automated
automated_tests:
  - tests/e2e/specs/data-tables.spec.ts
status: automated
regression_suite: false
phase: 9
tags: ["tables", "mobile", "a11y"]
error_code: null
preconditions:
  - "Minimal Seed con un préstamo de 12000.00 BOB a 36 cuotas"
input: {}
steps:
  - "el OWNER abre a 360 × 800 el cronograma del préstamo"
expected_result:
  - "el árbol de accesibilidad tiene table con columnheader y row"
  - "document.documentElement.scrollWidth ≤ 360"
  - "la región de la tabla tiene scrollWidth mayor que clientWidth"
created: 2026-11-25
updated: 2026-11-29
---

# TC-PLATFORM-TABLES-008 — A 360 px el cronograma de un préstamo conserva la semántica de tabla y solo desplaza su región

## Intención

Verifica el requirement «Semántica de tabla en pantallas angostas» del change `refine-data-tables` (lote L5 de docs/78).

## Escenario

```gherkin
Dado Minimal Seed con un préstamo de 12000.00 BOB a 36 cuotas
Cuando el OWNER abre a 360 × 800 el cronograma del préstamo
Entonces el árbol de accesibilidad tiene table con columnheader y row
  Y document.documentElement.scrollWidth ≤ 360
  Y la región de la tabla tiene scrollWidth mayor que clientWidth
```

## Notas

- Change `refine-data-tables` (lote L5, docs/78; decisiones en docs/79). Lo implementa el agente `frontend` (D512). Datos ficticios; ningún dato real del owner.
- Escenario ajustado el 2026-11-29 (D532, docs/86): Transacciones es una lista (`ul`), no una tabla, y no se convierte. El escenario verifica el cronograma de un préstamo, que es lo que ya probaba `data-tables.spec.ts`.
