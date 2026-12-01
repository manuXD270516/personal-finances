import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  api,
  bob,
  expectNoHorizontalScroll,
  go,
  newFinanceUser,
  openAccount,
  todayLaPaz,
  userCategories,
} from '../src/finance.js';
import { W1, W2, appUrl, bff, newUserPage } from '../src/helpers.js';

/**
 * Navegación móvil (change refine-mobile-navigation, lote L4 de docs/78; platform/web-interface): barra inferior de cinco
 * destinos, cajón «Más» con los grupos de D525, barra lateral agrupada, alto dinámico y áreas seguras, barra oculta al
 * escribir, barra superior de una fila con el selector de workspace en el cajón (D526), menú de usuario con `popover` y
 * transiciones de la capa superior. Los anchos son los del viewport con el texto a 16 px (breakpoints en em).
 * Playwright no simula el teclado virtual ni el área segura de un teléfono: eso se verifica a mano (tarea 7.6).
 */

const bottomBar = (page: Page) => page.getByTestId('bottom-bar');
const drawer = (page: Page) => page.getByRole('dialog', { name: 'Más secciones' });
const more = (page: Page) => page.getByTestId('bottom-more');

async function openDrawer(page: Page) {
  await more(page).click();
  await expect(drawer(page)).toBeVisible();
}

async function seriousViolations(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
    }));
}

/** Nombres accesibles de los destinos de la barra inferior, en orden del DOM. */
async function destinationNames(page: Page): Promise<string[]> {
  return bottomBar(page)
    .locator('a, button')
    .evaluateAll((els) =>
      els.map((el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim()),
    );
}

test.describe('Navegación móvil: barra inferior, cajón «Más» y marco (platform/web-interface)', () => {
  test('[TC-PLATFORM-MOBNAV-001] a 360 px el EDITOR ve los cinco destinos con Plan como sección actual, en es, en y pt', async ({
    browser,
  }, testInfo) => {
    const { context, page } = await newUserPage(browser, 'editor');
    await page.setViewportSize({ width: 360, height: 800 });
    const locales = [
      { prefix: '', names: ['Inicio', 'Transacciones', 'Registrar', 'Plan', 'Más'] },
      { prefix: '/en', names: ['Home', 'Transactions', 'Record', 'Plan', 'More'] },
      { prefix: '/pt', names: ['Início', 'Transações', 'Registrar', 'Plano', 'Mais'] },
    ];
    for (const { prefix, names } of locales) {
      await go(page, `${prefix}/planificacion/presupuestos`);
      await expect(bottomBar(page)).toBeVisible();
      // El «＋» es decorativo (aria-hidden): el nombre y el texto visible de «Registrar» son solo la palabra.
      const texts = await bottomBar(page).locator('.pf-bottombar-label').allTextContents();
      expect(texts).toEqual(names);
      await expect(bottomBar(page).locator('[aria-current="page"]')).toHaveCount(1);
      await expect(bottomBar(page).locator('a[aria-current="page"]')).toHaveText(names[3]!);
      const boxes = await bottomBar(page)
        .locator('a, button')
        .evaluateAll((els) =>
          els.map((el) => {
            const r = el.getBoundingClientRect();
            const label = el.querySelector('.pf-bottombar-label');
            return { w: r.width, h: r.height, clipped: !!label && label.scrollWidth > label.clientWidth };
          }),
        );
      for (const b of boxes) {
        expect(b.w).toBeGreaterThanOrEqual(44);
        expect(b.h).toBeGreaterThanOrEqual(44);
        expect(b.clipped).toBe(false);
      }
      await expectNoHorizontalScroll(page);
      await page.screenshot({
        path: testInfo.outputPath(`barra-inferior-360${prefix.replace('/', '-') || '-es'}.png`),
      });
    }
    // A 320 px, el ancho mínimo, la página no se desplaza a lo ancho.
    await page.setViewportSize({ width: 320, height: 700 });
    await go(page, '/planificacion/presupuestos');
    await expectNoHorizontalScroll(page);
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-002] a 360 px el VIEWER no ve «＋ Registrar»', async ({ browser }) => {
    const { context, page } = await newUserPage(browser, 'viewer');
    await page.setViewportSize({ width: 360, height: 800 });
    await go(page, '/transacciones');
    expect(await destinationNames(page)).toEqual(['Inicio', 'Transacciones', 'Plan', 'Más']);
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-003] a 768 y 1280 px no hay barra inferior y la navegación está en la barra lateral', async ({
    browser,
  }) => {
    const { context, page } = await newUserPage(browser, 'owner');
    for (const width of [768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await go(page, '/');
      await expect(bottomBar(page)).toBeHidden();
      await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
    }
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-004] «＋ Registrar» de la barra inferior abre el alta con el foco en el monto', async ({
    browser,
  }) => {
    const { context, page } = await newUserPage(browser, 'editor');
    await page.setViewportSize({ width: 360, height: 800 });
    await go(page, '/');
    await bottomBar(page).getByRole('link', { name: 'Registrar', exact: true }).click();
    await expect(page).toHaveURL(/\/transacciones\/nueva/);
    await expect(page.getByTestId('transaction-form').locator('input[name="amount"]')).toBeFocused();
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-005] con Reportes abierto, «Más» muestra la marca de sección actual y la nombra', async ({
    browser,
  }) => {
    const { context, page } = await newUserPage(browser, 'owner');
    await page.setViewportSize({ width: 360, height: 800 });
    await go(page, '/reportes');
    await expect(more(page)).toHaveClass(/is-current/);
    await expect(more(page)).toHaveAccessibleName(/Reportes/);
    await expect(bottomBar(page).locator('a[aria-current="page"]')).toHaveCount(0);
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-006] el cajón «Más» abre modal, con los grupos de D525 y sin violaciones de axe', async ({
    browser,
  }, testInfo) => {
    const { context, page } = await newUserPage(browser, 'owner');
    await page.setViewportSize({ width: 360, height: 800 });
    await go(page, '/');
    await openDrawer(page);
    expect(await drawer(page).evaluate((el) => el.matches(':modal'))).toBe(true);
    const headings = await drawer(page).getByRole('heading', { level: 2 }).allTextContents();
    expect(headings).toEqual([
      'Más secciones',
      'Día a día',
      'Planificar',
      'Analizar',
      'Organizar',
      'Ajustes',
    ]);
    // D525: Flujo de caja en Planificar, Gastos atípicos en Analizar y Clasificación en Organizar.
    const groupOfLink = (name: string) =>
      drawer(page)
        .getByRole('region')
        .filter({ has: page.getByRole('link', { name, exact: true }) })
        .getByRole('heading')
        .textContent();
    expect(await groupOfLink('Flujo de caja')).toBe('Planificar');
    expect(await groupOfLink('Gastos atípicos')).toBe('Analizar');
    expect(await groupOfLink('Clasificación')).toBe('Organizar');
    await expect(drawer(page).getByRole('link', { name: 'Inicio', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    for (let i = 0; i < 30; i += 1) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(() => !!document.activeElement?.closest('dialog.pf-drawer'));
      expect(inside, `Tab ${i + 1}`).toBe(true);
    }
    expect(await seriousViolations(page)).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath('cajon-mas-360.png') });
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-007] Escape cierra el cajón y devuelve el foco a «Más»', async ({ browser }) => {
    const { context, page } = await newUserPage(browser, 'owner');
    await page.setViewportSize({ width: 360, height: 800 });
    await go(page, '/');
    await openDrawer(page);
    await page.keyboard.press('Escape');
    await expect(drawer(page)).toBeHidden();
    await expect(more(page)).toBeFocused();
    // «Cerrar» y el toque en el fondo también lo cierran.
    await openDrawer(page);
    await drawer(page).getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(drawer(page)).toBeHidden();
    await expect(more(page)).toBeFocused();
    await openDrawer(page);
    await page.mouse.click(180, 20);
    await expect(drawer(page)).toBeHidden();
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-008] elegir Reportes en el cajón abre Reportes y el cajón queda cerrado', async ({
    browser,
  }) => {
    const { context, page } = await newUserPage(browser, 'owner');
    await page.setViewportSize({ width: 360, height: 800 });
    await go(page, '/');
    await openDrawer(page);
    await drawer(page).getByRole('link', { name: 'Reportes', exact: true }).click();
    await expect(page).toHaveURL(/\/reportes$/);
    await expect(page.getByTestId('ready')).toBeAttached();
    await expect(drawer(page)).toBeHidden();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-009] a 1280 px la barra lateral muestra los grupos con sus secciones', async ({
    browser,
  }, testInfo) => {
    const { context, page } = await newUserPage(browser, 'owner');
    await page.setViewportSize({ width: 1280, height: 800 });
    await go(page, '/');
    const nav = page.getByRole('navigation', { name: 'Navegación principal' });
    expect(await nav.getByRole('heading', { level: 2 }).allTextContents()).toEqual([
      'Día a día',
      'Planificar',
      'Analizar',
      'Organizar',
      'Ajustes',
    ]);
    const under = async (group: string) =>
      nav
        .getByRole('region', { name: group, exact: true })
        .getByRole('link')
        .evaluateAll((els) => els.map((el) => el.textContent?.trim()));
    expect(await under('Día a día')).toContain('Transacciones');
    expect(await under('Planificar')).toContain('Flujo de caja');
    expect(await under('Analizar')).toEqual(expect.arrayContaining(['Reportes', 'Gastos atípicos']));
    expect(await under('Organizar')).toContain('Clasificación');
    await page.screenshot({ path: testInfo.outputPath('barra-lateral-1280.png') });
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-010] a 360 × 640 el foco nunca queda tapado por la barra inferior', async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const { context, page, W } = await newFinanceUser(browser, 'mnav-foco');
    const bank = await openAccount(page, W, 'Banco BOB', 'BANK', 'BOB', '5000.00');
    const [food] = await userCategories(page, W, 'EXPENSE');
    for (let i = 1; i <= 22; i += 1) {
      await api(page, 'POST', `${W}/transactions`, {
        kind: 'EXPENSE',
        transactionDate: todayLaPaz(),
        accountId: bank,
        amount: bob(`${10 + i}.00`),
        description: `Gasto ${i}`,
        splits: [{ amount: bob(`${10 + i}.00`), categoryId: food!.id }],
      });
    }
    await page.setViewportSize({ width: 360, height: 640 });
    await go(page, '/transacciones');
    await expect(page.getByTestId('transaction-row').first()).toBeVisible();
    let checked = 0;
    for (let i = 0; i < 150; i += 1) {
      await page.keyboard.press('Tab');
      const hidden = await page.evaluate(() => {
        const el = document.activeElement;
        const bar = document.querySelector('.pf-bottombar');
        if (!el || el === document.body || !bar || bar.contains(el)) return null;
        if (el.closest('.pf-topbar, .pf-skip')) return null;
        // Con un campo enfocado la barra se oculta (TC-013): no puede tapar nada.
        if (getComputedStyle(bar).display === 'none') return null;
        const barTop = bar.getBoundingClientRect().top;
        const r = el.getBoundingClientRect();
        return r.bottom > barTop + 0.5
          ? `${el.tagName} ${el.textContent?.slice(0, 30)} bottom=${r.bottom} bar=${barTop}`
          : false;
      });
      if (hidden === null) continue;
      checked += 1;
      expect(hidden).toBe(false);
    }
    expect(checked).toBeGreaterThan(20);
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-011] al pasar el alto visible de 640 a 720 px el marco se ajusta', async ({
    browser,
  }) => {
    const { context, page } = await newUserPage(browser, 'owner');
    await page.setViewportSize({ width: 360, height: 640 });
    await go(page, '/');
    const measure = () =>
      page.evaluate(() => {
        const shell = document.querySelector('.pf-shell')!.getBoundingClientRect();
        const bar = document.querySelector('.pf-bottombar')!.getBoundingClientRect();
        return { inner: window.innerHeight, shell: shell.height, barBottom: bar.bottom };
      });
    const before = await measure();
    expect(before.shell).toBeGreaterThanOrEqual(before.inner);
    await page.setViewportSize({ width: 360, height: 720 });
    await expect.poll(async () => (await measure()).inner).toBe(720);
    const after = await measure();
    expect(after.shell).toBeGreaterThanOrEqual(720);
    expect(after.barBottom).toBe(720);
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-012] el HTML crudo declara viewport-fit=cover', async ({ browser }) => {
    const { context, page } = await newUserPage(browser, 'owner');
    const res = await page.request.get(`${appUrl()}/`);
    expect(res.ok()).toBe(true);
    expect(await res.text()).toMatch(/<meta name="viewport"[^>]*viewport-fit=cover/);
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-013] la barra inferior se oculta con la búsqueda enfocada y vuelve al salir', async ({
    browser,
  }) => {
    const { context, page } = await newUserPage(browser, 'owner');
    await page.setViewportSize({ width: 360, height: 800 });
    await go(page, '/transacciones');
    await expect(bottomBar(page)).toBeVisible();
    await page.getByRole('search').getByLabel('Buscar', { exact: true }).focus();
    await expect(bottomBar(page)).toBeHidden();
    // Tab hasta un enlace: ahí la barra vuelve a mostrarse.
    for (let i = 0; i < 60; i += 1) {
      await page.keyboard.press('Tab');
      if (await page.evaluate(() => document.activeElement?.tagName === 'A')) break;
    }
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('A');
    await expect(bottomBar(page)).toBeVisible();
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-014] el alta de transacción no muestra la barra inferior', async ({
    browser,
  }) => {
    const { context, page } = await newUserPage(browser, 'editor');
    await page.setViewportSize({ width: 360, height: 800 });
    await go(page, '/transacciones/nueva');
    await expect(page.getByTestId('transaction-form')).toBeVisible();
    await expect(bottomBar(page)).toHaveCount(0);
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-015] a 360 px la barra superior ocupa una fila y no muestra el selector de workspace', async ({
    browser,
  }) => {
    const { context, page } = await newUserPage(browser, 'owner');
    await page.setViewportSize({ width: 360, height: 800 });
    await go(page, '/');
    const heights = await page.evaluate(() => {
      const bar = document.querySelector('.pf-topbar')!.getBoundingClientRect().height;
      const token = parseFloat(getComputedStyle(document.documentElement).fontSize) * 3.5;
      return { bar, token };
    });
    expect(heights.bar).toBeCloseTo(heights.token, 0);
    await expect(page.locator('.pf-topbar').getByTestId('workspace-selector')).toBeHidden();
    await expectNoHorizontalScroll(page);
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-016] a 360 px el OWNER cambia a "W2 Other Demo" desde «Más»', async ({
    browser,
  }, testInfo) => {
    const { context, page } = await newUserPage(browser, 'owner');
    await page.setViewportSize({ width: 360, height: 800 });
    await go(page, '/');
    await openDrawer(page);
    const selector = drawer(page).getByTestId('workspace-selector');
    await expect(selector).toBeVisible();
    await expect(selector.locator('option:checked')).toHaveText('W1 Personal Demo');
    await selector.selectOption(W2);
    await expect(selector).toHaveValue(W2);
    await expect(selector.locator('option:checked')).toHaveText('W2 Other Demo');
    await expect(drawer(page).getByTestId('active-role')).toHaveText('Tu rol: Propietario');
    await page.screenshot({ path: testInfo.outputPath('cajon-workspace-360.png') });
    // La sesión pasó a W2: el BFF lo informa y la página recarga sus datos.
    const session = await bff(page, 'GET', '/api/bff/session');
    expect(JSON.stringify(session.body)).toContain(W2);
    expect(JSON.stringify(session.body)).not.toContain(`"activeWorkspaceId":"${W1}"`);
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-017] Escape cierra el menú de usuario y devuelve el foco a su botón', async ({
    browser,
  }) => {
    const { context, page } = await newUserPage(browser, 'owner');
    await page.setViewportSize({ width: 1280, height: 800 });
    await go(page, '/');
    const toggle = page.getByTestId('user-menu');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('logout')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('logout')).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-018] un clic fuera cierra el menú de usuario', async ({ browser }) => {
    const { context, page } = await newUserPage(browser, 'owner');
    await page.setViewportSize({ width: 1280, height: 800 });
    await go(page, '/');
    const toggle = page.getByTestId('user-menu');
    await toggle.click();
    await expect(page.getByTestId('logout')).toBeVisible();
    await page.getByRole('main').click({ position: { x: 20, y: 200 } });
    await expect(page.getByTestId('logout')).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-019] sin preferencia de movimiento el cajón entra con una transición corta', async ({
    browser,
  }) => {
    const { context, page } = await newUserPage(browser, 'owner');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 360, height: 800 });
    await go(page, '/');
    await openDrawer(page);
    const t = await drawer(page).evaluate((el) => {
      const s = getComputedStyle(el);
      return { property: s.transitionProperty, duration: s.transitionDuration };
    });
    expect(t.property).toContain('opacity');
    expect(t.property).toContain('transform');
    const seconds = t.duration.split(',').map((d) => parseFloat(d));
    expect(Math.max(...seconds)).toBeLessThanOrEqual(0.2);
    expect(Math.max(...seconds)).toBeGreaterThan(0);
    await context.close();
  });

  test('[TC-PLATFORM-MOBNAV-020] con movimiento reducido el cajón aparece sin desplazarse', async ({
    browser,
  }) => {
    const { context, page } = await newUserPage(browser, 'owner');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 360, height: 800 });
    await go(page, '/');
    await openDrawer(page);
    const property = await drawer(page).evaluate((el) => getComputedStyle(el).transitionProperty);
    expect(property).not.toContain('transform');
    await page.keyboard.press('Escape');
    await expect(drawer(page)).toBeHidden();
    await openDrawer(page);
    await context.close();
  });
});
