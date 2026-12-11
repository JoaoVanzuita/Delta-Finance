import { expect, test } from '@playwright/test'

import { openRecurring } from './recurringApp'

test('edita e exclui a conta fixa', async ({ page }) => {
  await openRecurring(page)
  await page.getByRole('radio', { name: 'Regras' }).click()
  const rule = page.getByRole('listitem', { name: /Aluguel/ })

  await rule.getByRole('button', { name: 'Editar' }).click()
  const editor = page.getByRole('dialog', { name: 'Editar regra' })
  await expect(editor).toContainText('A mudança vale para previsões abertas a partir de hoje.')
  await editor.getByLabel('Valor previsto').fill('1100')
  await editor.getByRole('button', { name: 'Salvar' }).click()
  await expect(editor).toBeHidden()
  await expect(rule.getByRole('button', { name: 'Editar' })).toBeFocused()

  // R17: pausar e encerrar saem da UI; sobra "Excluir conta fixa".
  await expect(rule.getByRole('button', { name: 'Pausar regra' })).toHaveCount(0)
  await rule.getByRole('button', { name: 'Excluir conta fixa' }).click()
  const confirmation = page.getByRole('dialog')
  await expect(confirmation).toContainText('A exclusão é imediata e definitiva.')
  await confirmation.getByRole('button', { name: 'Excluir conta fixa' }).click()
  await expect(page.getByRole('listitem', { name: /Aluguel/ })).toHaveCount(0)
})
