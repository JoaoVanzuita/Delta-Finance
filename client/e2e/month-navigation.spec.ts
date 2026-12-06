import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { seedDb } from '../screenshots/db'
import { installMockApi } from '../screenshots/mockApi'

const destinations = [
  ['Transações', '/transactions'],
  ['Planejamento', '/budgets'],
  ['Contas e cartões', '/accounts'],
  ['Início', '/dashboard'],
] as const

for (const width of [375, 1280]) {
  test(`conserva o mês nos destinos mensais a ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 })
    await installMockApi(page)
    await page.goto('/dashboard?month=2024-02&accountId=acc-1')
    for (const [label, path] of destinations) {
      const nav = page.getByRole('navigation', { name: 'Navegação principal' })
      const link = nav.getByRole('link', { name: label })
      await expect(link).toHaveAttribute('href', `${path}?month=2024-02`)
      await link.click()
      await expect(page).toHaveURL(new RegExp(`${path}\\?month=2024-02$`))
      await expect(link).toHaveAttribute('aria-current', 'page')
      if (path !== '/accounts') {
        await expect(
          page.getByRole('button', { name: /Escolher mês, fevereiro de 2024/ }),
        ).toBeVisible()
      }
    }
    await page.reload()
    await expect(
      page.getByRole('button', { name: /Escolher mês, fevereiro de 2024/ }),
    ).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(/\/accounts\?month=2024-02$/)
    await page.goForward()
    await expect(page).toHaveURL(/\/dashboard\?month=2024-02$/)
    const secondTab = await context.newPage()
    await installMockApi(secondTab)
    await secondTab.goto(page.url())
    await expect(
      secondTab.getByRole('button', { name: /Escolher mês, fevereiro de 2024/ }),
    ).toBeVisible()
  })
}

test('a lista abre o cartão no mês selecionado e preserva a URL', async ({ page }) => {
  await installMockApi(page)
  await page.goto('/accounts?month=2026-11')

  const card = page.getByRole('article').filter({ hasText: 'Cartão Alfa' })
  const openCard = card.getByRole('link', { name: 'Abrir cartão' })
  await expect(openCard).toHaveAttribute('href', '/cards/acc-card?month=2026-11')
  await openCard.click()

  await expect(page).toHaveURL(/\/cards\/acc-card\?month=2026-11$/)
  await expect(page.getByRole('button', { name: /Escolher mês, novembro de 2026/ })).toBeVisible()
  await expect(page.getByText(/ciclos vencem neste mês/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Cartão Alfa' })).toBeVisible()
})

test('preserva limite parcial legado, trata detalhe indisponível e expiração', async ({ page }) => {
  await installMockApi(page)
  const list = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return (
      url.pathname === '/api/v1/transactions' &&
      url.searchParams.get('to') === '2026-10-24' &&
      !url.searchParams.has('from')
    )
  })
  await page.goto('/transactions?to=2026-10-24&transactionId=outro-titular')
  await list
  await expect(page.getByText('Lançamento indisponível', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Planejamento' })).toHaveAttribute(
    'href',
    '/budgets?month=2026-10',
  )

  await page.route(/\/api\/v1\/transactions\?/, (route) =>
    route.fulfill({
      status: 401,
      json: { status: 401, title: 'Sessão expirada', code: 'UNAUTHORIZED' },
    }),
  )
  await page.goto('/transactions?month=2026-10')
  await expect(page).toHaveURL(/\/login/)
})

for (const width of [320, 375, 768, 1280]) {
  for (const theme of ['light', 'dark'] as const) {
    test(`controle mensal a ${width}px, tema ${theme}, com máscara`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.emulateMedia({ colorScheme: theme })
      const db = seedDb()
      await page.addInitScript((userId) => {
        for (const namespace of [userId, `user:${userId}`, 'guest']) {
          localStorage.setItem(`delta.dashboard.visibility.${namespace}`, 'true')
        }
      }, db.user.id)
      await installMockApi(page, db)
      for (const name of ['dashboard', 'transactions', 'budgets', 'recurring']) {
        await page.goto(`/${name}?month=2026-10`)
        const group = page.getByRole('group', { name: 'Mês de referência' })
        const trigger = group.getByRole('button', { name: /Escolher mês, outubro de 2026/ })
        await expect(trigger).toBeVisible()
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
        for (const button of await group.getByRole('button').all()) {
          const box = await button.boundingBox()
          expect(box?.width).toBeGreaterThanOrEqual(44)
          expect(box?.height).toBeGreaterThanOrEqual(44)
        }
        const box = await group.boundingBox()
        expect((box?.x ?? 0) + (box?.width ?? width)).toBeLessThanOrEqual(width)
        await group.screenshot({
          path: `../specs/013-mes-como-unidade/evidence/capturas/${name}-${width}-${theme}.png`,
          animations: 'disabled',
        })
        await trigger.focus()
        await page.keyboard.press('Enter')
        const dialog = page.getByRole('dialog', { name: 'Escolher mês' })
        await expect(dialog.getByLabel('Mês', { exact: true })).toBeFocused()
        const result = await new AxeBuilder({ page: page as never })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze()
        expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([])
        await page.keyboard.press('Escape')
        await expect(trigger).toBeFocused()
        await page.keyboard.press('Enter')
        await page.keyboard.press('ArrowUp')
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(/month=2026-09/)
        await expect(
          group.getByRole('button', { name: /Escolher mês, setembro de 2026/ }),
        ).toBeFocused()
        await group.getByRole('button', { name: 'Mês anterior' }).click()
        await expect(page).toHaveURL(/month=2026-08/)
      }
    })
  }
}

test('mantém o mês visível durante atualização, erro e retorno tardio', async ({ page }) => {
  await installMockApi(page)
  let finishOctober!: () => void
  const october = new Promise<void>((resolve) => {
    finishOctober = resolve
  })
  await page.route(/\/api\/v1\/transactions\?/, async (route) => {
    const month = new URL(route.request().url()).searchParams.get('from')?.slice(0, 7)
    if (month === '2026-10') {
      await october
      return route.fallback()
    }
    if (month === '2026-12') {
      return route.fulfill({
        status: 503,
        json: {
          type: 'about:blank',
          title: 'Falha de leitura',
          status: 503,
          detail: 'Leitura temporariamente indisponível.',
        },
      })
    }
    return route.fulfill({ json: { items: [], total: 0, hasMore: false } })
  })
  await page.goto('/transactions?month=2026-10')
  await expect(page.getByText('Carregando transações…', { exact: true })).toBeAttached()
  await page.getByRole('button', { name: 'Próximo mês' }).click()
  const empty = page.getByRole('heading', { name: 'Nenhuma transação neste mês' })
  await expect(empty).toBeVisible()
  const late = page.waitForResponse(
    (response) =>
      response.url().includes('from=2026-10-01') &&
      new URL(response.url()).pathname === '/api/v1/transactions',
  )
  finishOctober()
  await late
  await expect(empty).toBeVisible()
  await page.getByRole('button', { name: 'Próximo mês' }).click()
  await expect(page.getByRole('button', { name: /Escolher mês, dezembro de 2026/ })).toBeVisible()
  await expect(page.getByText('Leitura temporariamente indisponível.')).toBeVisible()
})
