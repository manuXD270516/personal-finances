# 23 — CI/CD y estrategia de release

> **Estado:** Aceptado — PR gate y build once implementados en Phase 0 (`bootstrap-platform-foundation`); secciones marcadas **as-built (2026-10-02)** · **Fecha:** 2026-10-01 (diseño) / 2026-10-02 (as-built) · **Relacionado:** [ARCHITECTURE.md](ARCHITECTURE.md) §5 (ADR-0015), §9, §11, §12, §15 · [03-openspec-strategy.md](03-openspec-strategy.md) · [16-testing-strategy.md](16-testing-strategy.md) §10 · [17-test-traceability.md](17-test-traceability.md) · [19-local-development.md](19-local-development.md) · [20-container-strategy.md](20-container-strategy.md) · [21-cloud-deployment-options.md](21-cloud-deployment-options.md) · [22-infrastructure.md](22-infrastructure.md) · [30-backup-and-disaster-recovery.md](30-backup-and-disaster-recovery.md) · ADR-0015, ADR-0016, ADR-0024 · Spec: `openspec/changes/bootstrap-platform-foundation/specs/platform/delivery-pipeline/spec.md` · SPIKE-01

> **As-built (2026-10-02).** Existen y son la fuente de verdad [`.github/workflows/pr.yml`](../.github/workflows/pr.yml), [`.github/workflows/main.yml`](../.github/workflows/main.yml) y la acción compuesta [`.github/actions/setup-workspace`](../.github/actions/setup-workspace/action.yml); la política de excepciones de vulnerabilidades está en [`.trivyignore.yaml`](../.trivyignore.yaml) y las reglas de arquitectura en [`.dependency-cruiser.cjs`](../.dependency-cruiser.cjs). §5.1 y §5.2 se reemplazaron por un resumen de esos ficheros; el estado real del gate está en §16. `release.yml`, `deploy.yml` e `infra.yml` (§5.3, §5.4, §5.6) siguen siendo **ilustrativos** (no hay despliegue en cloud todavía); [`.github/workflows/nightly.yml`](../.github/workflows/nightly.yml) existe desde 2026-10-04 (§5.5, as-built). Todas las actions de terceros se fijan por **commit SHA** completo (en los ejemplos ilustrativos, abreviado como `@<sha>`).

---

## 1. Visión general

```mermaid
flowchart LR
  subgraph PR[pull_request → pr.yml]
    a[format] --> b[lint] --> c[typecheck] --> d[OpenSpec validate] --> e[architecture] --> f[unit/domain/PBT] --> g[integration<br/>Testcontainers] --> h[contract] --> i[traceability] --> j[build images] --> k[Trivy + deps + secrets] -.later.-> l[E2E smoke compose]
  end
  subgraph MAIN[push main → main.yml]
    m[re-run gates rápidos] --> n[build multi-arch + push ECR<br/>tag sha-SHA + SBOM/provenance] --> o[deploy staging<br/>migrate expand → services] --> p[smoke staging]
  end
  subgraph REL[release-please → release.yml]
    q[release PR merge → tag vX.Y.Z] --> r[re-tag digest vX.Y.Z<br/>sin rebuild] --> s[deploy prod<br/>aprobación manual]
  end
  PR --> MAIN --> REL
```

> **As-built (2026-10-02):** hoy existen solo el subgrafo `PR` (sin E2E ni contract) y, de `MAIN`, el build único con push a **GHCR** (`sha-<commit>`) + verificación por digest; no hay ECR, deploy ni `release.yml`. Detalle en §5.1, §5.2 y §16.

Orden de gates alineado con ARCHITECTURE §11 y la progresión de [16-testing-strategy.md](16-testing-strategy.md) §10 (que define **qué bloquea y desde cuándo**; este documento define **cómo se ejecuta**).

## 2. Estrategia de ramas y repositorio

- **Trunk-based**: `main` siempre desplegable; ramas cortas (`feat/…`, `fix/…`, `chore/…`, ≤ 2–3 días), PR obligatorio; **squash merge** con título Conventional Commit.
- **Ruleset/branch protection en `main`**: PR requerido (1 aprobación — para un owner único, ver nota), checks requeridos (`pr / gate`), historial lineal, sin force-push, sin borrado, conversaciones resueltas, *require branches up to date* (o **merge queue** cuando haya colaboradores). **As-built (2026-10-02):** se aplicó con 0 aprobaciones y los **14 jobs de `pr.yml` como checks requeridos** (no hay job `gate`); ver §16.1. Desde el 2026-10-05 son **17** (§16, docs/31 D57) y desde Phase 8 **18** (se sumó `ml`).
  - Nota equipo de 1: GitHub no permite aprobar el propio PR. Opciones: (a) 0 aprobaciones requeridas pero checks obligatorios + autorevisión con plantilla; (b) revisión asistida por bot. Se propone (a) mientras el equipo sea 1 (Preguntas abiertas).
- **CODEOWNERS** (ilustrativo):

```text
# .github/CODEOWNERS
*                                   @<owner>
/packages/contexts/ledger/          @<owner>
/db/migrations/                     @<owner>
/infra/                             @<owner>
/.github/                           @<owner>
/contracts/                         @<owner>
/openspec/                          @<owner>
```

- **Conventional Commits** validados en el título del PR (`amannn/action-semantic-pull-request` o `commitlint`); scopes = códigos de contexto en minúscula (`ledger`, `transactions`, `platform`, `infra`, `deps`…). `feat!:`/`BREAKING CHANGE:` ⇒ major.
- Etiquetas con semántica de pipeline: `migration:destructive`, `skip-e2e` (solo docs), `deploy:hold`.

## 3. Versionado y release

- **SemVer de producto único** (web + api comparten versión `vX.Y.Z`) gestionado por **release-please** (GitHub Action de googleapis, manifest mode, `release-type: node` en la raíz). Mantiene `CHANGELOG.md` y abre un *release PR* acumulativo.
- Pre-1.0: `0.x` hasta que el producto esté en uso real (Phase 1 completa); `bump-minor-pre-major: true`.
- Tags de imagen ([20](20-container-strategy.md) §9): `sha-<git-sha>` en cada build de `main`; `vX.Y.Z` = re-tag del **mismo digest** al publicar la release.
- `finance-ml` (Phase 8) podrá versionarse aparte (componente propio en el manifest de release-please).

## 4. Entornos de GitHub

| Environment | Uso | Protección | Secrets/vars |
|---|---|---|---|
| `ci` | PR/main (sin acceso cloud salvo build) | — | ninguno (OIDC al rol `pfos-ci-build` solo en `main`) |
| `staging` | deploy de app a staging | Solo rama `main`; sin reviewers | `AWS_ROLE_ARN`, `AWS_REGION`, `ECS_CLUSTER`, URLs smoke (vars) |
| `production` | deploy de app a prod | **Required reviewer: owner**, wait timer opcional (5 min), solo tags `v*` | idem prod |
| `staging-infra` / `production-infra` | `terraform apply` | Reviewer obligatorio (ambos) | `TF_APPLY_ROLE_ARN` |

**Sin credenciales AWS de larga vida**: todo vía OIDC ([22](22-infrastructure.md) §7). Los únicos secrets en GitHub son tokens no-AWS (p. ej. `RELEASE_PLEASE_TOKEN` si se usa una GitHub App para que el release PR dispare workflows; infracost API key opcional).

## 5. Workflows

### 5.1 `pr.yml` — as-built (2026-10-02)

Fichero real: [`.github/workflows/pr.yml`](../.github/workflows/pr.yml). Resumen:

- **Disparo:** `pull_request` hacia `main`; `permissions: contents: read`; `concurrency` por número de PR con `cancel-in-progress: true`; telemetría desactivada (`TURBO_TELEMETRY_DISABLED`, `DO_NOT_TRACK`, `OPENSPEC_TELEMETRY=0`, `OPENSPEC_NO_UPDATE_CHECK=1`).
- **Setup común:** `.github/actions/setup-workspace` = `pnpm/action-setup` (versión de `packageManager`) + `actions/setup-node` (`node-version-file: .nvmrc`, `cache: pnpm`) + `pnpm install --frozen-lockfile`.
- **14 jobs, todos en paralelo salvo `stack-smoke`** (que depende de `image`), sin path filters ni `--affected` y sin job `gate` agregador: `format`, `lint`, `typecheck`, `openspec`, `config-docs`, `architecture`, `traceability` (con `fetch-depth: 0`, `--base origin/main` y la matriz como artefacto), `unit` (con `pnpm test` y la cobertura del shared-kernel, D283), `integration`, `image (finance-api)`, `image (finance-web)`, `stack-smoke`, `dependency-scan`, `secrets`. Qué ejecuta cada uno: tabla de §16.
- **Build once en el PR:** `image` construye con buildx (`load: true`, sin push, caché `type=gha` por imagen y plataforma), verifica non-root, escanea con Trivy y, en la fila amd64, exporta la imagen como artefacto. Desde C12a (D454) cada imagen tiene además una fila **`image (<imagen>, arm64)`** en runner nativo `ubuntu-24.04-arm` (build + no-root + Trivy con el binario `Linux-ARM64` fijado por SHA-256, sin exportar artefacto): son contextos de check **nuevos y no obligatorios** en la protección de `main` (pendiente de confirmación del owner), aunque `stack-smoke` y `e2e` dependen de `image` (`needs`) y por eso esperan también a esas filas; `stack-smoke` la carga con `docker load` y corre `pnpm test:stack` con `PF_STACK_PREBUILT_IMAGES=1` (sin reconstruir).
- **Binarios verificados:** Trivy 0.74.0 y gitleaks 8.30.1 se descargan por versión y se comprueban con SHA-256 (`sha256sum --check --strict`).
- **OpenTofu (2026-11-25):** el job `config-docs` (sin job ni check nuevos) instala OpenTofu con `opentofu/setup-opentofu` (SHA fijado, versión 1.13.10 ≥ `required_version`; se revisa a mano como Trivy y gitleaks) y corre `tofu fmt -check -recursive infra/` y, en cada `infra/environments/*` y `infra/modules/*`, `tofu init -backend=false` + `tofu validate`. No usa credenciales ni backend; `plan` y `apply` siguen siendo solo del owner. Como `pr.yml` no filtra por `paths`, corre en todo PR.

Diferencias con el diseño ilustrativo de Phase 0: sin `changes`/path filters, sin `--affected`, sin job `gate` (cada job es un check requerido), sin `contracts:lint`, sin pre-pull de imágenes de Testcontainers, sin reportes JUnit, sin `dependency-review-action` ni presupuesto de tamaño de imagen, y Trivy bloquea solo **CRITICAL con fix** (no HIGH).

### 5.2 `main.yml` — as-built (2026-10-02)

Fichero real: [`.github/workflows/main.yml`](../.github/workflows/main.yml). En cada `push` a `main` (concurrencia `main`, sin cancelación):

1. `build-push (<imagen>, <arch>)`: **un solo build por imagen y plataforma** (finance-api, finance-web, pfos-postgres, finance-ml, pfos-keycloak × `linux/amd64` en `ubuntu-24.04` y `linux/arm64` en `ubuntu-24.04-arm`, runners nativos sin QEMU; C12a, D454). Cada build sube su resultado **solo por digest** (`push-by-digest=true`, sin tag) con `sbom: true` y `provenance: mode=max`, y deja su digest en un artefacto `part-<imagen>-<arch>` de 1 día. Caché `type=gha` con scope `<imagen>-<arch>`.
1b. `merge (<imagen>)`: une los dos digests con `docker buildx imagetools create -t ghcr.io/manuxd270516/<imagen>:sha-<commit> <digest-amd64> <digest-arm64>`, verifica que el índice trae `linux/amd64`, `linux/arm64` y al menos dos manifiestos de attestation (`vnd.docker.reference.type=attestation-manifest`: `imagetools create` los conserva al unir índices que ya los traen, y el job falla si se perdieran) y registra el **digest del índice** (artefacto `digest-<imagen>` 90 días + resumen del job, con el campo aditivo `platforms`). `deploy.yml` y `pfos-deploy.sh` consumen ese `ref` (`<imagen>@sha256:<índice>`) sin cambios: el motor resuelve la plataforma del host al hacer `pull`.
2. `verify-by-digest` (después de `merge`): sin buildx ni pasos de build; descarga cada imagen **por digest**, verifica digest y label `org.opencontainers.image.revision` = commit, y corre `pnpm test:stack` (perfil `core`) con esas imágenes.

No re-ejecuta los gates del PR, no publica multi-arch y no despliega (no hay cloud). Primera ejecución: run `37046732572` (merge de PR #1, commit `ff6b8e0`), 3/3 jobs en verde.

### 5.3 `release.yml` (ilustrativo — no implementado)

```yaml
name: release
on:
  release:
    types: [published]               # creada por release-please al mergear el release PR
permissions:
  contents: read
  id-token: write
concurrency:
  group: release-${{ github.event.release.tag_name }}
  cancel-in-progress: false

jobs:
  promote-tag:
    runs-on: ubuntu-24.04
    steps:
      - uses: aws-actions/configure-aws-credentials@<sha>
        with: { role-to-assume: "${{ vars.CI_BUILD_ROLE_ARN }}", aws-region: "${{ vars.AWS_REGION }}" }
      - uses: aws-actions/amazon-ecr-login@<sha>
        id: ecr
      - name: Verificar que el digest pasó staging y re-etiquetar (sin rebuild)
        run: |
          SHA=$(git rev-list -n 1 ${{ github.event.release.tag_name }})
          for img in finance-api finance-web; do
            pnpm tsx scripts/ci/assert-staging-passed.ts "$img" "$SHA"   # consulta registro de deploys (artefacto/SSM)
            docker buildx imagetools create \
              --tag ${{ steps.ecr.outputs.registry }}/$img:${{ github.event.release.tag_name }} \
              ${{ steps.ecr.outputs.registry }}/$img:sha-$SHA
          done

  deploy-production:
    needs: [promote-tag]
    uses: ./.github/workflows/deploy.yml
    with:
      environment: production         # environment con required reviewer → pausa para aprobación
      git_sha: ${{ github.sha }}
    secrets: inherit
```

> `release.yml` corre scripts con shell bash **en el runner Linux de CI** (permitido: la regla "nada solo-bash" de ADR-0012 aplica a los comandos de desarrollo local; aun así la lógica no trivial vive en scripts TS).

### 5.4 `deploy.yml` (reutilizable; ilustrativo — no implementado)

```yaml
name: deploy
on:
  workflow_call:
    inputs:
      environment: { type: string, required: true }
      git_sha:     { type: string, required: true }
  workflow_dispatch:                 # redeploy/rollback manual a un SHA/versión concretos
    inputs:
      environment: { type: choice, options: [staging, production], required: true }
      git_sha:     { type: string, required: true }
permissions:
  contents: read
  id-token: write
concurrency:
  group: deploy-${{ inputs.environment }}
  cancel-in-progress: false          # deploys serializados por entorno

jobs:
  deploy:
    runs-on: ubuntu-24.04
    environment:
      name: ${{ inputs.environment }}
      url: ${{ vars.APP_URL }}
    timeout-minutes: 45
    steps:
      - uses: actions/checkout@<sha>
        with: { ref: "${{ inputs.git_sha }}" }
      - uses: pnpm/action-setup@<sha>
      - uses: actions/setup-node@<sha>
        with: { node-version-file: .node-version, cache: pnpm }
      - run: pnpm install --frozen-lockfile --filter @pf/deploy-tools...
      - uses: aws-actions/configure-aws-credentials@<sha>
        with: { role-to-assume: "${{ vars.DEPLOY_ROLE_ARN }}", aws-region: "${{ vars.AWS_REGION }}" }

      - name: Resolver digests de sha-<sha> (inmutables)
        id: digests
        run: pnpm deploy:resolve --sha ${{ inputs.git_sha }} >> "$GITHUB_OUTPUT"

      - name: Clasificar migraciones pendientes
        id: mig
        run: pnpm deploy:migrations-plan --env ${{ inputs.environment }} --sha ${{ inputs.git_sha }} >> "$GITHUB_OUTPUT"
        # outputs: pending=<n>, destructive=true|false (marcador `-- pfos:contract` / squawk)

      - name: Bloquear destructivas sin etiqueta/aprobación
        if: steps.mig.outputs.destructive == 'true'
        run: pnpm deploy:assert-destructive-approved --sha ${{ inputs.git_sha }}
        # exige: PR origen con label migration:destructive + este job en environment con reviewer
        # (staging: usa environment `staging-destructive` con reviewer; prod ya tiene reviewer)

      - name: Snapshot previo (solo producción y si hay migraciones)
        if: inputs.environment == 'production' && steps.mig.outputs.pending != '0'
        run: pnpm deploy:rds-snapshot --id pre-migrate-${{ inputs.git_sha }} --wait

      - name: Migrate (ECS RunTask one-off, comando `migrate`, rol de migración)
        if: steps.mig.outputs.pending != '0'
        run: pnpm deploy:run-task --task migrate --image ${{ steps.digests.outputs.finance_api }} --wait --fail-on-nonzero

      - name: Deploy services (nueva revisión de task def por digest)
        run: |
          pnpm deploy:ecs --service worker --image ${{ steps.digests.outputs.finance_api }}
          pnpm deploy:ecs --service api    --image ${{ steps.digests.outputs.finance_api }}
          pnpm deploy:ecs --service web    --image ${{ steps.digests.outputs.finance_web }}
          pnpm deploy:wait-stable --services worker,api,web --timeout 15m   # circuit breaker con rollback automático

      - name: Smoke tests
        run: pnpm test:smoke -- --base-url ${{ vars.APP_URL }}
        # /health/ready (api, web), versión expuesta == sha, login OIDC con usuario técnico de smoke (staging),
        # GET de lectura autenticado, presigned URL round-trip en bucket smoke (staging)

      - name: Registrar deploy
        if: success()
        run: pnpm deploy:record --env ${{ inputs.environment }} --sha ${{ inputs.git_sha }}   # SSM parameter /pfos/<env>/deployed + summary

      - name: Rollback de app si smoke falla
        if: failure() && steps.digests.outcome == 'success'
        run: pnpm deploy:rollback --env ${{ inputs.environment }}   # redeploy del digest anterior registrado
```

Los comandos `pnpm deploy:*` son scripts TypeScript (`tools/deploy/`) sobre AWS SDK v3 — testeables, cross-platform y reutilizables desde el portátil del owner en break-glass.

### 5.5 `nightly.yml` — as-built (2026-10-04)

Fichero real: [`.github/workflows/nightly.yml`](../.github/workflows/nightly.yml). Disparo `schedule` `0 6 * * *` (06:00 UTC = 02:00 America/La_Paz) + `workflow_dispatch`; `permissions: contents: read` a nivel de workflow (`regression`, `mutation`, `perf` y `fx-smoke-live` agregan `issues: write`, cada uno en su job y con su propio issue; nunca a nivel de workflow ni en otro job, lo verifica `scripts/delivery-policy`); `concurrency: nightly` con `cancel-in-progress: true`; mismas actions fijadas por SHA que `pr.yml`. **No es un check requerido** y no altera los de `pr.yml` (§16). Cuatro jobs independientes:

| Job | Qué ejecuta | Falla si | Artefacto |
|---|---|---|---|
| `regression (Financial Regression Suite)` | `pnpm turbo run build` + `NIGHTLY=1 pnpm traceability:regression --run`: TC con `regression_suite: true` derivados de `tests/cases` (`@pf/traceability`), grupos unit + integración (Testcontainers) con los **archivos completos**, sin filtro por nombre (corrección del 2026-10-20: el filtro `-t` saltaba tests de los que otros dependen y daba un rojo que el gate de PR no ve); `NIGHTLY=1` sube los PBT a 10 000 corridas con semilla aleatoria | algún grupo falla (el reporte lista paquete y archivos de los grupos en rojo) | `regression-suite` (JSON + MD con estado y duración por grupo, 30 días) |
| `mutation (shared-kernel)` | `test:coverage` (Vitest + v8) y `test:mutation` (Stryker 10, command runner) | líneas < 95 % o ramas < 90 % (`vitest.config.ts`); mutation score < 80 % (`stryker.config.json`, `break: 80`) | `shared-kernel-quality` (coverage + reporte Stryker HTML/JSON) |
| `perf (Large Seed + NFR-PERF)` | `pnpm perf:bench` (`apps/api/test/perf/nightly.perf.ts`): PostgreSQL 18 por Testcontainers, Large Seed (docs/29 §2.3) por los casos de uso, API en proceso con JWT locales; mide NFR-PERF-001/002/003/004/005/006 y el overhead de RLS; NFR-PERF-002 (búsqueda de texto `GET W/transactions?q=super&limit=50`, p95 ≤ 400 ms; el Large Seed describe las compras de supermercado como «Súper», no «supermercado») es bloqueante desde la primera corrida (D269) | algún p95 supera su umbral de docs/02 o una brecha de RLS en la consulta real de saldos (`PgBalanceQuery`, sentencias capturadas y medidas con EXPLAIN ANALYZE) o en las consultas de índice (criterio de la corrección del 2026-10-20: 200 pares intercalados con y sin RLS, IC95 por bootstrap de la mediana de las diferencias; brecha solo si el límite inferior alcanza a la vez el 10 % de la mediana sin RLS y 0.5 ms, o si la política cambia el método de acceso o el índice del plan); al fallar, un paso con `if: failure()` abre el issue «nightly perf: umbral superado» con el enlace a la corrida y `perf-summary.md`, o comenta el abierto con ese título (D270; `permissions: { contents: read, issues: write }` solo en este job); el agregado sintético de todo el workspace se reporta como informativo y no falla (docs/31 D43) | `perf-report` (`perf-results.json` + `perf-summary.md`, 90 días) |
| `fx-smoke-live (no bloqueante)` | `pnpm fx:smoke-live`: una solicitud a cada endpoint real de paralelo.bo y bo.dolarapi.com con el cliente/adapters del worker, validación contra el consumer contract del adapter y SHA-256 de `https://paralelo.bo/api/v1/openapi.json` (URL canónica, docs/31 D46) contra la línea base grabada (`<sha256>  <url>` en `packages/contexts/fx/test/fixtures/providers/paralelo-bo/openapi.sha256`). **Único job con red hacia terceros** | nunca rompe el pipeline (`continue-on-error: true`); ante falla abre o comenta el issue «fx:smoke-live: revisar los adapters de providers de tasas» con `GITHUB_TOKEN` (`issues: write`) | `fx-smoke-live` (JSON + MD) |

**Corrección del nightly (change `fix-nightly-pipeline`, 2026-10-20).** Las 12 corridas programadas desde el 2026-10-05 fallaron por tres causas independientes, una por job:

- `regression`: el ejecutor filtraba con `vitest -t` y saltaba los tests sin TC de los que dependían cinco TC de Planning. Ahora corre los archivos completos (lo mismo que el gate de PR). Los cinco tests crean además sus datos (fixture idempotente de periodos; presupuesto y línea propios), de modo que `vitest -t '[TC-…]'` local reproduce el resultado del gate.
- `mutation`: la cobertura del shared-kernel había caído a 89.86 % de líneas y 84.07 % de ramas (umbrales 95/90, sin cambios) porque `canonical-decimal`, `period-calendar`, `exact-rate`, `lifecycle-machine`, `end-of-day` y `flow-valuation` solo se probaban desde otros paquetes. Con tests propios queda en 99.86 % / 94.69 % y el mutation score local en 86.07 % (≥ 80 %). `scripts/delivery-policy` impide rebajar los umbrales (TC-PLATFORM-PIPELINE-014) y verifica que el paso de cobertura sea bloqueante (013).
- `perf`: (a) el criterio de RLS comparaba medianas de 40 muestras de EXPLAIN ANALYZE; a 1 ms el 10 % (0.1 ms) está bajo la resolución del instrumento. Ahora usa 20 pares de calentamiento y 200 medidos, intercalados, y publica `ci95Ms`, `pairs` y `verdict` en `perf-results.json` (campos aditivos) y en `perf-summary.md`. Veredictos: `OK`, `no demostrada sobre el 10 %`, `no demostrada sobre el piso absoluto`, `brecha demostrada`, `plan distinto`. Además, el benchmark escribe `rls-explain.md` (EXPLAIN (ANALYZE, VERBOSE) con y sin RLS de las consultas de índice) junto al reporte, para ver si `platform.current_workspace_id()` se evalúa por fila; su lectura queda pendiente de la primera corrida con Docker. (b) Los 429 de `loan-simulator` y `spendable` venían de las cuotas por defecto: todas las suites `*.perf.ts` configuran la API con `perfApiEnv` / `PERF_RATE_LIMITS` (`apps/api/test/perf/perf-env.ts`, cuotas en 1 000 000) y el test de política rechaza una suite que no lo haga (TC-PLATFORM-PIPELINE-019). (c) `commitments.perf` (TC-COMMITMENTS-MATCH-012: el matcher no drena su ráfaga tras el Large Seed) queda fuera: el job `perf` puede seguir en rojo por esa fila hasta el change `investigate-perf-under-load` (D290, docs/46), que investiga también el p95 de disponible para gastar.

**Avisos por issue de `regression` y `mutation` (D284, 2026-10-21).** Como `perf` (D270), un paso final con `if: failure()` busca por título exacto un issue abierto, lo comenta si existe y lo crea si no: «nightly regression: falló» (cuerpo: enlace a la corrida y `tests/traceability/regression-suite.md`) y «nightly mutation: falló» (cuerpo: enlace, cobertura del shared-kernel y del dominio IDENTITY y mutation score). Un issue por job, de modo que se cierra uno sin tocar los otros; `issues: write` solo en esos jobs (y en `perf` y `fx-smoke-live`). Verificación real pendiente (tarea 8.6 de `fix-nightly-pipeline`).

**Diagnóstico de la fila `saldo por cuenta (índice INCLUDE)` (as-built 2026-10-20, EXPLAIN del issue #147, run 39401809245).** `platform.current_workspace_id()` NO se evalúa por fila: aparece como `One-Time Filter: (platform.current_workspace_id() = '<uuid>')` en un nodo `Result` que el planner coloca sobre el `Index Only Scan`. El `Index Only Scan` cuesta lo mismo con y sin RLS (actual time 0,586 vs 0,589 ms; mismo Index Cond, Heap Fetches 0, 207 buffers). El sobrecosto (1,12 → 1,70 ms, +0,599 ms, IC95 [0,596, 0,603]) es el nodo `Result` adicional por el que pasan las 10 864 filas (≈ 55 ns/fila) antes del Aggregate; escala con las filas agregadas (el agregado sintético de todo el workspace da +4,7 ms sobre ~200 000 filas). Hipótesis, sin implementar: escribir la política con `(SELECT platform.current_workspace_id())` (InitPlan) para evitar el nodo `Result`. El owner eligió optimizarlo en un change aparte (D287, [docs/46](46-nightly-and-perf-owner-decisions.md)): `optimize-rls-policy-overhead`, que mide antes varias formas de la política. Además, la captura del plan usa `EXPLAIN (ANALYZE, VERBOSE, FORMAT JSON)` y el filtro de nodos de la política reconoce la tabla con y sin esquema: sin `VERBOSE` el JSON no trae `Schema` y las sentencias de `PgBalanceQuery` daban un falso «plan distinto» (run 39401809245).

**Resultado del change `optimize-rls-policy-overhead` (2026-10-24, D298, [docs/49](49-rls-no-migration-decision.md)): no se migran las políticas y la fila INCLUDE pasa a informativa.** El experimento `rls-policy-variants.int.test.ts` (job `integration` de #162; PostgreSQL 18.6; 13 000 postings) midió la diferencia de la mediana de la consulta INCLUDE con y sin RLS para cinco formas de la política: V0 actual `workspace_id = platform.current_workspace_id()` +0,268 ms (nodo `Result`); V1 `(SELECT platform.current_workspace_id())` +0,269 ms (no quita el nodo: la comparación entra en la clase de equivalencia con `workspace_id = $1`); V2 `workspace_id = ANY (ARRAY[(SELECT platform.current_workspace_id())])` 0,000 ms (mismos nodos que sin política); V3a función SQL `STABLE` +0,263 ms; V3b `IN (SELECT …)` +0,274 ms y cambia el fail-closed. La fase b migró las 125 políticas a V2 (PR #165) y el nightly manual 39931324467 (Large Seed, PostgreSQL 18) dio: fila INCLUDE sin brecha (≈ 0 ms, antes +0,805 ms, IC95 [0,800, 0,811]), pero `PgBalanceQuery.getAccountBalances` +46,8 % (0,468 > 0,1) y `getBalance` +69 % (0,69 > 0,1), ambas «plan distinto» (`Bitmap Heap/Index Scan` → `Index Scan` sobre `ledger.journal_entry`: con el Large Seed el planner no ve el valor del InitPlan al estimar), cuando antes pasaban. El owner cerró #165 sin fusionar y se queda con V0 (D298): la fila `saldo por cuenta (índice INCLUDE)` se mide y publica con el mismo criterio pero pasa a `gate: false` (informativa, como el agregado sintético; tarea 4.1 del change, TC-SECURITY-RLS-010), y las filas de `PgBalanceQuery` y la página de transacciones siguen bloqueantes (TC-SECURITY-RLS-012). La migración V2 queda en la rama `claude/impl-optimize-rls-policy-overhead-b`. **As-built (2026-10-24):** la fila ya figura con `gate: false` en `nightly.perf.ts` (el id `rls-saldo por cuenta (índice INCLUDE)` no cambia) y `perf-report.test.ts` fija el reparto (TC-SECURITY-RLS-010 y 012): las únicas consultas de RLS informativas son la INCLUDE y el agregado sintético.

**Carga de fondo del benchmark y umbrales fijados (change `investigate-perf-under-load`, parte 1, 2026-10-23).** Los tres rojos de la corrida 39669892721 (TC-COMMITMENTS-MATCH-012 con ~6,2 ev/s, los dos benchmarks de `spendable.perf.ts` con p95 de 352,2 y 341,1 ms y el throughput informativo de NFR-PERF-008) comparten una base con el backlog del Large Seed (~470 165 eventos pendientes) y no se sabe cuánto de cada uno es carga ajena (D290). Esta parte solo agrega instrumentación y un test de política; no cambia umbrales, aserciones ni `nightly.yml`, y el job `perf` sigue bloqueante (D285). (1) `apps/api/test/perf/background-load.ts` toma una foto de la carga de fondo: eventos con `published_at IS NULL` en `platform.outbox`, trabajos de las colas `events.*` por cola y estado (`created`, `retry`, `active`), conexiones de `pg_stat_activity` por rol, aplicación y estado, locks no concedidos, `pg_stat_user_tables` de `pgboss.job`, `platform.outbox`, `platform.inbox` y `ledger.posting`, `os.loadavg()` y la CPU del proceso; las consultas van en serie sobre un mismo cliente y un fallo al observar no hace fallar el benchmark. Cada suite `*.perf.ts` la registra al empezar, antes de cada benchmark y al terminar en `reports/perf/background-load.ndjson`. (2) `perf-results.json` agrega el campo opcional `backgroundLoad` (suites en su orden real de arranque, con las fotos y el veredicto de aislamiento) y cada resultado de `nightly.perf.ts` lleva el resumen de la foto previa; `perf-summary.md` agrega la sección «Carga de fondo por suite» entre marcadores (recortada a 16 000 caracteres), que cada suite posterior a `nightly` reemplaza al terminar, porque el orden de los archivos no está fijado. Es lo que recibe el issue de D270 cada noche. (3) Veredicto `interferencia`: una suite que empieza con eventos pendientes o trabajos `events.*` ajenos; `applyInterference` deja su medición como no válida (no se compara con el umbral y cuenta como brecha). Hasta la precondición de aislamiento con la purga del backlog residual (D291, tarea 5) el veredicto es informativo y no pone en rojo ninguna suite. (4) `commitments.perf.ts` publica los trabajos de la cola del matcher antes de la ráfaga y con ella encolada, y el ev/s del primer al último evento de la ráfaga junto al ev/s desde el arranque (la aserción de D112 no cambia). (5) `scripts/delivery-policy/test/nightly-policy.test.ts` fija `PERF_THRESHOLDS`, `PERF_THROUGHPUT` y las constantes locales de las suites a docs/02 §PERF (NFR-PERF-001..009) y exige que las filas bloqueantes de `nightly.perf.ts` sigan siéndolo (la de throughput por consumidor, informativa por D292); subir 300 → 400 ms o 42 → 5 ev/s falla indicando el benchmark y ambos valores, y cambiar un umbral exige editar la tabla del test citando la decisión del owner. Sin Docker en la sesión la foto real la valida el job `perf` por `workflow_dispatch` (tarea 7.2); el resumen con las causas medidas llegará con el informe del change.

**Aislamiento del benchmark (change `investigate-perf-under-load`, parte 2, 2026-10-25, D291).** Evidencia medida en una corrida manual desde la rama de experimentos (Large Seed, PostgreSQL 18, runner de 4 CPU): tras la medición de throughput de `nightly.perf.ts` quedan ~1,39 M de trabajos en las colas `events.*` (150 560 en la del matcher) y carga del host ~7,5, y TC-COMMITMENTS-MATCH-012 arrancaba detrás de ese backlog (con purga, 161 y 175 ev/s); el p95 de `spendable.perf.ts` correlaciona con la carga del host al arrancar (carga 2,9–3,5 → 46–78 ms; 7,5 con purga → 200–210 ms; 7,96 → 354/359 ms). El harness (no `nightly.yml`, que no cambia ni suma jobs) ahora, antes de la foto de inicio de cada suite `*.perf.ts`: purga el backlog residual (eventos pendientes del outbox marcados como publicados, trabajos pendientes de las colas `events.*` borrados y `VACUUM (ANALYZE)` de las tablas afectadas), espera la quietud del host (carga de 1 min < 3,0 y sin consultas activas ajenas, muestreo cada 10 s, tope de 5 min) y registra la purga y la espera en el reporte; si queda backlog ajeno o el host no se calma, la suite falla con el veredicto `interferencia` y la causa. Orden fijo de los archivos (`PERF_SUITE_ORDER`, sequencer en `vitest.perf.config.ts`): `nightly`, las suites de latencia (`spendable`, `goals`, `loan-simulator`, `upcoming-payments`, `subscriptions`), `commitments` e `imports` (la que deja más carga). Umbrales y aserciones sin cambios. Corrida 40164981926 (2026-10-25): con el orden nuevo `goals.perf.ts` falló con 422 en `GET /reports/summary`; no era el orden sino la preparación de la suite, que sembraba reservas en BOB, USD y USDT sobre una sola cuenta BOB (estado imposible en el producto: una reserva es de la moneda de su cuenta; `getReservedByAccount` toma la moneda de la primera fila del `GROUP BY` y SPENDABLE la compara con el saldo de la cuenta). Ahora siembra una cuenta por moneda (BOB, USD y USDT), con las mismas 20 metas, 2 000 movimientos y umbrales; el `expect` imprime el cuerpo de la respuesta. Pendiente: validar por `workflow_dispatch` de `nightly` (tarea 7.2).

**Causas medidas y cierre (change `investigate-perf-under-load`, informe [docs/50](50-perf-under-load-findings.md), decisiones D299–D303 de [docs/52](52-perf-under-load-owner-decisions.md), 2026-10-27).** Registro por benchmark rojo del alcance (requirement «Causa de los rojos de rendimiento documentada antes de cambiar un umbral», TC-PLATFORM-PIPELINE-027); ningún umbral cambió (test de política, TC-PLATFORM-PIPELINE-028):

| Benchmark | Rojo de referencia | Causa medida | Mediciones sin y con carga de fondo | Camino | Confirmación |
|---|---|---|---|---|---|
| TC-COMMITMENTS-MATCH-012 (matcher, ≥ 42 ev/s, D112) | ~6,2 ev/s (39669892721) | Backlog ajeno en la cola del matcher (H1): tras la fase de throughput de `nightly.perf.ts` quedan ~1,39 M trabajos `events.*`, 150 560 en la cola del matcher | Base limpia: 104,8 ev/s de mediana (E1 ×3); sin purga tras el Large Seed: no drena (E10); con purga: 161,12 ev/s (E11) | Arreglo del benchmark: purga del backlog residual y precondición de aislamiento (D291) | OK en los nightlies programados 40186569273 (2026-10-25) y 40322158874 (2026-10-26) |
| TC-REPORTING-SPENDABLE-014 y TC-PLATFORM-PIPELINE-018 (p95 ≤ 300 ms, NFR-PERF-004) | 352,2 y 341,1 ms (39669892721) | Contención de CPU del host (H2); el código está sano (H7 descartada) y el backlog del outbox no degrada la consulta (E2) | Base limpia: 65,26 y 54,27 ms (E1 ×3); host tranquilo (carga 2,9–3,5): 42–78 ms; host ocupado (carga 7,5–7,96): 200–359 ms | Arreglo del benchmark: espera de quietud del host con tope de 5 min y orden fijo de los archivos | OK en los mismos dos nightlies programados (el 26, `spendable` esperó 40 s con carga 2,97) |
| Throughput por consumidor con handler real (NFR-PERF-008, informativo, D292) | 0,04–9 ev/s (39669892721) | No medida por consumidor (E6–E8 no corrieron) | ~6 ev/s con ~1,4 M trabajos pendientes; el matcher en limpio, 105–175 ev/s | Change de optimización `optimize-consumer-throughput`, diferido a Phase 6 con la escritura masiva del import (D301); la fila sigue informativa y sin umbral (D300) | No aplica (informativa) |
| TC-IMPORTS-CSV-029 (`imports.perf.ts`, change 48b `fix-imports-perf-connection-budget`, D299) | `timeout exceeded when trying to connect` (E10); drenado de 123,5 s frente a 120 s (40322158874) | Conexiones: no reproducida en 23 corridas (servidor 30–40 de 100, worker 27 de 52, API 1, espera máxima 108 ms); el defecto era el presupuesto declarado del benchmark (API 52 + worker 52 + colas 8 + harness 3 = 115 frente a 97 útiles). Drenado: sin causa medida (1,3–35,8 s en 23 corridas) | 23 corridas desde la rama de experimentos, informe en [docs/53](53-imports-perf-findings.md) | Conexiones: A1, pool de la API de la plantilla del host (22), precondición de presupuesto y veredicto `conexiones`. Drenado: reporte por consumidor con reintentos y fallos de entrega del worker; sin cambio de umbral; pregunta al owner en [docs/54](54-imports-perf-questions.md) | Presupuesto y reportes confirmados por `workflow_dispatch`; criterio de salida (dos programados verdes) pendiente |

**Presupuesto de conexiones y drenado por consumidor de `imports.perf.ts` (change 48b `fix-imports-perf-connection-budget`, 2026-10-28, D299).** Antes de subir el archivo, la suite suma los pools máximos que abre (API, worker, una cola pg-boss de 4 por proceso y 3 del harness) y la compara con `max_connections` menos `superuser_reserved_connections` del contenedor (`pg_settings`); si no cabe, falla sin medir con la suma, el límite y el detalle por pool (TC-PLATFORM-PIPELINE-029). La API del benchmark usa el pool de la plantilla del host (22), con lo que la suma declarada baja de 115 a 85 sobre 97; el worker conserva el pool por omisión (52) porque con la concurrencia por omisión (4) sus consumidores suman 43 más 4 reservadas. Durante la medición un muestreador (una conexión propia, consultas en serie) registra por pool el pico de conexiones en uso y de adquisiciones en espera, la espera máxima de adquisición (se envuelve `pool.connect`) y, del servidor, el pico por `application_name`; una adquisición vencida da el veredicto `conexiones` (pool, en uso, máximo y espera), distinto del de drenado (030). El drenado se mide desde el fin de la persistencia por cola `events.*` y por el outbox: pendientes al terminar, pico, tiempo hasta 0 (una cola no cuenta como drenada mientras queden eventos sin publicar en el outbox) y ritmo; si el total supera 120 s el fallo nombra los consumidores que terminaron después con su tiempo (031 y 032). El reporte suma los trabajos reintentados y los fallos de entrega del worker (`job failed`). Salida: `imports-perf.json`, campo aditivo `imports` de `perf-results.json` y una sección de `perf-summary.md`. El umbral de 120 s y el presupuesto de producción no cambian. Informe: [docs/53](53-imports-perf-findings.md); preguntas abiertas: [docs/54](54-imports-perf-questions.md).

El job `perf` sigue en el runner estándar con la espera de quietud (D302; ≈ 60 min por corrida frente a `timeout-minutes: 240`). Con S1 y S2 confirmados en dos nightlies programados seguidos, el change 48 se cierra sin repetir E10 ni E11 ni lanzar E6–E8 (D303).

**Filas `report-*` del nightly (change `add-financial-reports`, NFR-PERF-006).** Sobre el Large Seed ya cargado y el rango fijo de los 12 meses completos que terminan en la ancla (2025-10-01 → 2026-09-30, sin depender del reloj), cada fila con `Math.max(20, ITERATIONS/4)` muestras sin `If-None-Match`: `report-income-expenses-12m`, `report-income-expenses-12m-yoy-rolling12` (lee 36 meses), `report-expenses-by-category-12m`, `report-budget-vs-actual-12m` (12 presupuestos de 30 líneas creados por la prueba), `report-cash-flow-12m`, `report-account-balance-history-12m` (la cuenta con más movimientos, 365 días) y `report-net-worth-12m`, todas bloqueantes con p95 ≤ 800 ms; `report-drill-down-first-page` y `report-drill-down-deep-page` (página 20 por cursor de la celda con más porciones), bloqueantes con p95 ≤ 300 ms (`PERF_THRESHOLDS['NFR-PERF-006'].drillDownLimitMs`); `report-export-csv` y `report-net-worth-daily-366`, informativas. Además la verificación de reconciliación de los 60 meses falla el nightly nombrando reporte, periodo y moneda. No usan el worker ni consumidores.

**Filas ampliadas (change `add-financial-reports-extended`, tarea 4.3).** Sobre el mismo Large Seed y el mismo rango fijo, con 5 metas (24 reservas mensuales cada una) y 2 préstamos (12 pagos cada uno) creados por la prueba antes de medir: `report-expenses-by-tag-12m`, `report-expenses-by-account-12m`, `report-trends-24m` (24 meses calendario), `report-fees-12m`, `report-goals-12m`, `report-debts-12m`, `report-recurring`, `report-subscriptions-12m` y `report-conversions-12m`, todas bloqueantes con p95 ≤ 800 ms (D375: NFR-PERF-006 aplica a todos los reportes agregados); el drill-down reutiliza las filas del núcleo. La reconciliación de 60 meses suma Σ cuentas = gasto, Σ comisiones ≤ gasto y pendiente de cada deuda = saldo contable. Sin consumidores nuevos ni cambios del presupuesto de conexiones.

**Fila `report-trends-24m` (change `fix-trends-report-perf`, D448, 2026-11-23).** Falló con 845 ms en un AMD EPYC 7763 (772 ms en un EPYC 9V74 y 493–514 ms en Xeon 6975P-C): el 80 % de la petición era JavaScript de un solo hilo (matriz de tendencias que filtraba ~20 400 hechos por cada serie y periodo, `RateResolver` que recorría todas las candidatas por solicitud y la construcción de un `Intl.DateTimeFormat` por día en `endOfDayInstant`), por eso la fila dependía de la CPU del runner. El umbral de 800 ms no cambia; el change dejó la matriz en una pasada, el resolvedor indexado y el formateador reutilizado (local a escala 1: p50 526 → 206 ms, p95 644 → 314 ms). Objetivo interno de cierre (no es un umbral del nightly): p95 ≤ 400 ms en AMD EPYC; resultado (2026-12-02): los 8 nightlies programados del 24-11 al 02-12 dieron p95 de 219,8 a 371,9 ms en EPYC 7763, 9V74 y 9V45 y en Xeon 6973P-C (antes 845 ms en el 7763 y 772 ms en el 9V74), todos ≤ 400 ms; el resto de las filas `report-*` no empeoró más de un 10 % (detalle en la tarea 6.3 del change archivado).

**Filas de `budget-risk.perf.ts` (change `fix-budget-risk-perf`, 2026-12-02).** Fallaban desde el 2026-11-26 (`getBudgetRisk` 1,1 a 1,9 s y resumen del Home 3,2 a 5,6 s, p95 ≤ 300 ms) por una sola sentencia: `summarizeNominalFlows` de un workspace que las estadísticas del planificador todavía no conocen (creado por el benchmark después del último ANALYZE, con las tablas ya grandes del Large Seed) recibía un `Nested Loop` con `Join Filter` de 4,5 millones de comparaciones, y el resumen la ejecuta tres veces. El change ejecuta esa sentencia con `SET LOCAL enable_nestloop = off` (unión por hash o mezcla); los umbrales, el benchmark y el comportamiento no cambian. Local (Core Ultra 9 275HX): `getBudgetRisk` p95 690 → 63 ms y resumen 345 → 130 a 153 ms. Resultado de los nightlies posteriores a la fusión en la tarea 4.3 del change.

**Medición de NFR-PERF-002 (change `add-dependency-updates`, tarea 4.2, 2026-10-28).** A escala 1 (Large Seed v2, 463 942 transacciones, 200 iteraciones de `GET W/transactions?q=super&limit=50`), con las corridas programadas de `nightly` en `main` (sin lanzar una nueva): p95 de **31,47 ms** (p50 24,12; p99 35,32) en el run 40498168581 (2026-10-27) y p95 de **43,39 ms** (p50 33,43; p99 45,53) en el run 40186569273 (2026-10-25), ambos con veredicto OK frente al umbral de 400 ms (docs/38 registra 30 ms en el run 39390841971 del change 46). Corrida rápida local (`PF_PERF_SCALE=0.1`, Testcontainers): p95 de 33,21 ms (p50 30,25). Margen de ~9 a 13 veces: no hace falta un change de corrección.

**Fila bloqueante de la ráfaga del import con la escritura masiva (change `add-bulk-imported-transactions`, D152, D311, D359).** La configuración del host de `imports.perf.ts` es la fila bloqueante de la ráfaga del import: con `RecordImportedTransactions` por conjunto la persistencia de 5 000 filas cumple los 20 s de NFR-PERF-007 por omisión (se retiraron `PF_PERF_STRICT_IMPORT` y el techo de regresión de 300 s) y los ~15 000 hechos llegan juntos a los consumidores, que drenan en ≤ 120 s cada uno; `throughput.perf.ts` sigue informativa (D359).

**Ráfaga del import y costo por consumidor (change `optimize-consumer-throughput`, D300, D311, D312).** `imports.perf.ts` mide el import de 5 000 filas dos veces: con la configuración del código (concurrencia 4, pool del worker 52; fila **informativa**) y con la de la plantilla del host (`EVENT_CONSUMER_CONCURRENCY=1`, `DATABASE_POOL_MAX=34` en el worker y 22 en la API, suma de pools 67 de 97 útiles; fila **bloqueante**: cada consumidor debe drenar en ≤ 120 s). `perf-summary.md` muestra ambas filas por separado. La suite `throughput.perf.ts` (informativa) publica por consumidor la duración por evento (p50/p95), el ritmo con el consumidor como único activo y las esperas por bloqueos (`consumerCost` en `perf-results.json`); no decide el veredicto. Los experimentos van por `workflow_dispatch` de `nightly` desde una rama no fusionada (`PF_PERF_SUITES=throughput`).

**Estabilización de la persistencia del import (change `stabilize-import-persist-perf`, D403–D409, 2026-11-09).** La fila del host de `imports.perf.ts` (TC-IMPORTS-CSV-029) volvió a fallar en el nightly sin cambiar el umbral de 20 s (NFR-PERF-007, D152). Instrumentación fusionada, informativa y sin efecto en ningún veredicto: (1) el reporte (`perf-results.json` bajo `imports`, y `perf-summary.md`) publica el **desglose de la persistencia** (espera inicial, inicio, cada lote con sus pasos, entre lotes, cierre y observación; la suma debe quedar a ±5 % de la persistencia medida y los lotes de más de 3 veces la mediana se marcan atípicos con las esperas de la base muestreadas cada 250 ms), las **esperas de la base** por tipo, el **mantenimiento concurrente** (limpieza automática y puntos de control) y los trabajos programados ajenos que empezaron dentro de la ventana; (2) la **huella del runner** (modelo y cantidad de CPU, memoria, calibración de CPU sin base y calibración de confirmaciones) con su factor frente a la referencia: **54 ms** de CPU (mediana de las corridas rápidas del 2026-10-30 a 2026-11-03 y 2026-11-08), provisional hasta confirmarla con los primeros nightlies porque la calibración es una carga sintética propia (no la evaluación con base de `rules.perf.ts`); la referencia de confirmaciones se fija con las tres primeras corridas; es solo informativa (D407); (3) el worker del benchmark del import arranca **sin las pasadas de arranque** de ocurrencias, suscripciones, tarjetas, metas y `reporting.cash-flow-watch` (`commitmentsOnStart: false`), sin el cron horario de la vigilancia (`reporting.scheduleCrons: false`, que `registerCashFlowWatchJob` respeta como los jobs de NOTIFY) y sin el digest; (4) `throughput.perf.ts` publica «sin completar» con el diagnóstico del outbox (pendientes por tipo, intentos, último error, antigüedad, `EXPLAIN` de la consulta del relay y transacción abierta más larga) si su preparación no termina dentro del tope, sin decidir el veredicto del job (D300, D359). Experimentos P1–P8: por `workflow_dispatch` de `nightly` desde la rama `claude/import-persist-perf-experiments` (no se fusiona), con un grupo de concurrencia propio por corrida para no cancelar los programados. El informe de hipótesis H1–H8 está en [docs/67](67-import-persist-perf-findings.md). **Cierre (2026-11-24):** con la validación por sentencia de los invariantes del ledger (ADR-0034, #246) los 5 nightlies programados del 20 al 24 de noviembre dieron la persistencia de la fila del host de TC-IMPORTS-CSV-029 en 15,0; 12,1; 10,0; 18,6 y 16,8 s (≤ 20 s, criterio D403; el objetivo interno de ≤ 12 s solo se cumplió en una corrida), con vista previa ≤ 1,0 s y drenado ≤ 7,2 s. **Resumen del informe:** cada `perf-summary.md` trae, por configuración, el veredicto, los tiempos de vista previa, persistencia y drenado, el desglose de la persistencia (suma a ±5 % de lo medido) y la huella del runner con sus factores; la huella explica el nivel (Xeon 6975P-C 10 a 12 s, EPYC 7763 y 9V74 15 a 19 s) y no decide ningún veredicto.

**Sugerencias de categoría por historial (change `add-category-suggestions`, D476 y D477, 2026-11-25).** `apps/api/test/perf/category-suggestions.perf.ts` (job `perf`, después de `rules.perf.ts`) carga el Large Seed y tiene una fila **bloqueante**: el backtesting temporal de los últimos 3 meses de la ventana del workspace principal (julio a septiembre de 2026, `--as-of 2026-09`) debe tener precisión top-1 ≥ 0.8500 (TC-CLASSIFICATION-AUTO-019); el umbral NO se baja en el workflow: si el seed no lo alcanza por cómo genera las categorías se registra la medición y se le pregunta al owner (D477, tarea 5.3). Además mide la consulta del alta manual (≤ 150 ms p95 con la caché y ≤ 400 ms p95 sin ella, con 5 000 transacciones de historial) y un extracto de 5 000 filas hasta la vista previa con las sugerencias (≤ 30 s, TC-CLASSIFICATION-AUTO-026). Escribe `reports/perf/category-suggestions.json` (solo cifras agregadas; sin descripciones ni montos). El mismo cálculo corre con `pnpm rules:category-suggestions:backtest -- --workspace <id> --months <n ≥ 3> [--as-of YYYY-MM]` sobre un workspace real (el criterio de salida con los datos del owner).

Diferencias con el ejemplo ilustrativo: sin `e2e-full` multi-navegador, `multi-arch-smoke`, `rescan-deployed`, `infra-drift` ni `restore-drill` (no hay cloud ni imágenes multi-arch todavía); performance con un harness Node (no k6) que mide ida y vuelta HTTP en el mismo host (cota superior del server time) y EXPLAIN ANALYZE para RLS; la seed `large` se genera en cada corrida (sin snapshot `pg_dump` restaurable aún, docs/29 §7 pregunta 1). Los mismos comandos corren en local: `pnpm traceability:regression --run`, `pnpm --filter @pf/shared-kernel run test:coverage` / `test:mutation`, `pnpm perf:bench` (variables `PF_PERF_SCALE`, `PF_PERF_MONTHS`, `PF_PERF_SATELLITES`, `PF_PERF_ITERATIONS` para corridas rápidas) y `pnpm fx:smoke-live`.

### 5.6 `infra.yml` (ilustrativo — no implementado; reutilizable; detalle conceptual en [22-infrastructure.md](22-infrastructure.md) §8)

```yaml
name: infra
on:
  workflow_call:
    inputs: { mode: { type: string, required: true } }   # plan | apply
  push:
    branches: [main]
    paths: ['infra/**']
jobs:
  terraform:
    concurrency: { group: 'tf-${{ matrix.env }}', cancel-in-progress: false }   # job-level: admite contexto matrix
    strategy:
      max-parallel: 1
      matrix: { env: [staging, prod] }
    runs-on: ubuntu-24.04
    environment: ${{ inputs.mode == 'plan' && 'ci' || format('{0}-infra', matrix.env == 'prod' && 'production' || 'staging') }}
    steps:
      - uses: actions/checkout@<sha>
      - uses: opentofu/setup-opentofu@<sha>       # o hashicorp/setup-terraform
      - uses: aws-actions/configure-aws-credentials@<sha>
        with: { role-to-assume: "${{ inputs.mode == 'plan' && vars.TF_PLAN_ROLE_ARN || vars.TF_APPLY_ROLE_ARN }}", aws-region: "${{ vars.AWS_REGION }}" }
      - run: tofu -chdir=infra/terraform/environments/${{ matrix.env }} init -input=false
      - run: tofu fmt -check -recursive infra/terraform && tflint --recursive && trivy config infra/terraform
      - run: tofu -chdir=infra/terraform/environments/${{ matrix.env }} plan -input=false -out=plan.tfplan
      - if: inputs.mode == 'apply'
        run: tofu -chdir=infra/terraform/environments/${{ matrix.env }} apply -input=false plan.tfplan
```

## 6. Progresión de quality gates

| Gate | Phase 0 | Phase 1 | Phase 2+ |
|---|---|---|---|
| Format (Prettier, markdownlint) | **Bloquea** | Bloquea | Bloquea |
| `openspec validate --all --strict` | **Bloquea** | Bloquea | Bloquea |
| Traceability check | **Bloquea** (schema) | Bloquea (reglas completas) | Bloquea |
| Secret scan | **Bloquea** | Bloquea | Bloquea |
| OpenAPI lint | **Bloquea** (borrador) | Bloquea + conformance | + breaking diff |
| Lint / typecheck / architecture | n/a | **Bloquea** | Bloquea |
| Unit + domain + PBT | n/a | **Bloquea** | Bloquea |
| Integration (Testcontainers) | n/a | **Bloquea** | Bloquea |
| Build imágenes + size budget | n/a | **Bloquea** | Bloquea |
| Trivy + dependency scan (HIGH/CRITICAL con fix) | n/a | **Bloquea** | Bloquea |
| Migration validation | n/a | Informativo → **bloquea al primer release** | Bloquea |
| E2E smoke (compose) | n/a | Cuando exista UI (`E2E_GATE_ENABLED`) | **Bloquea** |
| Compose smoke (`test:platform`) | n/a | **Bloquea** si cambian `docker/`/`deploy/compose/` | Bloquea |
| Coverage thresholds | n/a | Informativo | Bloquea |
| Mutation / performance / ZAP | n/a | Nightly informativo | Según doc 16 |

Fuente de verdad de la progresión: [16-testing-strategy.md](16-testing-strategy.md) §10.

> **As-built (2026-10-04):** mutation (shared-kernel, `break: 80`), coverage del shared-kernel (95/90) y performance (NFR-PERF-001/003/004/005 + RLS) corren en `nightly.yml` (§5.5) y fallan ese workflow ante una brecha, pero no son checks del PR. La Financial Regression Suite se **lista** en cada PR (job `traceability`, artefacto `regression-suite.{json,md}`; sus tests ya corren completos en `unit` e `integration`) y se **ejecuta agrupada** con `NIGHTLY=1` en el nightly.

> **As-built (2026-10-02):** el bootstrap adelantó a Phase 0 los gates de la columna Phase 1 que ya tienen contenido: format, lint, typecheck, OpenSpec, `config-docs`, architecture, traceability, unit, integration, build de imágenes (sin size budget), Trivy imagen + `trivy fs` (**CRITICAL** con fix), secretos y el compose smoke (`stack-smoke` = `pnpm test:stack`, en todo PR). Aún no existen: markdownlint, OpenAPI lint, migration validation, E2E, coverage ni mutation.

### 6.1 OpenSpec en CI

- CLI `@fission-ai/openspec` fijada como **devDependency** (lockfile) — el lead verificó que la v1.14.0 expone `validate`. Comando **confirmado en SPIKE-01** (2026-10-01): `openspec validate --all --strict --no-interactive [--json]` — exit 0/1; `--json` entrega `summary.totals` y `byType` para anotaciones. Variables de entorno en CI: `OPENSPEC_TELEMETRY=0`, `DO_NOT_TRACK=1`, `OPENSPEC_NO_UPDATE_CHECK=1`. Ver [spikes/SPIKE-01-openspec-ci](../spikes/SPIKE-01-openspec-ci/README.md).
- Corre en todo PR (no tiene path filter): una spec inválida bloquea el merge (scenario *Invalid spec blocks merge*).

### 6.2 Architecture checks

`pnpm arch:check` = dependency-cruiser con las reglas de capas de ARCHITECTURE §6 (domain → solo shared-kernel; contextos solo vía `contracts`) + ESLint custom (`pf/no-float-money`, `pf/no-nondeterminism`). Salida nombra el import ofensor (scenario *Architecture violation blocks merge*).

> **As-built (2026-10-02):** `pnpm arch:check` ejecuta dependency-cruiser con [`.dependency-cruiser.cjs`](../.dependency-cruiser.cjs) sobre `apps`, `packages` y `scripts`; cada regla tiene un fixture que la hace fallar (`scripts/architecture`, TC-PLATFORM-ARCH-001, en el job `unit`). La prohibición de leer `process.env` fuera de `@pf/platform` es la regla ESLint `no-restricted-properties` (job `lint`). Las reglas ESLint propias `pf/no-float-money` y `pf/no-nondeterminism` aún no existen.

### 6.3 Testcontainers en CI

- **As-built (2026-10-02):** runners `ubuntu-latest` hosted (Docker disponible); las imágenes de Testcontainers están en `apps/api/test/support/images.ts` (mismas que Compose) y **no** se pre-descargan. `pnpm test:integration` corre con `--concurrency=1`.
- Diseño: imágenes fijadas por digest en un único módulo y **pre-pulled** en un paso previo para aislar el tiempo de red.
- Reutilización por suite (un contenedor PG por worker de Vitest, schemas/databases aislados por test file) para mantener < 10 min.
- Ryuk activo para limpieza. Logs de contenedores adjuntos como artefacto en fallo.

## 7. Migraciones de base de datos en el pipeline

```mermaid
flowchart TD
  A[deploy N] --> B{¿migraciones pendientes?}
  B -->|no| F[deploy services]
  B -->|sí| C{¿destructiva / contract?}
  C -->|sí| D{label migration:destructive<br/>+ aprobación manual}
  D -->|no| X[deploy bloqueado]
  D -->|sí| E
  C -->|no, expand| E[prod: snapshot RDS pre-migrate-sha]
  E --> M[ECS RunTask migrate<br/>rol pfos_migrator]
  M -->|exit ≠ 0| Y[deploy abortado<br/>servicios siguen en N-1<br/>forward-fix]
  M -->|exit 0| F
  F --> S[smoke]
```

Reglas (ARCHITECTURE §9):

1. **Expand → migrate → contract**. Una release solo contiene cambios *expand* (aditivos, compatibles con el código N-1) salvo migraciones marcadas `-- pfos:contract` en un fichero dedicado.
2. `migrate` corre **antes** de actualizar servicios (spec *Controlled database migrations*); si falla, no se despliega la nueva versión.
3. **Destructivas** (DROP, renames, `ALTER TYPE` con reescritura, `NOT NULL` sin default, borrado de datos) detectadas por **squawk** + marcador; requieren label `migration:destructive` en el PR **y** aprobación manual en el deploy de **cualquier** entorno compartido (staging y prod).
4. **Backup antes de prod**: snapshot manual de RDS `pre-migrate-<sha>` (además de PITR) cuando hay migraciones pendientes; retención 30 días.
5. Migraciones largas (backfills) no van en `migrate`: se implementan como **jobs del worker** idempotentes y reanudables, desacoplados del deploy.
6. `lock_timeout` y `statement_timeout` cortos en la sesión de migración para no bloquear tráfico (`SET lock_timeout = '5s'`); `CREATE INDEX CONCURRENTLY` en ficheros sin transacción.

## 8. Rollback

| Escenario | Acción | Tiempo objetivo |
|---|---|---|
| Deploy no estabiliza (health) | **ECS deployment circuit breaker** con rollback automático a la revisión anterior | automático, < 10 min |
| Smoke post-deploy falla | `deploy:rollback` redeploya el **digest anterior** registrado (SSM `/pfos/<env>/deployed`) | < 10 min |
| Bug detectado después | `deploy.yml` (`workflow_dispatch`) con el `git_sha` de la versión previa | < 15 min |
| Migración expand ya aplicada | **No se revierte** la BD: el código N-1 es compatible con el schema expandido (expand/contract) | — |
| Migración defectuosa que corrompe datos | **Forward-fix** (nueva migración correctiva). Restaurar (PITR a instancia nueva + reconciliación) solo como último recurso — runbook en [30](30-backup-and-disaster-recovery.md) §7 | según RTO |

Política: **no hay "down migrations" en entornos compartidos** (dbmate `down` solo local).

## 9. Smoke tests post-deploy

`pnpm test:smoke` (Vitest + fetch, < 2 min):
- `GET /health/ready` (api) y `/api/health/ready` (web) = 200; `GET /api/v1/version` devuelve el SHA desplegado.
- Staging: login OIDC con **usuario técnico de smoke** (credenciales en Secrets Manager, solo staging), `GET /api/v1/me`, `GET /api/v1/workspaces/{id}/accounts`, round-trip de presigned URL en bucket `smoke`.
- Producción: solo verificaciones **de solo lectura** sin usuario real (health, version, TLS, cabeceras de seguridad, redirect a IdP). Nada que cree datos financieros.

## 10. Dependencias: Renovate vs Dependabot

| Criterio | Renovate | Dependabot |
|---|---|---|
| pnpm workspaces / monorepo | Muy bueno (grouping, `rangeStrategy`) | Bueno |
| Digests de Docker (Dockerfile, compose, Testcontainers TS) | **Sí** (`pinDigests`, regex managers) | Parcial (Dockerfile; compose sí; TS no) |
| Actions por SHA | **Sí** (`helpers:pinGitHubActionDigests`) | Actualiza SHAs ya fijados |
| Terraform providers/módulos | Sí | Sí |
| Python (uv.lock) | Sí | Sí |
| Automerge, schedules, dashboard | Muy flexible | Básico |
| Security advisories | Sí (vulnerabilityAlerts) | Nativo (Dependabot alerts) |

**Decisión propuesta: Renovate** (GitHub App gratuita) para actualizaciones + **Dependabot alerts** activadas (solo alertas de seguridad; las activa el owner). Config: agrupar por ecosistema, `minimumReleaseAge: "3 days"` (mitiga paquetes npm comprometidos recién publicados), automerge solo patch/digest de devDependencies con CI verde, ventana semanal, `.node-version` + imagen base + `setup-node` en el mismo grupo.

### 10.1 As-built (change `add-dependency-updates`, 2026-10-16)

- **Ejecutor:** Mend Renovate como GitHub App hospedada, instalada por el owner solo en este repositorio (D254, D261); sin workflow ni secretos. Las PR del bot son de la app, así que disparan los 19 checks requeridos (las de un workflow con `GITHUB_TOKEN` no lo harían).
- **Configuración:** [`renovate.json5`](../renovate.json5) en la raíz. Ventana: lunes antes de las 06:00 `America/La_Paz` (después del nightly de las 02:00), 5 PR abiertas como máximo (D262). `config:recommended` + `helpers:pinGitHubActionDigests` + Dependency Dashboard.
- **Gestores (D263):** `npm` (manifiestos, `catalog:` de `pnpm-workspace.yaml`, `packageManager`, `engines`), `nvm` (`.nvmrc`), `github-actions` (SHA completo con el tag de comentario), `dockerfile`, `docker-compose` y un gestor regex para `apps/api/test/support/images.ts` (tag + digest; PostgreSQL ya va por digest). Fuera: `spikes/`, fixtures, `.trivyignore.yaml` y los binarios de Trivy y gitleaks con SHA-256 de `pr.yml` (revisión manual trimestral: Renovate no recalcula un SHA-256). `ignorePaths` reemplaza el de `:ignoreModulesAndTests`, que ignoraría `**/test/**`.
- **Grupos:** dependencias del workspace (parches y menores), acciones de CI, una PR por imagen en todos sus archivos (tag y digest en compose, Dockerfiles y Testcontainers) y runtime (Node en `.nvmrc`, imagen `node` y `engines`). Cada versión mayor va en su PR propia, fuera de los grupos, con la etiqueta `major` y sin automerge.
- **Automerge (D264):** `platformAutomerge`: lo hace el auto-merge nativo de GitHub, que espera los 19 checks con `strict` y `enforce_admins`; Renovate nunca fusiona saltando la protección. Solo para parches de dependencias de desarrollo y digests y parches de acciones de CI e imágenes de desarrollo (`compose.yaml` y Testcontainers). Una PR de grupo con alguna actualización fuera de esa clase (por ejemplo una menor) no se fusiona sola. Todo lo demás, a revisión del owner (D267). `rebaseWhen: behind-base-branch`: con `strict`, Renovate rebasa las PR atrasadas, pero solo dentro de la ventana o desde el Dependency Dashboard.
- **Antigüedad mínima (D266):** `minimumReleaseAge: "3 days"` con `internalChecksFilter: "strict"`. pnpm 12.4.2 no fija `minimumReleaseAge` en `pnpm-workspace.yaml`, así que aplica su valor por defecto (1 día, 1440 min; no se pudo leer del binario, se asume el de pnpm 11+ y el test de política compara con el valor del workspace si algún día se declara): la del bot (3 días) no es menor. Las excepciones `minimumReleaseAgeExclude`, `allowBuilds` y `.trivyignore.yaml` no son del bot: una dependencia con scripts de instalación hace fallar `pnpm install --frozen-lockfile` y el owner decide en la misma rama.
- **Seguridad (D265):** `vulnerabilityAlerts` + OSV fuera de la ventana, con etiqueta `security`, respetando la antigüedad mínima y sin automerge. Activar Dependabot alerts (solo alertas) queda a cargo del owner.
- **Textos (D268):** commits `chore(deps): actualizar …` y encabezado y pie de la PR en español; las notas de versión de terceros quedan en su idioma.
- **Política verificada:** `scripts/delivery-policy` (`pnpm test`, job `unit`) lee `renovate.json5` y `nightly.yml` y falla si alguien activa el automerge de majors o de menores, baja la antigüedad mínima, apunta un gestor a las listas de excepciones, o concede `issues: write` fuera de `perf` y `fx-smoke-live` (TC-PLATFORM-PIPELINE-005..007 y 009).
- **Validación de la sintaxis** (una vez, sin agregarla al workspace; se hizo con la 44.164.7): `npx --yes --package renovate@44.164.7 -- renovate-config-validator --strict renovate.json5`. El validador avisa de que RE2 no está disponible (usa `RegExp`); es esperable en local.
- **Manual y pendiente del owner:** verificar y cerrar la PR de configuración (onboarding) de la app, la primera corrida y el Dependency Dashboard (tareas 3.1–3.3, TC-PLATFORM-PIPELINE-005/006). Ninguna sesión cambia la protección de `main` ni los checks requeridos (D224).

## 11. Caché

| Qué | Cómo |
|---|---|
| pnpm store | `actions/setup-node` `cache: pnpm` (clave = hash de `pnpm-lock.yaml`) |
| Turborepo | `--affected` en PR; remote cache opcional (Vercel remote cache o self-hosted en S3) |
| Docker layers | BuildKit `type=gha` por imagen/plataforma (límite 10 GB/repo; si se excede, `type=registry` en ECR) |
| Playwright browsers | `actions/cache` con clave = versión de Playwright |
| Testcontainers images | pre-pull (no hay caché de imágenes entre runs hosted) |
| Terraform providers | `TF_PLUGIN_CACHE_DIR` + `actions/cache` |

## 12. Controles de concurrencia

- PR: `cancel-in-progress: true` por número de PR.
- `main`: grupo `main`, sin cancelación (cada commit produce un artefacto y un deploy a staging en orden).
- `deploy-<env>`: serializado, sin cancelación. `release-<tag>`: idem.
- Terraform: `tf-<env>` serializado + locking de state.
- Nightly: cancela el anterior si sigue corriendo.

## 13. Costo de minutos de CI (aprox., 2026-10-01 — verificar)

- **Repo público**: minutos de runners hosted estándar gratuitos.
- **Repo privado**: plan Free incluye ≈ 2 000 min/mes Linux (Pro ≈ 3 000). Linux x64 2-core ≈ 0.006–0.008 USD/min por encima de la cuota (GitHub anunció rebajas de precio de runners hosted para 2026; confirmar tarifas vigentes y si los runners **arm64** están incluidos para repos privados del plan del owner).
- Estimación de consumo: PR típico ≈ 25–35 min-runner (jobs paralelos), `main` ≈ 40–60 (multi-arch), nightly ≈ 60–90. Con ~40 PR/mes y ~40 merges ⇒ ≈ 3 500–5 000 min/mes + nightly ≈ 2 000–2 700 ⇒ **≈ 6 000–7 500 min/mes** ⇒ en repo privado Free ≈ **25–45 USD/mes** de excedente.
- Palancas: path filters + `--affected`, nightly a días laborables, E2E solo cuando cambia UI/API, arm64 solo en `main`, cachés.

## 14. Seguridad del pipeline

- `permissions:` mínimos por workflow/job; `id-token: write` solo donde se asume rol.
- Actions de terceros **fijadas por SHA** (lección del compromiso de `aquasecurity/trivy-action`, mar-2026, donde se reescribieron tags). Allowlist de actions en la configuración del repo.
- `pull_request` (no `pull_request_target`) para código no confiable; forks sin acceso a secrets/OIDC.
- Artefactos con retención corta (7 días; planes de Terraform 1 día).
- `CODEOWNERS` sobre `.github/` e `infra/`.
- Harden-runner (egress audit) evaluable en Phase 2.

## 15. Preguntas abiertas

1. Owner único: ¿0 aprobaciones requeridas + checks obligatorios, o revisión asistida?
2. ¿Repo público o privado? (impacta costo de CI y runners arm64).
3. ¿Deploy a producción **solo** desde release (tag `v*`) o también `workflow_dispatch` de cualquier SHA que pasó staging (hotfix)? Propuesta: ambos, ambos con aprobación.
4. ~~Flags exactos de `openspec validate` (SPIKE-01)~~ — resuelto.
5. ¿Usuario técnico de smoke también en producción (datos aislados en un workspace técnico) o solo verificaciones anónimas?
6. Merge queue: ¿desde que haya ≥ 2 colaboradores?
7. ¿Un único `vX.Y.Z` de producto o versiones por deployable desde Phase 1?

## 16. Workflows implementados y checks requeridos (bootstrap-platform-foundation, 2026-10-02)

Implementados en `.github/workflows/pr.yml` y `.github/workflows/main.yml` (setup común en `.github/actions/setup-workspace`). Diferencias con los ejemplos ilustrativos de §5: sin path filters ni `--affected` (todos los jobs corren en cada PR), sin job `gate` agregador, GHCR en lugar de ECR y sin deploy. Trivy y gitleaks se instalan como **binarios con versión y SHA-256 fijados** (no `trivy-action`); el escaneo de dependencias usa `trivy fs` sobre `pnpm-lock.yaml` para compartir política y excepciones con vencimiento (`.trivyignore.yaml`) con el escaneo de imágenes — `pnpm audit` no admite excepciones con vencimiento. Actions fijadas por SHA de commit completo con el tag verificado como comentario (Renovate `helpers:pinGitHubActionDigests` las mantendrá).

**Branch protection / ruleset de `main` — checks requeridos (nombres exactos de los jobs de `pr.yml`):**

| Check | Qué verifica |
|---|---|
| `format` | `pnpm format:check` |
| `lint` | `pnpm lint` (incluye `process.env` solo en `@pf/platform`) |
| `typecheck` | `pnpm typecheck` |
| `openspec` | `pnpm spec:validate` (`--all --strict --no-interactive`, telemetría off) |
| `config-docs` | `pnpm config:docs:check` |
| `contract` | Redocly lint + Spectral (reglas PFOS) del contrato OpenAPI y `oasdiff` breaking contra `main` (salvo label `api-breaking`), add-api-conventions |
| `architecture` | `pnpm arch:check` (dependency-cruiser) |
| `traceability` | `pnpm traceability:check -- --base origin/main` + matriz como artefacto |
| `unit` | `pnpm test` (incluye las pruebas de fixtures de arquitectura, TC-PLATFORM-ARCH-001) y, desde D283 (2026-10-21), `pnpm --filter @pf/shared-kernel run test:coverage` (≥ 95 % líneas, ≥ 90 % ramas) como segundo paso del mismo job, sin `if` ni `continue-on-error`; la lista de checks requeridos, el id, el nombre y el `timeout-minutes: 15` del job no cambian (lo exige `scripts/delivery-policy/test/pr-policy.test.ts`, TC-PLATFORM-PIPELINE-020 y 021) |
| `integration` | `pnpm test:integration` (Testcontainers) |
| `image (finance-api)` | build buildx sin push, non-root, Trivy CRITICAL con fix |
| `image (finance-web)` | idem |
| `image (pfos-postgres)` | idem para la imagen propia de PostgreSQL de producción N1 (`docker/postgres.Dockerfile`, ADR-0027); requerido desde el 2026-10-05 (docs/31 D57) |
| `image (pfos-keycloak)` | idem para la imagen optimizada de Keycloak (`docker/keycloak.Dockerfile`, C7 del despliegue N1); requerido desde el 2026-11-25 (D463, [docs/75](75-despliegue-n1-pendientes-decisions.md)). Las filas `image (<imagen>, arm64)` **no** son requeridas: ya gatean de hecho, porque `stack-smoke` y `e2e` dependen del job `image` por `needs` |
| `stack-smoke` | `pnpm test:stack` (perfil core) con las imágenes del job `image`, sin reconstruir |
| `dependency-scan` | `trivy fs` CRITICAL con fix |
| `secrets` | gitleaks sobre los commits de la PR |
| `e2e` | Playwright/Chromium contra el stack desechable `pfos-e2e` con Keycloak real y las imágenes del job `image` (add-workspace-identity) |
| `ml` | ruff, `mypy --strict`, pytest (propiedades, contrato y ejemplos compartidos) y osv-scanner de `services/ml-forecasting`; sin cambios en el servicio ni en su contrato, pasa sin ejecutar pasos (add-ml-forecasting-service) |

Son **19 checks requeridos** (verificado el 2026-11-25 con `gh api repos/manuXD270516/personal-finances/branches/main/protection`): los 14 originales, `contract` (add-api-conventions), `e2e` (agregado a la protección tras acumular corridas estables), `image (pfos-postgres)` (2026-10-05, docs/31 D57) `ml` (add-ml-forecasting-service, Phase 8) e `image (pfos-keycloak)` (2026-11-25, D463).

Además: PR obligatorio, 0 aprobaciones (owner único, §15.1), *require branches up to date*, historial lineal, sin force-push ni borrado y `enforce_admins` activo (desde 2026-10-03: el owner tampoco puede saltarse los checks). `main.yml` (jobs `build-push (finance-api)`, `build-push (finance-web)`, `verify-by-digest`) corre tras el merge y **no** es un check requerido.

### 16.1 Estado real — as-built (2026-10-02)

- **Gate verificado en GitHub:** run [`37045925393`](https://github.com/manuXD270516/personal-finances/actions/runs/37045925393) del workflow `pr` sobre el PR #1 (`feat/bootstrap-platform-foundation`, commit `a3a7bed`): **14/14 jobs en verde** (los 14 checks de la tabla anterior).
- **Branch protection aplicada en `main`** (verificada con `gh api repos/manuXD270516/personal-finances/branches/main/protection`): **14 checks requeridos** (los de la tabla), *require branches up to date* (`strict`), **PR obligatorio** con 0 aprobaciones, resolución de conversaciones obligatoria, **historial lineal**, **sin force push** y sin borrado de la rama. `enforce_admins` está desactivado (el owner puede saltarse la protección en una emergencia).
- **Tras el merge:** el PR #1 se fusionó en `main` (commit `ff6b8e0`) y el run `37046732572` de `main.yml` terminó en verde (`build-push` ×2 y `verify-by-digest`).
- Reproducción local de los checks que no necesitan GitHub (verificado en Windows 11, PowerShell y Git Bash): `pnpm format:check`, `pnpm turbo run typecheck lint test`, `pnpm spec:validate`, `pnpm config:docs:check`, `pnpm arch:check`, `pnpm traceability:check`, `pnpm test:integration`. `pnpm test:stack` y `pnpm test:e2e` requieren Docker y tardan varios minutos.
- **Actualización (add-api-conventions / add-workspace-identity):** la protección de `main` pasa a **15 checks requeridos** (se agregó `contract`). `e2e` existe en `pr.yml` pero aún **no** es requerido (pendiente de agregar a la protección).
- **Actualización (2026-10-05, docs/31 D57):** la protección de `main` tiene **17 checks requeridos**: se sumaron `e2e` e `image (pfos-postgres)` (este último aplicado por el lead el 2026-10-05), con `enforce_admins` activo. El comentario de cabecera de `pr.yml` que dice que `e2e` no es requerido quedó desactualizado.
- **Actualización (2026-11-21):** la protección de `main` tiene **18 checks requeridos**: se sumó `ml` (Phase 8, add-ml-forecasting-service).
- **Actualización (2026-11-25, D463):** la protección de `main` tiene **19 checks requeridos**: el owner volvió obligatorio `image (pfos-keycloak)` y la sesión principal lo aplicó en la protección de rama (con `strict` y `enforce_admins` sin cambios). Las filas `image (…, arm64)` quedan como no obligatorias.

### 16.2 Nightly — as-built (2026-10-04)

- `.github/workflows/nightly.yml` (§5.5) **no** agrega checks requeridos ni cambia los de esta sección; se valida con `actionlint` 1.7.12 (`docker run rhysd/actionlint`, incluye shellcheck). Mientras no se fusione en `main`, ni `schedule` ni `workflow_dispatch` pueden ejecutarlo en GitHub: lo verificado es la corrida local de cada job.
- Corrida local (Windows 11 + Docker Desktop): `regression` 23/23 grupos en verde con `NIGHTLY=1` (~3.5 min); `mutation` líneas 98.05 % / ramas 91.49 %, mutation score 83.26 % (~7 min); `perf` carga del Large Seed ≈ 32 min y **3 brechas** (NFR-PERF-004 p95 311 ms, NFR-PERF-005 todas las cuentas p95 259 ms, overhead de RLS 19.7 % en el agregado de todo el workspace; detalle en [16-testing-strategy.md §5.15](16-testing-strategy.md)) — el job queda en rojo hasta corregirlas; `fx-smoke-live` 3/3 endpoints conformes y `https://paralelo.bo/openapi.json` → **404** (hoy responde `/api/v1/openapi.json`): el smoke lo marca y, en GitHub, abriría el issue de revisión. Resuelto el 2026-10-05 (docs/31 D46): la URL canónica es `/api/v1/openapi.json`, con línea base grabada; `pnpm fx:smoke-live` 4/4 en verde.
- Corrección en `@pf/traceability`: el CLI ignoraba en silencio las opciones tras el separador `--` que reenvía pnpm (`pnpm traceability:check -- --base origin/main` corría **sin** `--base`, es decir sin la regla R11 de TC borrados). Ahora filtra `--` y el job `traceability` aplica R11 de verdad.

## Nota as-built: `add-ml-forecasting-service` (Phase 8, 2026-11-12)

- `pr.yml`: job `ml` (un único check, siempre presente, verde sin ejecutar pasos cuando la PR no toca `services/ml-forecasting/**`, `contracts/ml/**`, `contracts/openapi/ml-forecasting.v1.yaml` ni el Dockerfile): `uv sync --frozen`, `ruff check`, `ruff format --check`, `mypy --strict`, `pytest` (hypothesis, contrato y ejemplos compartidos) y `osv-scanner` sobre `uv.lock` (v2.7.0 fijado por SHA-256). `image` y `main.yml` suman `finance-ml` (Trivy en la PR, build once y digest en `main`); `deploy.yml` lo envía solo con `vars.PFOS_ML_ENABLED=true` (igual que el digest de `pfos-keycloak`, que viaja solo con `vars.PFOS_KEYCLOAK_OPTIMIZED=true` y se activa tras el primer apply con el cloud-init que lo acepta; runbook de despliegue §2.6). Agregar `ml` a los checks obligatorios de `main` requiere la confirmación del owner (tarea 8.3).

## Nota as-built: `add-spending-anomaly-detection` (Phase 9, 2026-11-25)

- `nightly.yml` (job `perf`): `nightly.perf.ts` exporta las etiquetas de anomalías del Large Seed fuera de la base (`labelsOut`, `reports/perf/anomalies.labels.jsonl`) y la suite `anomalies.perf.ts` (después de `forecast.perf.ts` en `PERF_SUITE_ORDER`) suma dos filas: la **evaluación contra las etiquetas** `OUTLIER` y `NEW_COUNTERPARTY_FRAUD` (cada gasto con sus 365 días anteriores, sin persistir; precisión ≥ 0.80 y recall ≥ 0.85 con el Large Seed a escala completa, D514 que revisa D483 y levanta la fila informativa de D488; bloqueante, con el informe por criterio en `anomalies.json`) y la **pasada diaria** del workspace principal con 7 días de gastos (≤ 10 s, NFR-PERF-012). `pnpm forecast:anomalies:backtest -- --workspace <id> --labels <ruta.jsonl>` hace la misma evaluación contra cualquier base. Sin jobs ni checks nuevos en `pr.yml`.
