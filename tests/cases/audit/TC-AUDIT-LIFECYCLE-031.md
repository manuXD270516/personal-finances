---
id: TC-AUDIT-LIFECYCLE-031
title: "Renombrar la destino no cambia el nombre registrado en la fusión"
spec: audit/lifecycle-timeline
related_specs: ["classification/categories"]
requirement: "Nombre de la otra parte en el recorrido de una fusión"
scenario: "Renombrar la destino después de la fusión"
requirement_status: confirmed
fr: ["FR-AUDIT-009", "FR-AUDIT-010", "FR-CLASSIFICATION-007"]
nfr: []
invariants: []
priority: medium
type: api
level: api
automation_status: automated
automated_tests:
  - apps/api/test/api/category-merge.api.test.ts
  - packages/contexts/classification/src/application/merge.service.test.ts
status: automated
regression_suite: false
phase: 9
tags: ["lifecycle", "merge", "categories"]
error_code: null
preconditions:
  - "Workspace \"W1\" en BOB; usuario EDITOR; \"Super\" ya fusionada en \"Supermercado\""
input: {}
steps:
  - "el EDITOR renombra \"Supermercado\" a \"Super y almacén\""
  - "se consulta el recorrido de \"Super\""
expected_result:
  - "la transición MERGE sigue con detailRefs.label = \"Supermercado\""
created: 2026-11-29
updated: 2026-11-29
---

# TC-AUDIT-LIFECYCLE-031 — Renombrar la destino no cambia el nombre registrado en la fusión

## Intención

Verifica el requirement «Nombre de la otra parte en el recorrido de una fusión» del change `fix-ui-followups-merge-label-escape`.

## Escenario

```gherkin
Dado Workspace "W1" en BOB; usuario EDITOR; "Super" ya fusionada en "Supermercado"
Cuando el EDITOR renombra "Supermercado" a "Super y almacén"
  Y se consulta el recorrido de "Super"
Entonces la transición MERGE sigue con detailRefs.label = "Supermercado"
```

## Notas

- Change `fix-ui-followups-merge-label-escape` (D530, docs/86; seguimiento del change 76). Datos ficticios; ningún dato real del owner.
