import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { AUDIT_ROUTES } from './auditRoutes'
import { installMockApi } from './mocks/mockApi'
import { seedDb } from './mocks/db'

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']
const THEMES = ['light', 'dark'] as const

/**
 * Auditoria axe da aplicação completa, incluindo detalhes dinâmicos.
 *
 * Usa o banco fictício de screenshots para que faturas, cartões, investimentos e
 * contas tenham dados reais de teste em vez de páginas vazias. Cada rota é
 * verificada no tema claro e no escuro, com exatamente um `h1`.
 */
for (const route of AUDIT_ROUTES) {
  test(`axe e hierarquia em ${route.name} (claro e escuro)`, async ({ page }) => {
    await installMockApi(page, undefined, { authenticated: route.authenticated })
    await page.goto(route.path)
    await page.waitForLoadState('networkidle')

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('main')).toBeVisible()

    const light = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
    expect(light.violations, JSON.stringify(light.violations, null, 2)).toEqual([])

    await page.emulateMedia({ colorScheme: 'dark' })
    await page.reload()
    await page.waitForLoadState('networkidle')

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const dark = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
    expect(dark.violations, JSON.stringify(dark.violations, null, 2)).toEqual([])
  })
}

for (const width of [320, 375, 768, 1280]) {
  for (const theme of THEMES) {
    test(`lançamento rápido mantém axe e foco em ${width}px (${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 })
      await page.emulateMedia({ colorScheme: theme })
      const db = seedDb()
      await page.addInitScript((userId) => {
        for (const namespace of [userId, `user:${userId}`, 'guest']) {
          localStorage.setItem(`delta.dashboard.visibility.${namespace}`, 'true')
        }
      }, db.user.id)
      await installMockApi(page, db)
      await page.goto('/dashboard')
      await page.waitForLoadState('networkidle')

      if (width < 768) {
        await expect(page.getByText('R$ ••••').first()).toBeVisible()
      }
      const trigger = page.getByRole('button', {
        name: width < 768 ? 'Novo lançamento' : 'Novo',
        exact: true,
      })
      await trigger.focus()
      await page.keyboard.press('Enter')
      const dialog = page.getByRole('dialog', { name: 'Novo lançamento' })
      await expect(dialog).toBeVisible()
      expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(
        true,
      )

      const audit = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
      expect(audit.violations, JSON.stringify(audit.violations, null, 2)).toEqual([])

      await page.keyboard.press('Escape')
      await expect(dialog).toBeHidden()
      await expect(trigger).toBeFocused()
      expect(page.url()).not.toContain('12,50')
    })
  }
}

for (const theme of THEMES) {
  test(`estados interativos mantêm acessibilidade (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    await installMockApi(page)

    await page.goto('/dashboard')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await page.getByRole('button', { name: 'Ver análise' }).click()
    const analysis = page.getByRole('dialog', { name: 'Análise do período' })
    await analysis.getByRole('tab', { name: 'Despesas' }).click()
    await analysis.getByRole('button', { name: 'Feira' }).first().click()
    await page.getByText('Categoria: Feira').waitFor({ timeout: 5_000 })
    const drawer = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
    expect(drawer.violations, JSON.stringify(drawer.violations, null, 2)).toEqual([])

    await page.goto('/invoices/inv-open')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Adicionar item' }).click()
    await page.getByRole('dialog').waitFor({ timeout: 5_000 })
    const dialog = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
    expect(dialog.violations, JSON.stringify(dialog.violations, null, 2)).toEqual([])

    await page.goto('/transactions')
    await page.waitForLoadState('networkidle')
    await page
      .getByRole('button', { name: /Ações de/ })
      .first()
      .click()
    await page.getByRole('dialog', { name: /Ações de/ }).waitFor({ timeout: 5_000 })
    const menu = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
    expect(menu.violations, JSON.stringify(menu.violations, null, 2)).toEqual([])
  })

  test(`diálogo de pagamento mantém axe, foco inicial, erro e retorno ao acionador (${theme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme })
    await installMockApi(page)
    await page.goto('/invoices/inv-open')
    await page.waitForLoadState('networkidle')

    const trigger = page.getByRole('button', { name: 'Registrar pagamento' })
    await trigger.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel('Conta de pagamento')).toBeFocused()

    const initial = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
    expect(initial.violations, JSON.stringify(initial.violations, null, 2)).toEqual([])

    for (let index = 0; index < 8; index += 1) {
      await page.keyboard.press('Tab')
      const contained = await dialog.evaluate((node) => node.contains(document.activeElement))
      expect(contained).toBe(true)
    }

    await dialog.getByRole('button', { name: 'Registrar pagamento' }).click()
    await expect(dialog.getByRole('alert')).toBeVisible()
    await expect(dialog.getByLabel('Conta de pagamento')).toHaveAttribute('aria-invalid', 'true')
    await expect(dialog.getByLabel('Conta de pagamento')).toHaveAttribute(
      'aria-describedby',
      'invoice-payment-account-error',
    )
    const invalid = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
    expect(invalid.violations, JSON.stringify(invalid.violations, null, 2)).toEqual([])

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
  })

  test(`divergência da Bill mantém axe sem ação de conciliação (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    await installMockApi(page)
    await page.goto('/invoices/inv-open')
    await page.waitForLoadState('networkidle')

    await expect(page.getByText('Divergente')).toBeVisible()
    // A conciliação manual deixou de existir; a divergência é só um aviso auditável.
    await expect(page.getByRole('button', { name: 'Conciliar fatura' })).toHaveCount(0)
    await expect(page.getByText('Soma das compras difere do banco')).toBeVisible()

    const audit = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
    expect(audit.violations, JSON.stringify(audit.violations, null, 2)).toEqual([])
  })

  test(`pagamento anuncia o restante relido ao concluir (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    await installMockApi(page)
    await page.goto('/invoices/inv-open')
    await page.waitForLoadState('networkidle')

    await page.getByRole('button', { name: 'Registrar pagamento' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Conta de pagamento').selectOption('acc-bank')
    await dialog.getByLabel('Valor (R$)').fill('10,00')
    await dialog.getByRole('button', { name: 'Registrar pagamento' }).click()

    await expect(dialog).toBeHidden()
    const status = page.getByRole('status').filter({ hasText: 'Pagamento registrado' })
    await expect(status).toBeVisible()
    await expect(status).toContainText('Restante: R$ 210,00')
    // O anúncio usa o mesmo restante relido que o resumo autoritativo da fatura.
    await expect(page.getByText('R$ 210,00').first()).toBeVisible()
    const audit = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
    expect(audit.violations, JSON.stringify(audit.violations, null, 2)).toEqual([])
  })

  test(`sessão expirada durante o registro leva ao login com aviso (${theme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme })
    await installMockApi(page)
    await page.goto('/invoices/inv-open')
    await page.waitForLoadState('networkidle')

    await page.getByRole('button', { name: 'Registrar pagamento' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Conta de pagamento').selectOption('acc-bank')
    await dialog.getByLabel('Valor (R$)').fill('10,00')

    await page.route('**/api/v1/invoices/inv-open/payments', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          type: 'urn:delta-finance:error:unauthenticated',
          title: 'Unauthorized',
          status: 401,
          detail: 'Autenticação necessária.',
          code: 'UNAUTHENTICATED',
        }),
      }),
    )
    await dialog.getByRole('button', { name: 'Registrar pagamento' }).click()

    await expect(page).toHaveURL(/\/login$/)
    await expect(
      page.getByText('Sua sessão expirou. Entre novamente para continuar de onde parou.'),
    ).toBeVisible()
    await expect(dialog).toBeHidden()
  })

  test(`conflito de pagamento mantém o diálogo, associa o erro e não cria baixa (${theme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme })
    await installMockApi(page)
    await page.goto('/invoices/inv-open')
    await page.waitForLoadState('networkidle')

    await page.getByRole('button', { name: 'Registrar pagamento' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Conta de pagamento').selectOption('acc-bank')
    await dialog.getByLabel('Valor (R$)').fill('10,00')

    await page.route('**/api/v1/invoices/inv-open/payments', (route) =>
      route.fulfill({
        status: 409,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          type: 'urn:delta-finance:error:conflict',
          title: 'Conflict',
          status: 409,
          detail: 'A conta informada não está disponível para este pagamento.',
          code: 'ACCOUNT_UNAVAILABLE',
        }),
      }),
    )

    await dialog.getByRole('button', { name: 'Registrar pagamento' }).click()
    await expect(dialog.getByRole('alert')).toContainText(
      'A conta informada não está disponível para este pagamento.',
    )
    await expect(dialog.getByLabel('Valor (R$)')).not.toBeDisabled()
    const conflict = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
    expect(conflict.violations, JSON.stringify(conflict.violations, null, 2)).toEqual([])

    await page.unroute('**/api/v1/invoices/inv-open/payments')
    await dialog.getByRole('button', { name: 'Registrar pagamento' }).click()
    await expect(dialog).toBeHidden()
    await expect(
      page.getByRole('status').filter({ hasText: 'Pagamento registrado' }),
    ).toContainText('Restante: R$ 210,00')
  })

  test(`expansão de parcelas por teclado mantém foco e axe (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    await installMockApi(page)
    await page.goto('/cards/acc-card?month=2026-11&invoiceId=inv-open')
    await page.waitForLoadState('networkidle')

    const summary = page.locator('summary').filter({ hasText: 'Parcelas futuras' })
    await summary.focus()
    await page.keyboard.press('Enter')

    const details = page.locator('details').filter({ hasText: 'Parcelas futuras' })
    await expect(details).toHaveAttribute('open', '')
    await expect(summary).toBeFocused()
    const audit = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
    expect(audit.violations, JSON.stringify(audit.violations, null, 2)).toEqual([])
  })

  test(`navegação da SPA move o foco para o conteúdo em conta, cartão e fatura (${theme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme })
    await installMockApi(page)
    await page.goto('/accounts')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)

    const trigger = page
      .getByRole('article')
      .filter({ hasText: 'Conta Corrente' })
      .getByRole('link', { name: 'Ver detalhes' })
    await trigger.focus()
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(/\/accounts\/acc-bank/)
    await expect(page.locator('#conteudo')).toBeFocused()
    await expect(page.getByRole('heading', { level: 1, name: 'Conta Corrente' })).toBeVisible()

    // O próximo Tab parte do conteúdo, não do topo da página.
    await page.keyboard.press('Tab')
    await expect(page.locator('#conteudo')).not.toBeFocused()

    // A mesma sessão de documento segue a navegação real de cartão e fatura.
    const wealth = page
      .getByRole('navigation', { name: 'Navegação principal' })
      .getByRole('link', { name: 'Patrimônio', exact: true })
    await wealth.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/wealth(\?|$)/)
    const accounts = page.getByRole('link', { name: 'Contas e cartões', exact: true })
    await accounts.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/accounts(\?|$)/)
    await expect(page.locator('#conteudo')).toBeFocused()
    await expect(page.getByRole('heading', { level: 1, name: 'Contas e cartões' })).toBeVisible()

    const card = page
      .getByRole('article')
      .filter({ hasText: 'Cartão Alfa' })
      .getByRole('link', { name: 'Abrir cartão' })
    await card.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/cards\/acc-card\?month=/)
    await expect(page.locator('#conteudo')).toBeFocused()
    await expect(page.getByRole('heading', { level: 1, name: 'Cartão Alfa' })).toBeVisible()
  })

  test(`foco retorna ao conteúdo em conta, cartão e fatura (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    await installMockApi(page)
    for (const path of [
      '/accounts',
      '/cards/acc-card?month=2026-11',
      '/cards/acc-card?month=2026-11&invoiceId=inv-open',
    ]) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await page.keyboard.press('Tab')
      const skip = page.getByRole('link', { name: 'Pular para o conteúdo' })
      await expect(skip).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page.locator('#conteudo')).toBeFocused()
    }
  })
}

test('teclado percorre os quatro destinos e abre Configurações pelo avatar com máscara em 320 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 })
  const db = seedDb()
  await page.addInitScript((userId) => {
    for (const namespace of [userId, `user:${userId}`, 'guest']) {
      localStorage.setItem(`delta.dashboard.visibility.${namespace}`, 'true')
    }
  }, db.user.id)
  await installMockApi(page, db)
  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')

  await expect(page.getByText('R$ ••••').first()).toBeVisible()
  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  for (const [label, path] of [
    ['Extrato', '/transactions'],
    ['Planejar', '/budgets'],
    ['Patrimônio', '/wealth'],
    ['Início', '/dashboard'],
  ] as const) {
    const link = nav.getByRole('link', { name: label })
    await link.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(new RegExp(`${path}(\\?|$)`))
    await expect(nav.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page')
  }

  await page.getByRole('button', { name: /Menu da conta/ }).focus()
  await page.keyboard.press('Enter')
  // O foco entra no menu (tema); o teclado alcança Configurações.
  await page.getByRole('link', { name: 'Configurações' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/settings$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Configurações' })).toBeVisible()
})
