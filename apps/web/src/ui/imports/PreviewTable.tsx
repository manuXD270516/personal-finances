import { memo, type ReactNode } from 'react';
import { formatMoney } from '../dashboard/format';
import { formatBusinessDate } from '../planning/logic';
import type { FormatContext } from '../dashboard/types';
import { Badge } from '../recurring/Badges';
import {
  badgeStyle,
  cellStyle,
  mutedStyle,
  numCellStyle,
  rowStyle,
  tableStyle,
  warningStyle,
  TableRegion,
} from '../common/ui';
import {
  CLASSIFICATION_PRESENTATION,
  allowedDecisions,
  candidateKindKey,
  canDecide,
  isTransferCandidate,
  issueKey,
  needsDecision,
} from './logic';
import type { ImportJobStatus, ImportPreviewCandidate, ImportPreviewRow, ImportRowDecision } from './types';

export const decisionButtonId = (rowId: string, decision: ImportRowDecision): string =>
  `import-decide-${rowId}-${decision}`;

/**
 * El movimiento existente que la fila duplicaría (fecha, monto, descripción y tipo: gasto, ingreso, transferencia o
 * conversión). Si es una pata de transferencia o conversión avisa de que puede ser un pago de tarjeta o una
 * transferencia propia. La descripción es texto del usuario/archivo: se muestra como texto.
 */
export function CandidateCard({ candidate, f }: { candidate: ImportPreviewCandidate; f: FormatContext }) {
  return (
    <div
      data-testid="import-candidate"
      data-kind={candidate.kind ?? undefined}
      style={{ display: 'grid', gap: 'var(--pf-space-1)' }}
    >
      <p style={{ margin: 0 }}>
        <strong>{f.t('candidate.title')}</strong>{' '}
        {candidate.date ? formatBusinessDate(candidate.date) : f.t('candidate.noDate')}
        {' · '}
        {candidate.amount ? formatMoney(candidate.amount, f.locale) : f.t('candidate.noAmount')}
        {' · '}
        {f.t(candidateKindKey(candidate.kind))}
      </p>
      {candidate.description ? <p style={{ ...mutedStyle, margin: 0 }}>{candidate.description}</p> : null}
      {isTransferCandidate(candidate) ? (
        <p style={{ ...warningStyle, margin: 0 }} data-testid="import-candidate-transfer">
          {f.t('candidate.transferWarning')}
        </p>
      ) : null}
    </div>
  );
}

/** Botones de decisión de una fila (`aria-pressed` marca la vigente). El foco se conserva: el botón no se desmonta. */
function DecisionButtons({
  row,
  f,
  busy,
  onDecide,
}: {
  row: ImportPreviewRow;
  f: FormatContext;
  busy: boolean;
  onDecide: (row: ImportPreviewRow, decision: ImportRowDecision) => void;
}) {
  const duplicate = row.classification === 'DUPLICATE_PROBABLE';
  return (
    <div role="group" aria-label={f.t('row.decideGroup', { line: row.lineNumber })} style={rowStyle}>
      {allowedDecisions(row).map((decision) => (
        <button
          key={decision}
          id={decisionButtonId(row.id, decision)}
          type="button"
          aria-pressed={row.decision === decision}
          disabled={busy}
          data-testid={`import-decide-${decision}`}
          aria-label={f.t(`row.decide.${duplicate ? 'dup' : 'new'}.${decision}Aria`, {
            line: row.lineNumber,
          })}
          onClick={() => onDecide(row, decision)}
        >
          {f.t(`row.decide.${duplicate ? 'dup' : 'new'}.${decision}`)}
        </button>
      ))}
    </div>
  );
}

function Issues({ row, f }: { row: ImportPreviewRow; f: FormatContext }) {
  if (row.issues.length === 0) return null;
  return (
    <ul style={{ margin: 0, paddingLeft: '1.25rem' }} data-testid="import-row-issues">
      {row.issues.map((issue) => (
        <li key={`${issue.code}-${issue.severity}`} data-severity={issue.severity}>
          {f.t(issueKey(issue.code))}
        </li>
      ))}
    </ul>
  );
}

/** Propiedades de una fila de la tabla: todas estables entre renders para que `memo` evite volver a dibujarla. */
export interface PreviewRowProps {
  readonly row: ImportPreviewRow;
  readonly f: FormatContext;
  readonly status: ImportJobStatus;
  readonly canEdit: boolean;
  /** `true` solo para la fila que se está guardando: decidir una fila no vuelve a dibujar las demás. */
  readonly busy: boolean;
  readonly onDecide: (row: ImportPreviewRow, decision: ImportRowDecision) => void;
  readonly renderExtras?: ((row: ImportPreviewRow) => ReactNode) | undefined;
}

/** Comparación de `memo`: igualdad superficial de las propiedades (la fila se compara por identidad). */
export function previewRowPropsEqual(a: PreviewRowProps, b: PreviewRowProps): boolean {
  return (
    a.row === b.row &&
    a.f === b.f &&
    a.status === b.status &&
    a.canEdit === b.canEdit &&
    a.busy === b.busy &&
    a.onDecide === b.onDecide &&
    a.renderExtras === b.renderExtras
  );
}

/** Propiedades de la fila `row` dentro de la tabla: solo `busy` depende de la fila ocupada (`busyRowId`). */
export function previewRowProps(
  row: ImportPreviewRow,
  shared: Omit<PreviewRowProps, 'row' | 'busy'>,
  busyRowId: string | undefined,
): PreviewRowProps {
  return { ...shared, row, busy: busyRowId === row.id };
}

/**
 * Una fila de la vista previa (más su fila de detalle). Memorizada (change refine-preview-interaction-cpu4, D524): con
 * 2 000 filas, decidir una vuelve a dibujar solo esa fila. Todo lo que muestra está en sus propiedades (la fila, el
 * formato, el estado del import, el permiso, si está ocupada y el detalle extra), así que no puede quedar con datos viejos.
 */
export const PreviewRow = memo(function PreviewRow({
  row,
  f,
  status,
  canEdit,
  busy,
  onDecide,
  renderExtras,
}: PreviewRowProps) {
  const extras = renderExtras ? renderExtras(row) : null;
  const detail =
    row.candidate !== null ||
    row.issues.length > 0 ||
    row.failure !== null ||
    (extras !== null && extras !== undefined);
  return (
    <>
      <tr
        data-testid="import-row"
        data-classification={row.classification}
        data-decision={row.decision ?? 'NONE'}
        data-line={row.lineNumber}
      >
        <th scope="row" style={cellStyle}>
          {row.date ? formatBusinessDate(row.date) : '—'}
        </th>
        <td style={cellStyle}>{row.lineNumber}</td>
        <td style={cellStyle} data-testid="import-row-description">
          {row.description ?? '—'}
        </td>
        <td style={numCellStyle}>
          {row.amount && row.direction ? (
            <>
              <span aria-hidden="true">{row.direction === 'OUT' ? '−' : '+'}</span>
              {formatMoney(row.amount, f.locale)}{' '}
              <span style={mutedStyle}>({f.t(`row.direction.${row.direction}`)})</span>
            </>
          ) : (
            '—'
          )}
        </td>
        <td style={cellStyle}>
          <Badge
            presentation={CLASSIFICATION_PRESENTATION[row.classification]}
            label={f.t(`classification.${row.classification}`)}
            status={row.classification}
            testId="import-row-class"
          />
        </td>
        <td style={cellStyle}>
          {needsDecision(row) ? (
            <span style={{ ...badgeStyle, color: 'var(--pf-fin-warning)' }} data-testid="import-row-pending">
              {f.t('row.pending')}
            </span>
          ) : row.decision ? (
            <span data-testid="import-row-decision">{f.t(`row.decisionState.${row.decision}`)}</span>
          ) : null}
          {canDecide(row, canEdit, status) ? (
            <DecisionButtons row={row} f={f} busy={busy} onDecide={onDecide} />
          ) : null}
        </td>
      </tr>
      {detail ? (
        <tr data-testid="import-row-detail" data-line={row.lineNumber}>
          <td style={cellStyle} />
          <td style={cellStyle} colSpan={5}>
            <div style={{ display: 'grid', gap: 'var(--pf-space-2)' }}>
              <Issues row={row} f={f} />
              {row.candidate && (row.candidates?.length ?? 0) === 0 ? (
                <CandidateCard candidate={row.candidate} f={f} />
              ) : null}
              {extras}
              {row.failure ? (
                <p role="note" style={{ margin: 0 }} data-testid="import-row-failure">
                  {f.t('row.failed', { reason: f.t(issueKey(row.failure.code)) })}
                </p>
              ) : null}
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}, previewRowPropsEqual);

/**
 * Tabla de la vista previa (docs/28 §4.7): línea, fecha, descripción, monto con su sentido (entrada o salida en
 * TEXTO), clasificación con texto + icono y, para quien escribe, las decisiones de la fila. Un posible duplicado
 * muestra su candidato y exige decisión. Toda celda del archivo se renderiza como texto.
 */
export function PreviewTable({
  rows,
  f,
  status,
  canEdit,
  busyRowId,
  onDecide,
  renderExtras,
}: {
  /** Detalle adicional por fila (pipeline de documentos): origen por campo, candidatos con puntaje, editor. */
  renderExtras?: ((row: ImportPreviewRow) => ReactNode) | undefined;
  rows: readonly ImportPreviewRow[];
  f: FormatContext;
  status: ImportJobStatus;
  canEdit: boolean;
  busyRowId?: string | undefined;
  onDecide: (row: ImportPreviewRow, decision: ImportRowDecision) => void;
}) {
  return (
    <TableRegion label={f.t('review.tableRegion')} tall>
      <table style={tableStyle} className="pf-table--idcol" data-testid="import-preview">
        <caption className="pf-sr-only">{f.t('review.tableCaption')}</caption>
        <thead>
          <tr>
            <th scope="col" style={cellStyle}>
              {f.t('row.date')}
            </th>
            <th scope="col" style={cellStyle}>
              {f.t('row.line')}
            </th>
            <th scope="col" style={cellStyle}>
              {f.t('row.description')}
            </th>
            <th scope="col" style={{ ...cellStyle, textAlign: 'right' }}>
              {f.t('row.amount')}
            </th>
            <th scope="col" style={cellStyle}>
              {f.t('row.status')}
            </th>
            <th scope="col" style={cellStyle}>
              {f.t('row.decision')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <PreviewRow
              key={row.id}
              {...previewRowProps(row, { f, status, canEdit, onDecide, renderExtras }, busyRowId)}
            />
          ))}
        </tbody>
      </table>
    </TableRegion>
  );
}
