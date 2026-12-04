import { formatDecimal } from '../AuditHistory';
import { highestAmount, lowestAmount, ratioBetween } from '../reports/logic';
import { formatPeriod } from './logic';
import type { ForecastVsActualRow } from './types';

/**
 * Gráfico SVG propio del reporte 16 (D368: sin dependencias nuevas; mismo patrón que `ForecastChart`): el real (línea
 * continua con rombos), el esperado (línea con círculos) y la banda del 80 % (área con borde de trazos). El significado
 * nunca depende solo del color: cada serie tiene su forma y la leyenda la nombra; la tabla equivalente la pinta la vista
 * (NFR-USAB-105). La geometría usa enteros exactos (`ratioBetween`); las cifras salen de los strings decimales.
 */

const W = 640;
const G = { left: 84, right: 16, top: 16, bottom: 34, height: 260 } as const;

export interface ForecastVsActualChartLabels {
  readonly title: string;
  readonly description: string;
  readonly actual: string;
  readonly expected: string;
  readonly band: string;
}

export function ForecastVsActualChart(props: {
  readonly id: string;
  readonly rows: readonly ForecastVsActualRow[];
  readonly locale: string;
  readonly labels: ForecastVsActualChartLabels;
}) {
  const { rows, locale, labels, id } = props;
  const { left, right, top, bottom, height } = G;
  const plotW = W - left - right;
  const plotH = height - top - bottom;
  const values = rows.flatMap((r) => [
    r.interval80.lower.amount,
    r.interval80.upper.amount,
    r.prediction.amount,
    r.actual.amount,
  ]);
  const max = highestAmount(values);
  const min = lowestAmount(values);
  const n = rows.length;
  const xAt = (i: number) => left + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const yAt = (v: string) => top + (1 - ratioBetween(v, min, max)) * plotH;
  const path = (pts: readonly { x: number; y: number }[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const upper = rows.map((r, i) => ({ x: xAt(i), y: yAt(r.interval80.upper.amount) }));
  const lower = rows.map((r, i) => ({ x: xAt(i), y: yAt(r.interval80.lower.amount) })).reverse();
  const bandPath = n > 0 ? `${path(upper)} L${path(lower).slice(1)} Z` : '';
  const expectedPath = path(rows.map((r, i) => ({ x: xAt(i), y: yAt(r.prediction.amount) })));
  const actualPath = path(rows.map((r, i) => ({ x: xAt(i), y: yAt(r.actual.amount) })));
  const ticks = [max, min];
  return (
    <figure className="pf-fcc-figure" data-testid="accuracy-chart">
      <svg
        className="pf-fcc-svg"
        viewBox={`0 0 ${W} ${height}`}
        role="img"
        aria-labelledby={`${id}-t ${id}-d`}
      >
        <title id={`${id}-t`}>{labels.title}</title>
        <desc id={`${id}-d`}>{labels.description}</desc>
        {ticks.map((tick, i) => (
          <g key={i}>
            <line className="pf-fcc-grid" x1={left} x2={W - right} y1={yAt(tick)} y2={yAt(tick)} />
            <text className="pf-fcc-tick" x={left - 6} y={yAt(tick) + 4} textAnchor="end">
              {formatDecimal(tick, locale)}
            </text>
          </g>
        ))}
        <line className="pf-fcc-axis" x1={left} x2={left} y1={top} y2={top + plotH} />
        {n > 0 ? <path className="pf-fcc-band" d={bandPath} data-testid="accuracy-band" /> : null}
        {n > 0 ? <path className="pf-fcc-line" d={expectedPath} data-testid="accuracy-expected" /> : null}
        {n > 0 ? <path className="pf-fcc-actual" d={actualPath} data-testid="accuracy-actual" /> : null}
        {rows.map((r, i) => (
          <circle
            key={`e-${r.period}`}
            className="pf-fcc-dot"
            cx={xAt(i)}
            cy={yAt(r.prediction.amount)}
            r="4"
          >
            <title>{`${formatPeriod(r.period, locale)} · ${labels.expected}: ${formatDecimal(r.prediction.amount, locale)}`}</title>
          </circle>
        ))}
        {rows.map((r, i) => {
          const x = xAt(i);
          const y = yAt(r.actual.amount);
          return (
            <path
              key={`a-${r.period}`}
              className="pf-fcc-actual-dot"
              d={`M${x} ${y - 5} L${x + 5} ${y} L${x} ${y + 5} L${x - 5} ${y} Z`}
            >
              <title>{`${formatPeriod(r.period, locale)} · ${labels.actual}: ${formatDecimal(r.actual.amount, locale)}`}</title>
            </path>
          );
        })}
        {rows.map((r, i) => (
          <text key={r.period} className="pf-fcc-tick" x={xAt(i)} y={height - 12} textAnchor="middle">
            {r.period.slice(2)}
          </text>
        ))}
      </svg>
      <ul className="pf-fcc-legend">
        <li>
          <span className="pf-fcc-swatch" data-kind="actual" aria-hidden="true" />
          {labels.actual}
        </li>
        <li>
          <span className="pf-fcc-swatch" data-kind="expected" aria-hidden="true" />
          {labels.expected}
        </li>
        <li>
          <span className="pf-fcc-swatch" aria-hidden="true" />
          {labels.band}
        </li>
      </ul>
    </figure>
  );
}
