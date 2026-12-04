import { TableRegion } from '../common/ui';
import { formatInstant, formatLocalDate } from '../dashboard/format';
import type { FormatContext } from '../dashboard/types';
import { AccuracyIndicators } from './AccuracyIndicators';
import { ACCURACY_HORIZONS, drillHref, type AccuracyHorizon, type AccuracySelection } from './accuracy-logic';
import { ForecastVsActualChart } from './ForecastVsActualChart';
import './forecasts.css';
import { formatForecastMoney, formatPeriod, formatSigned } from './logic';
import type { ForecastVsActualReport } from './types';

export interface ForecastVsActualViewProps {
  /** `undefined` mientras se lee el reporte. */
  readonly report: ForecastVsActualReport | undefined;
  readonly selection: AccuracySelection;
  readonly options: readonly { readonly key: string; readonly label: string }[];
  /** Textos del namespace `ForecastAccuracy` y formato del workspace. */
  readonly f: FormatContext;
  readonly onSelect: (next: { horizon?: AccuracyHorizon; series?: string }) => void;
  readonly href: (path: string) => string;
  /** Ruta absoluta de la exportación CSV (la sirve la API con auditoría). */
  readonly exportHref: string;
  readonly backHref: string;
}

function Controls({
  selection,
  options,
  f,
  onSelect,
}: Pick<ForecastVsActualViewProps, 'selection' | 'options' | 'f' | 'onSelect'>) {
  const current = options.find((o) => o.key === selection.series) ?? options[0];
  return (
    <div className="pf-fc-controls" data-testid="accuracy-controls">
      <div style={{ display: 'grid', gap: 'var(--pf-space-1)' }}>
        <label htmlFor="accuracy-series">{f.t('controls.series')}</label>
        <select
          id="accuracy-series"
          data-testid="accuracy-series"
          value={current?.key ?? ''}
          onChange={(e) => onSelect({ series: e.target.value })}
        >
          {options.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <fieldset>
        <legend>{f.t('controls.horizon')}</legend>
        {ACCURACY_HORIZONS.map((n) => (
          <label key={n} className="pf-fc-choice">
            <input
              type="radio"
              name="accuracy-horizon"
              data-testid={`accuracy-horizon-${n}`}
              checked={selection.horizon === n}
              onChange={() => onSelect({ horizon: n })}
            />
            {f.t('controls.periods', { n })}
          </label>
        ))}
      </fieldset>
    </div>
  );
}

/**
 * Reporte 16 «Pronóstico vs real» (`/reportes/pronostico-vs-real`; add-forecast-accuracy, FR-REPORTING-008 y 010):
 * indicadores, gráfico con tabla equivalente, exportación CSV y detalle del periodo. Presentacional: los datos los lee la
 * página. Sin función de pronóstico o sin periodos evaluados explica el motivo y no muestra cifras.
 */
export function ForecastVsActualView(props: ForecastVsActualViewProps) {
  const { report, selection, options, f, onSelect, href, exportHref, backHref } = props;
  const { locale, timeZone } = f;
  const current = options.find((o) => o.key === selection.series) ?? options[0];
  const name = current?.label ?? '';
  return (
    <div className="pf-fc" data-testid="accuracy-root">
      <header className="pf-fc-header">
        <h1>{f.t('title')}</h1>
        <p className="pf-fc-muted">{f.t('subtitle')}</p>
        <p>
          <a href={backHref}>{f.t('back')}</a>
        </p>
      </header>

      <Controls selection={selection} options={options} f={f} onSelect={onSelect} />

      {report === undefined ? (
        <p role="status" aria-busy="true" data-testid="accuracy-loading">
          {f.t('loading')}
        </p>
      ) : null}

      {report?.status === 'DISABLED' ? (
        <p className="pf-fc-card" role="status" data-testid="accuracy-disabled">
          {f.t('status.disabled')}
        </p>
      ) : null}

      {report?.status === 'NO_EVALUATIONS' ? (
        <p className="pf-fc-card" role="status" data-testid="accuracy-none">
          {report.firstEvaluation
            ? f.t('status.first', {
                period: formatPeriod(report.firstEvaluation.period, locale),
                date: formatLocalDate(report.firstEvaluation.from, locale),
              })
            : f.t('status.noForecast')}
        </p>
      ) : null}

      {report?.status === 'AVAILABLE' ? (
        <>
          <section className="pf-fc-card" aria-labelledby="accuracy-ind-title">
            <h2 id="accuracy-ind-title">{f.t('indicators.title', { name })}</h2>
            <AccuracyIndicators accuracy={report.indicators} f={f} />
          </section>

          <section className="pf-fc-card" aria-labelledby="accuracy-chart-title">
            <h2 id="accuracy-chart-title">{f.t('chart.heading')}</h2>
            <ForecastVsActualChart
              id="accuracy-chart"
              rows={report.rows}
              locale={locale}
              labels={{
                title: f.t('chart.title', { name }),
                description: f.t('chart.description'),
                actual: f.t('chart.actual'),
                expected: f.t('chart.expected'),
                band: f.t('chart.band'),
              }}
            />
            <TableRegion label={f.t('table.caption', { name })}>
              <table className="pf-fc-table" data-testid="accuracy-table">
                <caption>{f.t('table.caption', { name })}</caption>
                <thead>
                  <tr>
                    <th scope="col">{f.t('table.period')}</th>
                    <th scope="col" data-num>
                      {f.t('table.actual')}
                    </th>
                    <th scope="col" data-num>
                      {f.t('table.expected')}
                    </th>
                    <th scope="col" data-num>
                      {f.t('table.range')}
                    </th>
                    <th scope="col" data-num>
                      {f.t('table.error')}
                    </th>
                    <th scope="col">{f.t('table.inside')}</th>
                    <th scope="col">{f.t('table.detail')}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((r) => (
                    <tr key={r.period} data-testid="accuracy-row" data-period={r.period}>
                      <th scope="row">{formatPeriod(r.period, locale)}</th>
                      <td data-num>{formatForecastMoney(r.actual, locale)}</td>
                      <td data-num>~{formatForecastMoney(r.prediction, locale)}</td>
                      <td data-num>
                        {formatForecastMoney(r.interval80.lower, locale)} –{' '}
                        {formatForecastMoney(r.interval80.upper, locale)}
                      </td>
                      <td data-num>{formatSigned(r.error, locale)}</td>
                      <td data-inside={r.inInterval80 ? 'true' : 'false'}>
                        {r.inInterval80 ? f.t('table.yes') : f.t('table.no')}
                      </td>
                      <td>
                        <a
                          href={drillHref(href, report.scope, report.scopeRef, r.period)}
                          data-testid="accuracy-drill"
                        >
                          {f.t('table.open', { period: formatPeriod(r.period, locale) })}
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableRegion>
            <p className="pf-fc-muted" data-testid="accuracy-generated">
              {f.t('generated', { at: formatInstant(report.meta.generatedAt, locale, timeZone) })}
            </p>
            <p>
              <a className="pf-fc-button" href={exportHref} download data-testid="accuracy-export">
                {f.t('export')}
              </a>
            </p>
          </section>
        </>
      ) : null}

      <footer className="pf-fc-footer">
        <p>{f.t('disclaimer')}</p>
      </footer>
    </div>
  );
}
