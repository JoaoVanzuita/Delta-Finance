import { expect, test, type Page } from '@playwright/test'

import { AUDIT_ROUTES } from './auditRoutes'
import { installMockApi } from '../screenshots/mockApi'

const VIEWPORTS = [
  { label: 'desktop 1280', width: 1280, height: 900 },
  { label: 'desktop 1440', width: 1440, height: 900 },
  { label: 'tablet 768', width: 768, height: 1024 },
  { label: 'mobile 360', width: 360, height: 800 },
  { label: 'mobile 390', width: 390, height: 844 },
] as const

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const root = document.documentElement
    return {
      scrollWidth: root.scrollWidth,
      clientWidth: root.clientWidth,
      offenders: Array.from(document.querySelectorAll<HTMLElement>('body *'))
        .filter(
          (element) =>
            element.getBoundingClientRect().right - document.documentElement.clientWidth > 1,
        )
        .slice(0, 5)
        .map((element) => `${element.tagName.toLowerCase()}.${element.className}`),
    }
  })
  expect(
    overflow.scrollWidth,
    `${page.url()} — elementos: ${overflow.offenders.join(', ')}`,
  ).toBeLessThanOrEqual(overflow.clientWidth + 1)
}

for (const viewport of VIEWPORTS) {
  test(`todas as rotas sem overflow em ${viewport.label}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })

    for (const route of AUDIT_ROUTES) {
      await installMockApi(page, undefined, { authenticated: route.authenticated })
      await page.goto(route.path)
      await page.waitForLoadState('networkidle')

      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      await expectNoHorizontalOverflow(page)
    }
  })
}

test('alvos de toque principais têm ao menos 44 px em 360 e 390', async ({ page }) => {
  test.setTimeout(120_000)
  for (const viewport of VIEWPORTS.filter((item) => item.width <= 390)) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })

    for (const route of AUDIT_ROUTES) {
      await installMockApi(page, undefined, { authenticated: route.authenticated })
      await page.goto(route.path)
      await page.waitForLoadState('networkidle')

      const smallTargets = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>('main button, nav a'))
          .filter((element) => element.offsetParent !== null)
          .map((element) => {
            const rect = element.getBoundingClientRect()
            return {
              label:
                element.getAttribute('aria-label') ||
                element.textContent?.trim().replace(/\s+/g, ' ').slice(0, 60) ||
                element.tagName.toLowerCase(),
              width: Math.round(rect.width),
              height: Math.round(rect.height),
            }
          })
          .filter((target) => target.width < 44 || target.height < 44),
      )

      expect(smallTargets, `${route.path} em ${viewport.width}px`).toEqual([])
    }
  }
})

test('US1–4 sem overflow no reflow a 320 CSS px', async ({ page }) => {
  const routes = ['/accounts/acc-bank', '/cards/acc-card', '/invoices/inv-open']
  for (const route of routes) {
    await page.setViewportSize({ width: 320, height: 720 })
    await installMockApi(page)
    await page.goto(route)
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expectNoHorizontalOverflow(page)
  }
})

test('US1–4 sem overflow com zoom de 200%', async ({ page }) => {
  const routes = ['/accounts/acc-bank', '/cards/acc-card', '/invoices/inv-open']
  for (const route of routes) {
    await page.setViewportSize({ width: 1280, height: 900 })
    await installMockApi(page)
    await page.goto(route)
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => {
      document.documentElement.style.zoom = '200%'
    })
    await page.waitForTimeout(100)
    await expectNoHorizontalOverflow(page)
  }
})

test('links de ação das superfícies F05 têm ao menos 44 px em 360 e 390', async ({ page }) => {
  test.setTimeout(120_000)
  const routes = [
    '/accounts',
    '/accounts/acc-bank',
    '/accounts/acc-cash',
    '/cards',
    '/cards/acc-card',
    '/cards/acc-card/invoices',
    '/invoices/inv-open',
    '/invoices/inv-paid',
  ]
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 800 })
    for (const route of routes) {
      await installMockApi(page)
      await page.goto(route)
      await page.waitForLoadState('networkidle')

      const small = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>('main a'))
          .filter((element) => element.offsetParent !== null)
          .map((element) => {
            const rect = element.getBoundingClientRect()
            return {
              label:
                element.getAttribute('aria-label') ||
                element.textContent?.trim().replace(/\s+/g, ' ').slice(0, 60) ||
                'link',
              width: Math.round(rect.width),
              height: Math.round(rect.height),
            }
          })
          .filter((target) => target.width < 44 || target.height < 44),
      )
      expect(small, `${route} em ${width}px`).toEqual([])
    }
  }
})

test('controles de nova tentativa têm 44 px em falha de consulta', async ({ page }) => {
  test.setTimeout(120_000)
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 800 })
    await installMockApi(page)
    await page.route('**/api/v1/accounts/acc-bank', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/problem+json',
        body: JSON.stringify({ code: 'INTERNAL_ERROR', detail: 'Falha simulada.' }),
      }),
    )
    await page.goto('/accounts/acc-bank')
    await page.waitForLoadState('networkidle')

    const retry = page.getByRole('button', { name: 'Tentar novamente' }).first()
    await expect(retry).toBeVisible()
    const box = await retry.boundingBox()
    expect(Math.round(box?.width ?? 0)).toBeGreaterThanOrEqual(44)
    expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44)
    await page.unroute('**/api/v1/accounts/acc-bank')
  }
})

test('diálogo de pagamento permanece rolável e alcançável em 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await installMockApi(page)
  await page.goto('/invoices/inv-open')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Registrar pagamento' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Registrar pagamento' })).toBeVisible()
  for (const name of ['Cancelar', 'Registrar pagamento']) {
    const box = await dialog.getByRole('button', { name }).boundingBox()
    expect(Math.round(box?.width ?? 0)).toBeGreaterThanOrEqual(44)
    expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44)
  }
  await expectNoHorizontalOverflow(page)
})

test('reconciliação com nomes e motivo longos não cria overflow de 320 a 1280', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const longName = 'C'.repeat(176)
  const longDescription = 'D'.repeat(390)
  const longReason = 'R'.repeat(420)
  const longMatch = {
    id: 'match-long',
    kind: 'TRANSFER',
    debitTransactionId: 'tx-transfer-saida',
    creditTransactionId: 'tx-transfer-entrada',
    debit: {
      id: 'tx-transfer-saida',
      description: longDescription,
      accountId: 'acc-bank',
      accountName: longName,
      postedOn: '2026-10-14',
      amount: '-1000.00',
      currency: 'BRL',
      status: 'POSTED',
    },
    credit: {
      id: 'tx-transfer-entrada',
      description: longDescription,
      accountId: 'acc-cash',
      accountName: longName,
      postedOn: '2026-10-14',
      amount: '1000.00',
      currency: 'BRL',
      status: 'POSTED',
    },
    differenceAmount: '0.00',
    differenceDays: 0,
    score: 100,
    status: 'PENDING',
    reason: longReason,
    criteriaVersion: 'v1',
  }

  for (const width of [320, 360, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await installMockApi(page)
    await page.route('**/api/v1/internal-matches*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [longMatch], hasMore: false }),
      }),
    )
    await page.goto('/reconciliation')
    await page.waitForLoadState('networkidle')

    await expect(
      page.getByRole('heading', { level: 1, name: 'Confirmar transferências' }),
    ).toHaveCount(1)
    await expectNoHorizontalOverflow(page)

    const outside = await page.evaluate(() => {
      const limit = document.documentElement.clientWidth
      return Array.from(document.querySelectorAll<HTMLElement>('main button, main a'))
        .filter((element) => element.offsetParent !== null)
        .map((element) => ({
          label: element.textContent?.trim().slice(0, 40),
          right: element.getBoundingClientRect().right,
        }))
        .filter((action) => action.right > limit + 1)
    })
    expect(outside, `ações fora da tela em ${width}px`).toEqual([])
    await page.unroute('**/api/v1/internal-matches*')
  }
})

test('barra inferior em 320 px e transição 767/768 acompanha a rota', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await installMockApi(page)
  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')

  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(nav).toBeVisible()
  await expect(nav.getByRole('link')).toHaveCount(5)
  await nav.getByRole('link', { name: 'Investimentos', exact: true }).click()
  await expect(page).toHaveURL(/\/investments$/)
  await expect(nav.getByRole('link', { name: 'Investimentos', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expectNoHorizontalOverflow(page)

  await page.setViewportSize({ width: 767, height: 900 })
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible()
  await expect(
    page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link'),
  ).toHaveCount(5)

  await page.setViewportSize({ width: 768, height: 900 })
  const sidebar = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(sidebar).toBeVisible()
  await expect(sidebar.getByRole('link', { name: 'Investimentos', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
})
