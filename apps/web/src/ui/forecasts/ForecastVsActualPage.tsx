'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ApiProblemBody } from '../../bff/finance-api-client';
import { ProblemMessage } from '../../errors/ProblemMessage';
import { problemOf, useFormat, WithWorkspace, type WorkspaceContext } from '../common/workspace';
import { BFF_API } from '../session-context';
import {
  accuracySelectionFromSearch,
  accuracySelectionToSearch,
  accuracySeriesOptions,
  forecastVsActualApiPath,
  type AccuracyHorizon,
} from './accuracy-logic';
import { ForecastVsActualView } from './ForecastVsActualView';
import { latestApiPath } from './logic';
import type { ForecastVsActualReport, LatestForecast } from './types';

/** `/reportes/pronostico-vs-real`: reporte 16 del catálogo (add-forecast-accuracy). Solo lectura. */
export function ForecastVsActualPage() {
  return <WithWorkspace>{(ctx) => <ForecastVsActual ctx={ctx} />}</WithWorkspace>;
}

function ForecastVsActual({ ctx }: { ctx: WorkspaceContext }) {
  const f = useFormat('ForecastAccuracy', ctx);
  const labels = useFormat('Forecasts', ctx);
  const search = useSearchParams();
  const [selection, setSelection] = useState(() =>
    accuracySelectionFromSearch(new URLSearchParams(search?.toString() ?? '')),
  );
  const [latest, setLatest] = useState<LatestForecast | undefined>();
  const [report, setReport] = useState<ForecastVsActualReport | undefined>();
  const [problem, setProblem] = useState<ApiProblemBody | undefined>();

  // Los nombres de las series salen del pronóstico vigente; sin él el selector ofrece el gasto total.
  useEffect(() => {
    let cancelled = false;
    ctx.api
      .get<LatestForecast>(latestApiPath(ctx.base, 1))
      .then((r) => !cancelled && setLatest(r.data))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [ctx.api, ctx.base]);

  useEffect(() => {
    let cancelled = false;
    setReport(undefined);
    setProblem(undefined);
    ctx.api
      .get<ForecastVsActualReport>(forecastVsActualApiPath(ctx.base, selection))
      .then((r) => !cancelled && setReport(r.data))
      .catch((err: unknown) => !cancelled && setProblem(problemOf(err)));
    return () => {
      cancelled = true;
    };
  }, [ctx.api, ctx.base, selection]);

  const options = useMemo(
    () =>
      accuracySeriesOptions(latest?.status === 'AVAILABLE' ? latest.series : undefined).map((o) => ({
        key: o.key,
        label:
          o.scope === 'TOTAL_EXPENSE' || o.scope === 'TOTAL_INCOME'
            ? labels.t(`series.${o.scope}`)
            : labels.t(`series.${o.scope}`, { name: o.name }),
      })),
    [latest, labels],
  );

  const onSelect = useCallback((next: { horizon?: AccuracyHorizon; series?: string }) => {
    setSelection((cur) => {
      const merged = {
        ...cur,
        ...(next.horizon ? { horizon: next.horizon } : {}),
        ...(next.series ? { series: next.series } : {}),
      };
      const q = accuracySelectionToSearch(merged).toString();
      window.history.replaceState(null, '', q ? `?${q}` : window.location.pathname);
      return merged;
    });
  }, []);

  return (
    <>
      {problem ? <ProblemMessage problem={problem} locale={ctx.uiLocale} /> : null}
      <ForecastVsActualView
        report={problem ? undefined : report}
        selection={selection}
        options={options}
        f={f}
        onSelect={onSelect}
        href={ctx.href}
        exportHref={`${BFF_API}${forecastVsActualApiPath(ctx.base, selection, 'csv')}`}
        backHref={ctx.href('/reportes')}
      />
    </>
  );
}
