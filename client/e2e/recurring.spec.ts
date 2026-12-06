import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

import { openRecurring } from './recurringApp'

test('entre dois lançamentos homônimos, confirma o escolhido e preserva a identidade', async ({
  page,
}) => {
  await openRecurring(page, '2027-05-06')
  await page.getByRole('button', { name: 'Identificação' }).click()
  const search = page.getByRole('button', { name: /Procurar no extrato: Aluguel/ })
  await search.click()

  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('radio')).toHaveCount(2)
  await expect(dialog.getByRole('radio', { checked: true })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await expect(search).toBeFocused()

  await search.click()
  await dialog.getByRole('button', { name: 'Buscar em outras datas' }).click()
  await dialog.getByRole('button', { name: 'Buscar', exact: true }).click()
  await dialog.getByRole('radio').nth(1).check()
  await dialog.getByRole('button', { name: 'Ver prévia' }).click()
  await expect(dialog.getByRole('region', { name: 'Extrato' })).toContainText(
    'Efetivado · 05/05/2027 · Conta principal',
  )
  await expect(dialog.getByText(/1\.000,00 → R\$\s0,00/)).toBeVisible()
  await expect(dialog).toContainText(/R\$\s20,00 a menos que o previsto/)
  await dialog.getByRole('button', { name: 'Confirmar associação' }).click()

  const result = page.getByRole('dialog', { name: 'Aluguel' })
  const forecast = result.getByRole('region', { name: 'Conta fixa' })
  await expect(forecast.getByText('Associada', { exact: true })).toHaveCount(1)
  await expect(result.getByRole('link', { name: /^Detalhes de/ })).toHaveAttribute(
    'href',
    '/transactions?transactionId=rec-tx-2',
  )
  await expect(result.getByText('Associação confirmada')).toHaveCount(1)

  await expect(
    result.getByRole('link', { name: 'Débito sintético · 05/05/2027 · R$\u00a0980,00' }),
  ).toHaveAttribute('href', '/transactions?transactionId=rec-tx-2')

  await result.getByRole('button', { name: 'Desfazer associação' }).click()
  await result.getByRole('button', { name: 'Desfazer associação' }).click()
  await expect(forecast.getByText('Sem correspondência')).toHaveCount(1)
  await expect(result.getByText('Associação desfeita')).toBeVisible()
})

async function audit(page: Page, name: string) {
  const result = await new AxeBuilder({ page: page as never })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([])
  const small = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('main button, [role="dialog"] button'))
      .filter((element) => element.offsetParent !== null)
      .filter((element) => {
        const box = element.getBoundingClientRect()
        return window.innerWidth <= 390 && (box.width < 43.5 || box.height < 43.5)
      })
      .map((element) => element.textContent || element.getAttribute('aria-label')),
  )
  expect(small).toEqual([])
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
  await test.info().attach(name, { body: await page.screenshot(), contentType: 'image/png' })
}

for (const width of [320, 360, 390, 768, 1280]) {
  test(`agenda, revisão e resultado em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await openRecurring(page, '2027-05-06')
    await expect(page.getByRole('article', { name: /Aluguel/ })).toBeVisible()
    await audit(page, `agenda-${width}`)

    await page.getByRole('button', { name: 'Identificação' }).click()
    await page.getByRole('button', { name: /Procurar no extrato: Aluguel/ }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('radio').first().check()
    await dialog.getByRole('button', { name: 'Ver prévia' }).click()
    await expect(dialog.getByRole('button', { name: 'Confirmar associação' })).toBeVisible()
    await audit(page, `revisao-${width}`)

    await dialog.getByRole('button', { name: 'Confirmar associação' }).click()
    await expect(page.getByRole('dialog', { name: 'Aluguel' })).toContainText('Associada')
    await audit(page, `resultado-${width}`)
  })
}
