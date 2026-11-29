---
id: TC-AUDIT-LIFECYCLE-030
title: "Los recorridos de Super y Supermercado muestran el nombre de la otra parte de la fusión"
spec: audit/lifecycle-timeline
related_specs: ["classification/categories"]
requirement: "Nombre de la otra parte en el recorrido de una fusión"
scenario: "Nombres en los dos recorridos"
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
  - packages/contexts/audit/src/domain/lifecycle-entry.test.ts
  - apps/web/src/ui/lifecycle/lifecycle.test.tsx
  - tests/e2e/specs/category-merge.spec.ts
status: automated
regression_suite: false
phase: 9
tags: ["lifecycle", "merge", "categories"]
error_code: null
preconditions:
  - "Workspace \"W1\" en BOB; usuario EDITOR; categorías de gasto \"Super\" y \"Supermercado\""
input: {}
steps:
  - "se registran 3 gastos en \"Super\" y se fusiona \"Super\" en \"Supermercado\""
  - "se consultan los recorridos de \"Super\" y de \"Supermercado\""
expected_result:
  - "la transición MERGE de \"Super\" tiene detailRefs.label = \"Supermercado\" y la UI muestra la destino \"Supermercado\""
  - "la anotación MERGED_FROM de \"Supermercado\" tiene detailRefs.label = \"Super\" y reassigned = 3, y la UI muestra la origen \"Super\""
  - "detailRefs con texto en cualquier otra clave, o un label vacío o de más de 120 caracteres, se rechaza con AUDIT_INVALID_RECORD (parte de dominio)"
created: 2026-11-29
updated: 2026-11-29
---

# TC-AUDIT-LIFECYCLE-030 — Los recorridos de Super y Supermercado muestran el nombre de la otra parte de la fusión

## Intención

Verifica el requirement «Nombre de la otra parte en el recorrido de una fusión» del change `fix-ui-followups-merge-label-escape`.

## Escenario

```gherkin
Dado Workspace "W1" en BOB; usuario EDITOR; categorías de gasto "Super" y "Supermercado"
Cuando se registran 3 gastos en "Super" y se fusiona "Super" en "Supermercado"
  Y se consultan los recorridos de "Super" y de "Supermercado"
Entonces la transición MERGE de "Super" tiene detailRefs.label = "Supermercado" y la UI muestra la destino "Supermercado"
  Y la anotación MERGED_FROM de "Supermercado" tiene detailRefs.label = "Super" y reassigned = 3, y la UI muestra la origen "Super"
  Y detailRefs con texto en cualquier otra clave, o un label vacío o de más de 120 caracteres, se rechaza con AUDIT_INVALID_RECORD (parte de dominio)
```

## Notas

- Change `fix-ui-followups-merge-label-escape` (D530, docs/86; seguimiento del change 76). Datos ficticios; ningún dato real del owner.
