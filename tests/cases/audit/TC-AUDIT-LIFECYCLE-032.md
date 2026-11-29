---
id: TC-AUDIT-LIFECYCLE-032
title: "Una fusión registrada sin nombre se sigue mostrando como antes"
spec: audit/lifecycle-timeline
related_specs: ["classification/counterparties"]
requirement: "Nombre de la otra parte en el recorrido de una fusión"
scenario: "Fusión registrada sin nombre"
requirement_status: confirmed
fr: ["FR-AUDIT-009", "FR-AUDIT-010", "FR-CLASSIFICATION-013"]
nfr: []
invariants: []
priority: medium
type: unit
level: unit
automation_status: automated
automated_tests:
  - packages/contexts/audit/src/domain/lifecycle-entry.test.ts
  - apps/web/src/ui/lifecycle/lifecycle.test.tsx
status: automated
regression_suite: false
phase: 9
tags: ["lifecycle", "merge", "counterparties", "compatibility"]
error_code: null
preconditions:
  - "un recorrido de contraparte con una transición MERGE cuyo detailRefs solo tiene mergedInto y operationId"
input: {}
steps:
  - "se lee el recorrido y se dibuja en la UI"
expected_result:
  - "la lectura no falla"
  - "la transición de fusión se muestra con el texto anterior a este cambio, sin nombre"
created: 2026-11-29
updated: 2026-11-29
---

# TC-AUDIT-LIFECYCLE-032 — Una fusión registrada sin nombre se sigue mostrando como antes

## Intención

Verifica el requirement «Nombre de la otra parte en el recorrido de una fusión» del change `fix-ui-followups-merge-label-escape`.

## Escenario

```gherkin
Dado un recorrido de contraparte con una transición MERGE cuyo detailRefs solo tiene mergedInto y operationId
Cuando se lee el recorrido y se dibuja en la UI
Entonces la lectura no falla
  Y la transición de fusión se muestra con el texto anterior a este cambio, sin nombre
```

## Notas

- Change `fix-ui-followups-merge-label-escape` (D530, docs/86; seguimiento del change 76). Datos ficticios; ningún dato real del owner.
