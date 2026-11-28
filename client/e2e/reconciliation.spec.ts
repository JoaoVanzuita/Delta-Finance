import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'alice.reconciliacao',
  createdAt: '2026-10-22T12:00:00Z',
}

const LONG_ACCOUNT = 'C'.repeat(176)
const LONG_DESCRIPTION = 'D'.repeat(390)
const LONG_REASON = 'R'.repeat(420)

const MATCH = {
  id: 'match-1',
  kind: 'TRANSFER',
  debitTransactionId: 'tx-debit',
  creditTransactionId: 'tx-credit',
  debit: {
    id: 'tx-debit',
    description: 'Transferência enviada',
    accountId: 'acc-a',
    accountName: 'Conta A',
    postedOn: '2026-10-15',
    amount: '-1500.00',
    currency: 'BRL',
    status: 'POSTED',
  },
  credit: {
    id: 'tx-credit',
    description: 'Transferência recebida',
    accountId: 'acc-b',
    accountName: 'Conta B',
    postedOn: '2026-10-16',
    amount: '1500.00',
    currency: 'BRL',
    status: 'POSTED',
  },
  differenceAmount: '0.00',
  differenceDays: 1,
  score: 96,
  status: 'PENDING',
  reason: 'Valor dentro da tolerância; contas distintas.',
  criteriaVersion: 'v2',
}

const LONG_MATCH = {
  ...MATCH,
  id: 'match-long',
  debit: {
    ...MATCH.debit,
    accountName: LONG_ACCOUNT,
    description: LONG_DESCRIPTION,
  },
  credit: {
    ...MATCH.credit,
    accountName: LONG_ACCOUNT,
    description: LONG_DESCRIPTION,
  },
  reason: LONG_REASON,
}

async function installStub(page: Page, match = MATCH) {
  await page
    .context()
    .addCookies([{ name: 'XSRF-TOKEN', value: 'csrf-token', domain: '127.0.0.1', path: '/' }])
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/api/v1', '')
    const method = route.request().method()
    if (path === '/auth/csrf') return route.fulfill({ status: 204 })
    if (path === '/auth/me') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(USER),
      })
    }
    if (path === '/internal-matches' && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [match], hasMore: false }),
      })
    }
    if (path === '/internal-matches/match-1/confirm' && method === 'POST') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...match, status: 'CONFIRMED' }),
      })
    }
    if (path === '/internal-matches/match-1/reject' && method === 'POST') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...match, status: 'REJECTED' }),
      })
    }
    if (path === '/transactions/tx-debit') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...match.debit, source: 'MANUAL', type: 'DEBIT' }),
      })
    }
    if (path === '/transactions/tx-credit') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...match.credit, source: 'MANUAL', type: 'CREDIT' }),
      })
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"items":[]}' })
  })
}

test('fila usa o tipo como título e mostra cada lado uma vez', async ({ page }) => {
  await installStub(page)
  await page.goto('/reconciliation')
  await page.waitForLoadState('networkidle')

  await expect(
    page.getByRole('heading', { level: 2, name: 'Transferência entre contas' }),
  ).toBeVisible()
  await expect(page.getByText('Saída', { exact: true })).toHaveCount(1)
  await expect(page.getByText('Entrada', { exact: true })).toHaveCount(1)
  await expect(page.getByText('Conta A', { exact: true })).toHaveCount(1)
  await expect(page.getByText('Conta B', { exact: true })).toHaveCount(1)
  await expect(page.getByText(/Diferença/)).toBeVisible()
  await expect(page.getByText(/Saída de R\$/)).toHaveCount(0)

  const disclosure = page.getByText('Por que sugerimos?').first()
  const disclosureDetails = disclosure.locator('xpath=ancestor::details')
  await expect(disclosureDetails).toHaveJSProperty('open', false)
  await disclosure.click()
  await expect(disclosureDetails).toHaveJSProperty('open', true)
  await expect(page.getByText(/Valor dentro da tolerância/)).toBeVisible()

  await page
    .getByRole('button', { name: /Confirmar/ })
    .first()
    .click()
  await expect(page.getByText(/confirmad/i).first()).toBeVisible({ timeout: 5_000 })
})

test('textos longos não criam rolagem e mantêm as ações acessíveis em 320/360/768/1280', async ({
  page,
}) => {
  test.setTimeout(120_000)
  for (const width of [320, 360, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await installStub(page, LONG_MATCH)
    await page.goto('/reconciliation')
    await page.waitForLoadState('networkidle')

    const layout = await page.evaluate(() => {
      const root = document.documentElement
      const actions = Array.from(document.querySelectorAll<HTMLElement>('main button, main a'))
        .filter((element) => element.offsetParent !== null)
        .map((element) => {
          const rect = element.getBoundingClientRect()
          return { label: element.textContent?.trim().slice(0, 40), right: rect.right }
        })
      return {
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
        outside: actions.filter((action) => action.right > root.clientWidth + 1),
      }
    })

    expect(layout.scrollWidth, `documento em ${width}px`).toBeLessThanOrEqual(
      layout.clientWidth + 1,
    )
    expect(layout.outside, `ações fora da tela em ${width}px`).toEqual([])
    await expect(page.getByText(LONG_DESCRIPTION).first()).toBeVisible()
    const disclosure = page.getByText('Por que sugerimos?').first()
    const disclosureDetails = disclosure.locator('xpath=ancestor::details')
    await expect(disclosureDetails).toHaveJSProperty('open', false)
    await disclosure.click()
    await expect(disclosureDetails).toHaveJSProperty('open', true)
    await expect(page.getByText(LONG_REASON)).toBeVisible()
  }
})

test('abre os dois detalhes, preserva descrição integral e devolve o foco', async ({ page }) => {
  await installStub(page, LONG_MATCH)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/reconciliation')
  await page.waitForLoadState('networkidle')

  const triggers = page.getByRole('button', { name: /Abrir transação:/ })
  await expect(triggers).toHaveCount(2)

  for (let index = 0; index < 2; index += 1) {
    const trigger = triggers.nth(index)
    await trigger.click()
    const drawer = page.getByRole('dialog')
    await expect(drawer.getByRole('heading', { name: 'Detalhes da transação' })).toBeVisible()
    await expect(drawer.getByText(LONG_DESCRIPTION)).toBeVisible()
    await drawer.getByText('Por que esta sugestão?').click()
    await expect(drawer.getByText(LONG_REASON)).toBeVisible()
    await expect(drawer.getByText(/1 dia entre os movimentos/)).toBeVisible()

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(trigger).toBeFocused()
  }
})

test('reconciliação com textos longos segue sem overflow no zoom de 200%', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await installStub(page, LONG_MATCH)
  await page.goto('/reconciliation')
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => {
    document.documentElement.style.zoom = '200%'
  })
  await page.waitForTimeout(100)

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(1)
})

test('estado de reconciliação mantém acessibilidade', async ({ page }) => {
  await installStub(page)
  await page.goto('/reconciliation')
  await page.waitForLoadState('networkidle')
  const audit = await new AxeBuilder({ page: page as never })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(audit.violations, JSON.stringify(audit.violations, null, 2)).toEqual([])
})
