import { formatDecimal } from '../AuditHistory';
import type { FormatContext } from '../dashboard/types';
import { formatForecastMoney, formatSigned } from './logic';
import type { ForecastSeriesAccuracy } from './types';

/**
 * Indicadores de precisión de una serie (add-forecast-accuracy, D439 y D441): el error medio en la moneda y la cobertura
 * del 80 % van a la vista; el sesgo y el MASE, en el detalle. El aviso de pérdida de precisión lleva texto (no solo color)
 * y no notifica. Textos del namespace `ForecastAccuracy`; compartido por `/pronosticos` y el reporte 16.
 */
export function AccuracyIndicators({
  accuracy,
  f,
  testId = 'accuracy-indicators',
}: {
  readonly accuracy: ForecastSeriesAccuracy;
  readonly f: FormatContext;
  readonly testId?: string;
}) {
  const { locale } = f;
  const { mae, coverage80, bias, mase, periods, degraded } = accuracy;
  if (periods === 0 || !mae) return null;
  const biasZero = bias ? /^-?0*(\.0*)?$/.test(bias.amount) : true;
  return (
    <div className="pf-fc-indicators" data-testid={testId} data-degraded={degraded ? 'true' : 'false'}>
      <p className="pf-fc-headline-metric" data-testid="accuracy-mae">
        {f.t('indicators.mae', { amount: formatForecastMoney(mae, locale) })}
      </p>
      {coverage80 !== null ? (
        <p data-testid="accuracy-coverage">
          {f.t('indicators.coverage', { pct: formatDecimal(coverage80, locale) })}
        </p>
      ) : null}
      <p className="pf-fc-muted" data-testid="accuracy-periods">
        {f.t('indicators.periods', { count: periods })}
        {periods < 3 ? ` ${f.t('indicators.few')}` : ''}
      </p>
      {degraded ? (
        <p className="pf-fc-notice" role="status" data-testid="accuracy-degraded">
          {f.t('indicators.degraded')}
        </p>
      ) : null}
      <details className="pf-fc-more" data-testid="accuracy-more">
        <summary>{f.t('indicators.more')}</summary>
        {bias ? (
          <p data-testid="accuracy-bias">
            {f.t('indicators.bias', { amount: formatSigned(bias, locale) })}
            {biasZero
              ? ''
              : ` ${bias.amount.startsWith('-') ? f.t('indicators.biasUnder') : f.t('indicators.biasOver')}`}
          </p>
        ) : null}
        <p data-testid="accuracy-mase">
          {mase === null
            ? f.t('indicators.maseNone')
            : f.t('indicators.mase', { value: formatDecimal(mase, locale) })}
        </p>
      </details>
    </div>
  );
}
