-- FORECAST: evaluación de los pronósticos frente al real (openspec add-forecast-accuracy, tarea 4.1; design.md decisiones 1,
-- 3 y 8; docs/66 D439–D441). Expand, no destructiva, sin backfill. Se ejecuta con `pf_migrator`.
--
--   * forecasting.forecast_evaluation  WS: una fila por periodo terminado, serie, moneda y cantidad de periodos hacia
--       adelante, con el punto pronosticado (esperado e intervalos), el real calculado con la regla de la historia, el
--       pronóstico ingenuo (real del periodo anterior) y el modelo y la versión de la corrida evaluada. No tiene FK a la
--       corrida (decisión 8): si la retención purga la corrida, la evaluación se conserva (24 meses).
-- RLS ENABLE + FORCE fail-closed (`platform.current_workspace_id()` lanza PF002 sin contexto, D298) y registro en
-- `platform.workspace_scoped_table` (purga del workspace demo, ADR-0026). `pf_worker` es miembro de `pf_app`: hereda el
-- SELECT y la política; inserta, actualiza y purga la retención con el contexto de su workspace.

-- migrate:up
CREATE TABLE forecasting.forecast_evaluation (
  id                  uuid        PRIMARY KEY,
  workspace_id        uuid        NOT NULL REFERENCES iam.workspace (id),
  period              text        NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  scope               text        NOT NULL CHECK (scope IN
                        ('TOTAL_EXPENSE', 'CATEGORY_GROUP', 'CATEGORY', 'OTHER_CATEGORIES', 'TOTAL_INCOME',
                         'LIQUID_VARIABLE_OUTFLOW')),
  scope_ref           uuid        NULL,
  currency            varchar(16) NOT NULL,
  months_ahead        smallint    NOT NULL CHECK (months_ahead BETWEEN 1 AND 12),
  forecast_run_id     uuid        NOT NULL,
  model_name          text        NOT NULL,
  model_version       text        NOT NULL,
  prediction          numeric     NOT NULL,
  lower_80            numeric     NOT NULL,
  upper_80            numeric     NOT NULL,
  lower_95            numeric     NOT NULL,
  upper_95            numeric     NOT NULL,
  actual              numeric     NOT NULL,
  naive_value         numeric     NULL,
  evaluated_at        timestamptz NOT NULL,
  first_evaluated_at  timestamptz NOT NULL,
  CONSTRAINT forecast_evaluation_point_uk
    UNIQUE NULLS NOT DISTINCT (workspace_id, period, scope, scope_ref, currency, months_ahead)
);
CREATE INDEX forecast_evaluation_series_ix
  ON forecasting.forecast_evaluation (workspace_id, scope, scope_ref, months_ahead, period DESC);
COMMENT ON TABLE forecasting.forecast_evaluation IS
  'Evaluación de un punto publicado frente al real del periodo terminado (error, intervalos, ingenuo); se reevalúa en los 3 últimos periodos y se conserva 24 meses.';

ALTER TABLE forecasting.forecast_evaluation ENABLE ROW LEVEL SECURITY;
ALTER TABLE forecasting.forecast_evaluation FORCE ROW LEVEL SECURITY;

CREATE POLICY ws_isolation ON forecasting.forecast_evaluation TO pf_app
  USING (workspace_id = platform.current_workspace_id()) WITH CHECK (workspace_id = platform.current_workspace_id());

REVOKE ALL ON forecasting.forecast_evaluation FROM PUBLIC, pf_app, pf_worker, pf_maintenance;
-- La API lee (reporte 16 y vista de pronósticos); el worker (miembro de `pf_app`) inserta, reevalúa y purga.
GRANT SELECT ON forecasting.forecast_evaluation TO pf_app;
GRANT INSERT, UPDATE, DELETE ON forecasting.forecast_evaluation TO pf_worker;

-- Purga del workspace demo (ADR-0026).
SELECT platform.register_workspace_scoped_table('forecasting.forecast_evaluation'::regclass, 206, 'DELETE');

-- migrate:down
DELETE FROM platform.workspace_scoped_table WHERE schema_name = 'forecasting' AND table_name = 'forecast_evaluation';
DROP TABLE forecasting.forecast_evaluation;
