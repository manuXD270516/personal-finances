import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { esContext, textOf } from '../test-support';
import {
  accuracySelectionFromSearch,
  accuracySelectionToSearch,
  accuracySeriesOptions,
  drillHref,
  forecastVsActualApiPath,
  parseAccuracyHorizon,
  periodBounds,
} from './accuracy-logic';
import { ForecastVsActualView, type ForecastVsActualViewProps } from './ForecastVsActualView';
import { ForecastsView, type ForecastsViewProps } from './ForecastsView';
import type { ForecastPoint, ForecastSeries, ForecastVsActualReport, LatestForecast, Money } from './types';

const f = esContext('ForecastAccuracy');
const ff = esContext('Forecasts');
const href = (path: string) => `/es${path}`;
const bob = (amount: string): Money => ({ amount, currency: 'BOB' });
const strip = (html: string) => textOf(html);

const row = (
  period: string,
  actual: string,
  prediction: string,
  lower: string,
  upper: string,
  error: string,
) => ({
  period,
  actual: bob(actual),
  prediction: bob(prediction),
  interval80: { lower: bob(lower), upper: bob(upper) },
  error: bob(error),
  absError: bob(error.replace('-', '')),
  inInterval80: Number(actual) >= Number(lower) && Number(actual) <= Number(upper),
  inInterval95: true,
  model: { name: 'ETS_DAMPED', version: '1' },
  forecastRunId: '0198f0aa-0000-7000-8000-0000000000f1',
  evaluatedAt: '2026-12-06T15:00:00.000Z',
});

const report = (over: Partial<ForecastVsActualReport> = {}): ForecastVsActualReport => ({
  status: 'AVAILABLE',
  firstEvaluation: null,
  scope: 'TOTAL_EXPENSE',
  scopeRef: null,
  currency: 'BOB',
  monthsAhead: 1,
  rows: [
    row('2026-08', '4100.00', '4200.00', '3800.00', '4600.00', '-100.00'),
    row('2026-09', '4700.00', '4300.00', '3900.00', '4700.00', '400.00'),
    row('2026-10', '4300.00', '4350.00', '3950.00', '4750.00', '-50.00'),
    row('2026-11', '4512.40', '4350.00', '3980.00', '4790.00', '162.40'),
  ],
  indicators: {
    mae: bob('178.10'),
    coverage80: '100.00',
    bias: bob('-103.10'),
    mase: '0.8100',
    periods: 4,
    degraded: false,
  },
  meta: { generatedAt: '2026-12-07T12:00:00.000Z' },
  ...over,
});

const options = [
  { key: 'TOTAL_EXPENSE', label: 'Gasto total' },
  { key: 'CATEGORY:0198f0aa-0000-7000-8000-000000000001', label: 'Categoría: Restaurantes' },
];

const view = (r: ForecastVsActualReport | undefined, over: Partial<ForecastVsActualViewProps> = {}) =>
  renderToStaticMarkup(
    <ForecastVsActualView
      report={r}
      selection={{ horizon: 1, series: undefined }}
      options={options}
      f={f}
      onSelect={() => undefined}
      href={href}
      exportHref="/api/bff/workspaces/w1/reports/forecast-vs-actual?format=csv"
      backHref="/es/reportes"
      {...over}
    />,
  );

describe('selección y rutas del reporte 16 (add-forecast-accuracy)', () => {
  it('[TC-REPORTING-ACCURACY-001] la URL refleja serie y periodos hacia adelante sin escribir los valores por omisión', () => {
    expect(['1', '2', '3', '6', '12'].map(parseAccuracyHorizon)).toEqual([1, 2, 3, 6, 12]);
    for (const raw of ['0', '4', '13', 'abc', '', null, undefined]) expect(parseAccuracyHorizon(raw)).toBe(1);
    const sel = accuracySelectionFromSearch(
      new URLSearchParams('horizonte=3&serie=CATEGORY:0198f0aa-0000-7000-8000-000000000001'),
    );
    expect(sel).toEqual({ horizon: 3, series: 'CATEGORY:0198f0aa-0000-7000-8000-000000000001' });
    expect(accuracySelectionToSearch(sel).toString()).toBe(
      'horizonte=3&serie=CATEGORY%3A0198f0aa-0000-7000-8000-000000000001',
    );
    expect(accuracySelectionToSearch({ horizon: 1, series: 'TOTAL_EXPENSE' }).toString()).toBe('');
    expect(accuracySelectionFromSearch(new URLSearchParams('serie=%3Cb%3E')).series).toBeUndefined();
  });

  it('[TC-REPORTING-ACCURACY-002] la ruta de la API pide el alcance, la referencia y los periodos; format=csv exporta', () => {
    expect(forecastVsActualApiPath('/workspaces/w1', { horizon: 1, series: undefined })).toBe(
      '/workspaces/w1/reports/forecast-vs-actual?scope=TOTAL_EXPENSE&monthsAhead=1',
    );
    const csv = forecastVsActualApiPath(
      '/workspaces/w1',
      { horizon: 3, series: 'CATEGORY:0198f0aa-0000-7000-8000-000000000001' },
      'csv',
    );
    expect(csv).toContain('scope=CATEGORY');
    expect(csv).toContain('scopeRef=0198f0aa-0000-7000-8000-000000000001');
    expect(csv).toContain('monthsAhead=3');
    expect(csv).toContain('format=csv');
  });

  it('[TC-REPORTING-ACCURACY-003] el detalle de un periodo abre el reporte de gastos por categoría del mes', () => {
    expect(periodBounds('2026-11')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(periodBounds('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(drillHref(href, 'TOTAL_EXPENSE', null, '2026-11')).toBe(
      '/es/reportes/gastos-por-categoria?from=2026-11-01&to=2026-11-30',
    );
    expect(drillHref(href, 'CATEGORY', '0198f0aa-0000-7000-8000-000000000001', '2026-11')).toContain(
      'categoryId=0198f0aa-0000-7000-8000-000000000001',
    );
    expect(drillHref(href, 'TOTAL_INCOME', null, '2026-11')).toContain('/es/reportes/ingresos-gastos?');
  });

  it('el selector ofrece el gasto total sin pronóstico y excluye la serie líquida', () => {
    expect(accuracySeriesOptions(undefined).map((o) => o.key)).toEqual(['TOTAL_EXPENSE']);
    const liquid = {
      scope: 'LIQUID_VARIABLE_OUTFLOW',
      scopeRef: null,
      name: 'x',
    } as unknown as ForecastSeries;
    expect(accuracySeriesOptions([liquid]).map((o) => o.key)).toEqual(['TOTAL_EXPENSE']);
  });
});

describe('reporte 16 «Pronóstico vs real» (add-forecast-accuracy, tarea 6.1)', () => {
  it('[TC-REPORTING-ACCURACY-001] la fila de 2026-11 muestra real, esperado, rango, error con signo y si quedó dentro', () => {
    const html = view(report());
    const text = strip(html);
    expect(text).toContain('Bs 4.512,40');
    expect(text).toContain('~Bs 4.350,00');
    expect(text).toContain('Bs 3.980,00 – Bs 4.790,00');
    expect(text).toContain('+Bs 162,40');
    expect(html).toMatch(/data-period="2026-11"[\s\S]*?data-inside="true"[^>]*>\s*Sí/);
    expect(html.match(/data-testid="accuracy-row"/g)).toHaveLength(4);
  });

  it('[TC-REPORTING-ACCURACY-001] el indicador dice «Me equivoco en promedio Bs 178,10» y la cobertura del 80 %', () => {
    const text = strip(view(report()));
    expect(text).toContain('Me equivoco en promedio Bs 178,10');
    expect(text).toContain('El 100,00 % de los reales cayó dentro del rango probable del 80 %.');
    expect(text).toContain('Calculado sobre 4 periodos evaluados.');
    expect(text).toContain('Sesgo: −Bs 103,10');
    expect(text).toContain('(el pronóstico tiende a subestimar)');
    expect(text).toContain('Error frente al método ingenuo (MASE): 0,8100');
  });

  it('[TC-REPORTING-ACCURACY-001] el gráfico es un SVG con título, descripción y leyenda, con tabla accesible equivalente', () => {
    const html = view(report());
    expect(html).toMatch(/<svg[^>]*role="img"[^>]*aria-labelledby=/);
    expect(html).toContain('data-testid="accuracy-band"');
    expect(html).toContain('data-testid="accuracy-actual"');
    expect(html).toContain('data-testid="accuracy-expected"');
    expect(html).toContain('<caption>Pronóstico y real de Gasto total por periodo</caption>');
    expect(html).toContain('scope="row"');
    expect(strip(html)).toContain('Real');
  });

  it('[TC-REPORTING-ACCURACY-002] ofrece la exportación CSV y el detalle de cada periodo', () => {
    const html = view(report());
    expect(html).toContain('data-testid="accuracy-export"');
    expect(html).toContain('href="/api/bff/workspaces/w1/reports/forecast-vs-actual?format=csv"');
    expect(html.match(/data-testid="accuracy-drill"/g)).toHaveLength(4);
    expect(html).toContain('href="/es/reportes/gastos-por-categoria?from=2026-11-01&amp;to=2026-11-30"');
  });

  it('[TC-REPORTING-ACCURACY-004] sin periodos evaluados indica el primero y desde cuándo, sin cifras', () => {
    const html = view(
      report({
        status: 'NO_EVALUATIONS',
        firstEvaluation: { period: '2026-12', from: '2027-01-06' },
        rows: [],
        indicators: { mae: null, coverage80: null, bias: null, mase: null, periods: 0, degraded: false },
      }),
    );
    const text = strip(html);
    expect(text).toMatch(
      /Todavía no hay periodos evaluados\. El primero será dic\.? 2026, a partir del .*2027/,
    );
    expect(html).not.toContain('data-testid="accuracy-table"');
    expect(html).not.toContain('data-testid="accuracy-indicators"');
  });

  it('[TC-REPORTING-ACCURACY-007] sin ninguna corrida completada dice que no hay un pronóstico que evaluar', () => {
    const html = view(
      report({
        status: 'NO_EVALUATIONS',
        firstEvaluation: null,
        rows: [],
        indicators: { mae: null, coverage80: null, bias: null, mase: null, periods: 0, degraded: false },
      }),
    );
    expect(strip(html)).toContain('Todavía no hay un pronóstico que evaluar.');
    expect(strip(html)).not.toContain('El primero será');
  });

  it('[TC-REPORTING-ACCURACY-006] con la función deshabilitada explica que no está habilitada, sin cifras', () => {
    const html = view(
      report({
        status: 'DISABLED',
        rows: [],
        indicators: { mae: null, coverage80: null, bias: null, mase: null, periods: 0, degraded: false },
      }),
    );
    expect(strip(html)).toContain('Los pronósticos no están habilitados en esta instalación');
    expect(html).toContain('data-testid="accuracy-disabled"');
    expect(html).not.toContain('data-testid="accuracy-table"');
  });

  it('mientras se lee el reporte muestra un estado de carga accesible', () => {
    const html = view(undefined);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('role="status"');
  });

  it('con menos de 3 periodos evaluados las cifras se declaran orientativas', () => {
    const r = report({
      rows: [row('2026-11', '4512.40', '4350.00', '3980.00', '4790.00', '162.40')],
      indicators: {
        mae: bob('162.40'),
        coverage80: '100.00',
        bias: bob('-162.40'),
        mase: null,
        periods: 1,
        degraded: false,
      },
    });
    const text = strip(view(r));
    expect(text).toContain('Calculado sobre 1 periodo evaluado.');
    expect(text).toContain('Con menos de 3 periodos evaluados las cifras son orientativas.');
    expect(text).toContain('Error frente al método ingenuo (MASE): no disponible');
  });
});

const point = (period: string): ForecastPoint => ({
  period,
  periodStart: `${period}-01`,
  periodEnd: `${period}-28`,
  monthsAhead: 1,
  prediction: bob('4408.00'),
  interval80: { lower: bob('4038.00'), upper: bob('4788.00') },
  interval95: { lower: bob('3848.00'), upper: bob('5048.00') },
  baseline: { method: 'MEAN_LAST_N', n: 6, value: bob('4300.00') },
});

const series = (accuracy: ForecastSeries['accuracy']): ForecastSeries => ({
  scope: 'CATEGORY',
  scopeRef: '0198f0aa-0000-7000-8000-000000000002',
  name: 'Supermercado',
  readiness: 'MODEL',
  readinessReasons: [],
  historyFrom: '2025-01',
  historyTo: '2026-10',
  historyPeriods: 22,
  groupedCategoryIds: [],
  currency: 'BOB',
  model: { name: 'ETS_DAMPED', version: '1', selectedBy: 'BACKTEST', mase: '0.7200', baselineMase: '0.9000' },
  confidence: 'MEDIUM',
  accuracy,
  points: [point('2026-11')],
});

const forecasts = (s: ForecastSeries): LatestForecast => ({
  status: 'AVAILABLE',
  stale: false,
  lastAttempt: null,
  run: { id: 'r1', status: 'COMPLETED', completedAt: '2026-11-05T15:00:00.000Z', asOfPeriod: '2026-10' },
  reportingCurrency: 'BOB',
  generatedAt: '2026-11-05T15:00:00.000Z',
  series: [s],
  disclaimerKey: 'forecast.disclaimer',
  meta: { conversion: null },
});

const forecastsView = (s: ForecastSeries, over: Partial<ForecastsViewProps> = {}) =>
  renderToStaticMarkup(
    <ForecastsView
      latest={forecasts(s)}
      selection={{ horizon: 1, series: undefined }}
      selectedPeriod={undefined}
      known={{ items: [] }}
      f={ff}
      accuracyF={f}
      canRun={false}
      run="idle"
      onSelect={() => undefined}
      onSelectPeriod={() => undefined}
      onRun={() => undefined}
      href={href}
      {...over}
    />,
  );

describe('indicador de precisión en /pronosticos (add-forecast-accuracy, tarea 6.2)', () => {
  const accurate = {
    mae: bob('192.00'),
    coverage80: '75.00',
    bias: bob('63.00'),
    mase: '0.9100',
    periods: 4,
    degraded: false,
  };

  it('[TC-FORECAST-ACCURACY-007] muestra el error medio y la cobertura de la serie, con el enlace al reporte', () => {
    const html = forecastsView(series(accurate));
    const text = strip(html);
    expect(text).toContain('Me equivoco en promedio Bs 192,00');
    expect(text).toContain('El 75,00 % de los reales cayó dentro del rango probable del 80 %.');
    expect(html).toContain('data-testid="forecast-accuracy-card"');
    expect(html).toContain('href="/es/reportes/pronostico-vs-real"');
    expect(html).toContain('data-degraded="false"');
    expect(html).not.toContain('data-testid="accuracy-degraded"');
  });

  it('[TC-FORECAST-ACCURACY-007] tres periodos con error escalado alto indican pérdida de precisión con texto, sin notificación', () => {
    const html = forecastsView(series({ ...accurate, mase: '1.3500', degraded: true }));
    expect(html).toContain('data-testid="accuracy-degraded"');
    expect(html).toContain('data-degraded="true"');
    expect(strip(html)).toContain('La precisión de este pronóstico bajó');
    expect(html).toMatch(
      /data-testid="accuracy-degraded"[^>]*role="status"|role="status"[^>]*data-testid="accuracy-degraded"/,
    );
  });

  it('sin evaluaciones la serie no muestra el bloque de precisión', () => {
    expect(forecastsView(series(null))).not.toContain('data-testid="forecast-accuracy-card"');
    expect(forecastsView(series({ ...accurate, periods: 0, mae: null }))).not.toContain(
      'data-testid="forecast-accuracy-card"',
    );
  });

  it('sin el namespace de precisión la vista de pronósticos no cambia', () => {
    expect(forecastsView(series(accurate), { accuracyF: undefined })).not.toContain(
      'data-testid="forecast-accuracy-card"',
    );
  });
});
