---
id: TC-PLATFORM-CLIENTNAV-009
title: "Volver atrás"
spec: platform/web-interface
related_specs: []
requirement: "Historial y posición de desplazamiento"
scenario: "Volver atrás"
requirement_status: confirmed
fr: []
nfr: ["NFR-USAB-102", "NFR-USAB-006"]
invariants: []
priority: low
type: e2e
level: e2e
automation_status: not_automated
automated_tests: []
status: deprecated
deprecated_by_change: adopt-client-navigation
deprecation_reason: "La medición de la etapa 1 no supera 2.5 s en el teléfono modesto (medianas de 1 386 a 1 718 ms de contenido y de 1 397 a 1 745 ms de LCP): no se migra a la navegación del cliente y el requirement se retira (D521, docs/86)."
regression_suite: false
phase: 9
tags: ["navigation", "history", "conditional"]
error_code: null
preconditions:
  - "OWNER con sesión y suficientes transacciones para desplazar la lista"
input: {}
steps:
  - "el OWNER desplaza Transacciones hasta la mitad, pasa a Presupuestos y usa Atrás"
expected_result:
  - "vuelve a Transacciones en la misma posición de desplazamiento"
created: 2026-11-27
updated: 2026-11-29
---

# TC-PLATFORM-CLIENTNAV-009 — Volver atrás

## Intención

Verifica el requirement «Historial y posición de desplazamiento» del change `adopt-client-navigation` (P12 de docs/78).

## Escenario

```gherkin
Dado OWNER con sesión y suficientes transacciones para desplazar la lista
Cuando el OWNER desplaza Transacciones hasta la mitad, pasa a Presupuestos y usa Atrás
Entonces vuelve a Transacciones en la misma posición de desplazamiento
```

## Notas

- Change `adopt-client-navigation` (P12 de docs/78; decisiones en docs/79, preguntas en docs/85). Lo implementa el agente `frontend` (D512). Datos ficticios; ningún dato real del owner.
- Etapa 2: condicionado a la pregunta 5 de docs/85; pasa a `deprecated` si no se migra.
- Deprecado el 2026-11-29 (D521, docs/86): la etapa 2 del change se retiró porque la navegación por documento cumple NFR-PERF-004 en el teléfono modesto.
