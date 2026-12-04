import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { Client } from 'pg';
import { expectNoHorizontalScroll, go, newFinanceUser, todayLaPaz } from '../src/finance.js';
import { env } from '../src/helpers.js';

/**
 * Reporte 16 «Pronóstico vs real» por la UI (openspec add-forecast-accuracy, tarea 7.2; TC-REPORTING-ACCURACY-001, -002,
 * -003 y -005). El workspace es nuevo y sus 4 periodos evaluados se siembran con el superusuario del stack E2E: la
 * evaluación real exige corridas de meses anteriores y un reloj que el stack no controla (la evaluación está cubierta por
 * `forecast-accuracy.api.test.ts` con `FixedClock`). Datos ficticios. El OWNER abre el reporte desde el catálogo, lee la
 * tabla y los indicadores, exporta el CSV, abre el detalle de un periodo y revisa accesibilidad (axe) y vista móvil.
 */

/** Etiquetas `YYYY-MM` de los 4 últimos meses terminados (en America/La_Paz). */
function lastFinishedPeriods(count: number): string[] {
  const [y, m] = todayLaPaz().split('-').map(Number) as [number, number];
  const out: string[] = [];
  for (let i = count; i >= 1; i -= 1) {
    const idx = y * 12 + (m - 1) - i;
    out.push(`${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`);
  }
  return out;
}

/** [real, esperado, límite inferior del 80 %, límite superior del 80 %] por periodo; MAE 178.10 y cobertura 100 %. */
const FIGURES = [
  ['4100.00', '4200.00', '3800.00', '4600.00'],
  ['4700.00', '4300.00', '3900.00', '4700.00'],
  ['4300.00', '4350.00', '3950.00', '4750.00'],
  ['4512.40', '4350.00', '3980.00', '4790.00'],
] as const;

async function seedEvaluations(workspaceId: string): Promise<string[]> {
  const e = env();
  const client = new Client({
    host: e['PF_BIND_ADDR'] ?? '127.0.0.1',
    port: Number(e['PF_POSTGRES_PORT']),
    user: 'postgres',
    password: e['PF_DEV_PG_SUPERUSER_PASSWORD'],
    database: e['POSTGRES_DB'] ?? 'pfos',
  });
  await client.connect();
  try {
    const periods = lastFinishedPeriods(FIGURES.length);
    const run = randomUUID();
    for (const [i, period] of periods.entries()) {
      const [actual, prediction, lower, upper] = FIGURES[i]!;
      const naive = i === 0 ? null : FIGURES[i - 1]![0];
      await client.query(
        `INSERT INTO forecasting.forecast_evaluation
           (id, workspace_id, period, scope, scope_ref, currency, months_ahead, forecast_run_id, model_name, model_version,
            prediction, lower_80, upper_80, lower_95, upper_95, actual, naive_value, evaluated_at, first_evaluated_at)
         VALUES ($1, $2, $3, 'TOTAL_EXPENSE', NULL, 'BOB', 1, $4, 'ETS_DAMPED', '1',
                 $5, $6, $7, $6::numeric - 200, $7::numeric + 200, $8, $9, now(), now())`,
        [randomUUID(), workspaceId, period, run, prediction, lower, upper, actual, naive],
      );
    }
    return periods;
  } finally {
    await client.end();
  }
}

test.describe('Reporte 16 Pronóstico vs real (reporting/financial-reports)', () => {
  test('[TC-REPORTING-ACCURACY-005] [TC-REPORTING-ACCURACY-001] [TC-REPORTING-ACCURACY-002] [TC-REPORTING-ACCURACY-003] del catálogo al reporte con 4 periodos evaluados, exportación CSV, detalle del periodo, axe y móvil', async ({
    browser,
  }) => {
    test.setTimeout(300_000);
    const { context, page, workspaceId } = await newFinanceUser(browser, 'accuracy');
    const periods = await seedEvaluations(workspaceId);

    // El catálogo informa los 16 reportes disponibles y el 16 abre la vista.
    await go(page, '/reportes');
    await expect(page.getByTestId('catalog-entry')).toHaveCount(16);
    await expect(page.locator('[data-testid="catalog-entry"][data-status="AVAILABLE"]')).toHaveCount(16);
    const card = page.getByTestId('catalog-entry').filter({ hasText: 'Pronóstico vs real' });
    await card.getByRole('link', { name: 'Abrir reporte' }).click();
    await expect(page).toHaveURL(/\/reportes\/pronostico-vs-real/u);

    // Indicadores, gráfico con su tabla equivalente y una fila por periodo evaluado.
    await expect(page.getByTestId('accuracy-mae')).toContainText('Me equivoco en promedio Bs 178,10');
    await expect(page.getByTestId('accuracy-coverage')).toContainText('100,00 %');
    await expect(page.getByTestId('accuracy-row')).toHaveCount(periods.length);
    const lastRow = page.locator(`[data-testid="accuracy-row"][data-period="${periods.at(-1)}"]`);
    await expect(lastRow).toContainText('Bs 4.512,40');
    await expect(lastRow).toContainText('~Bs 4.350,00');
    await expect(lastRow).toContainText('+Bs 162,40');
    await expect(lastRow.locator('[data-inside]')).toHaveText('Sí');
    await expect(page.getByTestId('accuracy-chart').locator('svg title').first()).toBeAttached();

    // Exportación CSV: una fila por periodo con BOM, coma y punto decimal.
    const download = page.waitForEvent('download');
    await page.getByTestId('accuracy-export').click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^forecast-vs-actual-total-expense-1m\.csv$/u);
    const text = await readFile((await file.path())!, 'utf8');
    expect(text.startsWith('﻿')).toBe(true);
    const lines = text.slice(1).trim().split('\r\n');
    expect(lines).toHaveLength(periods.length + 1);
    expect(lines.at(-1)).toContain('4512.40');
    expect(lines.at(-1)).toContain('162.40');

    // Cambiar los periodos hacia adelante vuelve a leer el reporte (sin evaluaciones a 3 periodos).
    await page.getByTestId('accuracy-horizon-3').check();
    await expect(page).toHaveURL(/horizonte=3/u);
    await expect(page.getByTestId('accuracy-none')).toBeVisible();
    await expect(page.getByTestId('accuracy-table')).toHaveCount(0);
    await page.getByTestId('accuracy-horizon-1').check();
    await expect(page.getByTestId('accuracy-row')).toHaveCount(periods.length);

    // Detalle: el reporte de gastos por categoría del mes.
    await lastRow.getByTestId('accuracy-drill').click();
    await expect(page).toHaveURL(
      new RegExp(
        `/reportes/gastos-por-categoria\\?from=${periods.at(-1)}-01&to=${periods.at(-1)}-\\d{2}`,
        'u',
      ),
    );
    await expect(page.getByTestId('report-gastos-por-categoria')).toBeVisible();

    // Accesibilidad y móvil.
    await go(page, '/reportes/pronostico-vs-real');
    await expect(page.getByTestId('accuracy-row')).toHaveCount(periods.length);
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
    await page.setViewportSize({ width: 375, height: 812 });
    await expectNoHorizontalScroll(page);
    await context.close();
  });
});
