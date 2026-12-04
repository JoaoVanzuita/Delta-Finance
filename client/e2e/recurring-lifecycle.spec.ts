import { expect, test } from '@playwright/test'

import { openRecurring } from './recurringApp'

test('edita, pausa, retoma e encerra mantendo o histórico', async ({ page }) => {
  await openRecurring(page)
  await page.getByRole('button', { name: 'Regras' }).click()
  const rule = page.getByRole('article', { name: /Aluguel/ })
  await expect(rule.getByText('Ativa', { exact: true })).toBeVisible()

  await rule.getByRole('button', { name: 'Editar' }).click()
  const editor = page.getByRole('dialog', { name: 'Editar regra' })
  await expect(editor).toContainText('A mudança vale para previsões abertas a partir de hoje.')
  await editor.getByLabel('Valor previsto').fill('1100')
  await editor.getByRole('button', { name: 'Salvar' }).click()
  await expect(editor).toBeHidden()
  await expect(rule.getByRole('button', { name: 'Editar' })).toBeFocused()

  await rule.getByRole('button', { name: 'Pausar regra' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Pausar regra' }).click()
  await expect(rule.getByText('Pausada', { exact: true })).toBeVisible()
  await expect(rule.getByRole('button', { name: 'Retomar regra' })).toBeFocused()
  await expect(rule.getByRole('status')).toHaveText('Alteração salva.')
  await rule.getByRole('button', { name: 'Retomar regra' }).click()
  await expect(rule.getByText('Ativa', { exact: true })).toBeVisible()
  await expect(rule).toContainText('Próxima data: 05/05/2027')

  await rule.getByRole('button', { name: 'Encerrar regra' }).click()
  const confirmation = page.getByRole('dialog')
  await expect(confirmation).toContainText('O encerramento é imediato e definitivo.')
  await confirmation.getByRole('button', { name: 'Encerrar regra' }).click()
  await expect(rule.getByText('Encerrada', { exact: true })).toBeVisible()
  await expect(rule.getByRole('button', { name: 'Retomar regra' })).toHaveCount(0)

  await rule.getByRole('button', { name: 'Histórico' }).click()
  const history = page.getByRole('dialog', { name: /Histórico de/ })
  for (const label of ['Regra alterada', 'Regra pausada', 'Regra retomada', 'Regra encerrada']) {
    await expect(history.getByText(label)).toHaveCount(1)
  }
  await expect(history).toContainText('Decisão em 04/05/2027')
})

test('a retomada preserva a associação e a passada aberta, sem datas da pausa', async ({
  page,
}) => {
  const app = await openRecurring(page, '2027-03-04')
  await page.getByRole('button', { name: 'Identificação' }).click()
  await page.getByRole('button', { name: /Procurar no extrato: Aluguel/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio').first().check()
  await dialog.getByRole('button', { name: 'Ver prévia' }).click()
  await dialog.getByRole('button', { name: 'Confirmar associação' }).click()
  await expect(page.getByRole('dialog', { name: 'Aluguel' })).toContainText('Associada')

  await app.moveTo('2027-04-06')
  await expect(
    page.getByRole('article', { name: 'Aluguel, 05/04/2027' }).getByText('Sem correspondência'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Regras' }).click()
  await page.getByRole('button', { name: 'Pausar regra' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Pausar regra' }).click()
  await expect(page.getByText('Pausada', { exact: true })).toBeVisible()

  await app.moveTo('2027-06-04')
  await page.getByRole('button', { name: 'Regras' }).click()
  await page.getByRole('button', { name: 'Retomar regra' }).click()
  await expect(page.getByText('Ativa', { exact: true })).toBeVisible()
  await expect(page.getByRole('article', { name: 'Aluguel' })).toContainText(
    'Próxima data: 05/06/2027',
  )

  await page.getByRole('button', { name: 'Agenda', exact: true }).click()
  await expect(page.getByRole('article', { name: 'Aluguel, 05/06/2027' })).toBeVisible()
  const previous = page.getByRole('button', { name: 'Mês anterior' })
  await previous.click()
  await expect(page.getByRole('button', { name: 'Limpar filtros' })).toBeVisible()
  await previous.click()
  await expect(
    page.getByRole('article', { name: 'Aluguel, 05/04/2027' }).getByText('Sem correspondência'),
  ).toBeVisible()
  await previous.click()
  await expect(
    page.getByRole('article', { name: 'Aluguel, 05/03/2027' }).getByText('Associada'),
  ).toBeVisible()
})
