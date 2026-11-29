import { expect, test, type Browser } from '@playwright/test';
import { api, bob, newFinanceUser, openAccount } from '../src/finance.js';
import { importSyntheticCsv, loadAllPreviewRows, syntheticStatement } from '../src/import-fixture.js';

/**
 * Resultado correcto de la vista previa del import con 2 000 filas tras las mejoras de respuesta del change
 * refine-preview-interaction-cpu4 (D524): decidir varias filas seguidas y filtrar sin mezclar resultados. Datos
 * sintéticos (ningún dato real). La medición de INP vive en `inp.spec.ts` (proyecto `inp`).
 */
const ROWS = 2000;

async function previewWithDuplicates(browser: Browser, csvPath: string) {
  const { page, W } = await newFinanceUser(browser, 'pvcpu');
  const bank = await openAccount(page, W, 'Banco BOB', 'BANK', 'BOB', '500000.00');
  const { rowAt } = syntheticStatement(ROWS);
  // Tres gastos manuales equivalentes a filas del extracto: posibles duplicados sobre los que decidir.
  for (const n of [5, 10, 15]) {
    const r = rowAt(n);
    const [d, m] = r.date.split('/');
    await api(page, 'POST', `${W}/transactions`, {
      kind: 'EXPENSE',
      transactionDate: `2026-${m}-${d}`,
      accountId: bank,
      amount: bob(r.amount.replace('-', '').replace(',', '.')),
      description: r.description,
    });
  }
  await importSyntheticCsv(page, bank, csvPath, ROWS);
  await loadAllPreviewRows(page);
  return page;
}

test('[TC-PLATFORM-PREVIEWCPU-004] decidir tres posibles duplicados seguidos, sin esperar, registra las tres y deja el foco en la tercera', async ({
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const page = await previewWithDuplicates(browser, testInfo.outputPath('extracto-decidir.csv'));
  const probable = page.locator('[data-testid="import-row"][data-classification="DUPLICATE_PROBABLE"]');
  await expect(probable).toHaveCount(3);
  // Uno tras otro, sin esperar la respuesta de la anterior.
  for (let i = 0; i < 3; i += 1) await probable.nth(i).getByRole('button').first().click();
  for (let i = 0; i < 3; i += 1)
    await expect(probable.nth(i)).not.toHaveAttribute('data-decision', 'NONE', { timeout: 30_000 });
  await expect(probable.nth(2).getByRole('button').first()).toBeFocused({ timeout: 30_000 });
  // Sin pendientes: la aprobación queda habilitada y no hubo conflicto de versión.
  await expect(page.getByTestId('import-approve')).toBeEnabled();
  await expect(page.locator('[data-testid="import-review"] [role="alert"]')).toHaveCount(0);
  await page.context().close();
});

test('[TC-PLATFORM-PREVIEWCPU-005] el filtro de filas nuevas se activa enseguida y la lista pasa entera del resultado anterior al nuevo', async ({
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const page = await previewWithDuplicates(browser, testInfo.outputPath('extracto-filtrar.csv'));
  const rows = page.getByTestId('import-row');
  const total = await rows.count();
  expect(total).toBe(ROWS);
  // La respuesta del filtro tarda: durante la espera el control debe verse activo y la lista, la anterior completa.
  await page.route(
    (url) => url.pathname.includes('/preview') && url.searchParams.get('classification') === 'NEW',
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      await route.continue();
    },
  );
  // Registra el número de filas de cada cuadro: solo pueden verse el total anterior o el del resultado nuevo.
  await page.evaluate(() => {
    const seen = new Set<number>();
    (window as unknown as { __pfRowCounts: Set<number> }).__pfRowCounts = seen;
    const tick = () => {
      if ((window as unknown as { __pfStop?: boolean }).__pfStop) return;
      seen.add(document.querySelectorAll('[data-testid="import-row"]').length);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const filter = page.getByTestId('import-filter-NEW');
  await filter.click();
  await expect(filter).toHaveAttribute('aria-pressed', 'true', { timeout: 1_000 });
  expect(await rows.count()).toBe(total);
  await expect.poll(() => rows.count(), { timeout: 30_000 }).toBeLessThan(total);
  // La respuesta del servidor es la primera página del resultado nuevo (50 filas): solo pudo verse ese número o el total anterior.
  const firstPage = await rows.count();
  expect(firstPage).toBeGreaterThan(0);
  await expect(page.locator('[data-testid="import-row"]:not([data-classification="NEW"])')).toHaveCount(0);
  const seen = await page.evaluate(() =>
    [...(window as unknown as { __pfRowCounts: Set<number> }).__pfRowCounts].sort((a, b) => a - b),
  );
  expect(seen.every((n) => n === total || n === firstPage)).toBe(true);
  await page.evaluate(() => {
    (window as unknown as { __pfStop?: boolean }).__pfStop = true;
  });
  // Las mismas filas nuevas de siempre: 2 000 menos los 3 posibles duplicados (el conteo del propio filtro).
  await expect(filter).toContainText(String(ROWS - 3));
  await expect(page.getByTestId('import-load-more')).toBeVisible();
  await page.context().close();
});
