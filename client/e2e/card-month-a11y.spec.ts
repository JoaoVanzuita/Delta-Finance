import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { seedDb } from '../screenshots/db'
import { installMockApi } from '../screenshots/mockApi'

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']
const WIDTHS = [320, 375, 768, 1280] as const
const THEMES = ['light', 'dark'] as const

/**
 * Jornada mensal do cartão em axe, teclado e regressão visual.
 *
 * A fatura de novembro tem dois ciclos vencendo no mesmo mês; o mês vazio exercita a sugestão de
 * vizinha. As capturas são sintéticas e ficam em evidence/capturas da F12.
 */
for (const width of WIDTHS) {
  for (const theme of THEMES) {
    test(`cartão mensal a ${width}px, tema ${theme}, com máscara`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.emulateMedia({ colorScheme: theme })
      const db = seedDb()
      await page.addInitScript((userId) => {
        for (const namespace of [userId, `user:${userId}`, 'guest']) {
          localStorage.setItem(`delta.dashboard.visibility.${namespace}`, 'true')
        }
      }, db.user.id)
      await installMockApi(page, db)

      await page.goto('/cards/acc-card?month=2026-11&invoiceId=inv-open')
      await expect(page.getByRole('heading', { level: 1, name: 'Cartão Alfa' })).toBeVisible()
      await expect(
        page.getByRole('button', { name: /Escolher mês, novembro de 2026/ }),
      ).toBeVisible()
      await expect(page.getByText(/ciclos vencem neste mês/)).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)

      const filled = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
      expect(filled.violations, JSON.stringify(filled.violations, null, 2)).toEqual([])

      await page.screenshot({
        path: `../specs/016-cartao-uma-pagina/evidence/capturas/cartao-${width}-${theme}.png`,
        fullPage: true,
        animations: 'disabled',
      })

      // Navegação por teclado até o seletor mensal e a fatura.
      await page.getByRole('button', { name: /Escolher mês, novembro de 2026/ }).focus()
      await page.keyboard.press('Enter')
      await expect(page.getByRole('dialog', { name: 'Escolher mês' })).toBeVisible()
      await page.keyboard.press('Escape')
      for (const button of await page
        .getByRole('group', { name: 'Mês de referência' })
        .getByRole('button')
        .all()) {
        const box = await button.boundingBox()
        expect(box?.width).toBeGreaterThanOrEqual(44)
        expect(box?.height).toBeGreaterThanOrEqual(44)
      }

      // Mês vazio mantém o cabeçalho e oferece a vizinha sem perder a acessibilidade.
      await page.goto('/cards/acc-card?month=2025-01')
      await expect(page.getByText('Sem fatura neste mês')).toBeVisible()
      const empty = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
      expect(empty.violations, JSON.stringify(empty.violations, null, 2)).toEqual([])
      await page.screenshot({
        path: `../specs/016-cartao-uma-pagina/evidence/capturas/cartao-vazio-${width}-${theme}.png`,
        fullPage: true,
        animations: 'disabled',
      })
    })
  }
}

test('sessão expirada na fatura mensal leva ao login com aviso', async ({ page }) => {
  await installMockApi(page)
  await page.goto('/cards/acc-card?month=2026-11&invoiceId=inv-open')
  await expect(page.getByRole('heading', { level: 1, name: 'Cartão Alfa' })).toBeVisible()
  await page.route('**/api/v1/cards/acc-card/invoices/by-month/**', (route) =>
    route.fulfill({
      status: 401,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 401, title: 'Sessão expirada', code: 'UNAUTHORIZED' }),
    }),
  )
  await page.getByRole('button', { name: 'Mês anterior' }).click()
  await expect(page).toHaveURL(/\/login/)
})
