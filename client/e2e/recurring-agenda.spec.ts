import { expect, test } from '@playwright/test'

import { openRecurring } from './recurringApp'

test('cadastra a primeira regra e acompanha a agenda do mês', async ({ page }) => {
  const app = await openRecurring(page)
  app.recurring.reset()
  await page.reload()

  await expect(
    page.getByText('Você ainda não tem regras, então comece pelo compromisso que vem a seguir.'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Criar regra' }).click()
  const editor = page.getByRole('dialog', { name: 'Criar regra' })
  await expect(editor.getByText('Dias de previsão')).toHaveCount(0)
  await editor.getByLabel('Nome').fill('Aluguel')
  await editor.getByLabel('Conta bancária').selectOption('acc-bank')
  await editor.getByLabel('Primeira data prevista').fill('2027-05-05')
  await editor.getByLabel('Valor previsto').fill('1000')
  await editor.getByRole('button', { name: 'Criar', exact: true }).click()

  const row = page.getByRole('article', { name: 'Aluguel, 05/05/2027' })
  await expect(row.getByText('Prevista', { exact: true })).toHaveCount(1)
  await page.getByRole('button', { name: 'Próximo mês' }).click()
  await expect(page.getByRole('article', { name: 'Aluguel, 05/06/2027' })).toBeVisible()
})

test('o estado acompanha a data e pular pode ser revertido no dia seguinte', async ({ page }) => {
  const app = await openRecurring(page)
  const row = page.getByRole('article', { name: 'Aluguel, 05/05/2027' })
  await expect(row.getByText('Prevista', { exact: true })).toBeVisible()

  await app.moveTo('2027-05-05')
  await expect(row.getByText('Prevista para hoje')).toBeVisible()
  await app.moveTo('2027-05-06')
  await expect(row.getByText('Sem correspondência')).toBeVisible()
  await expect(page.getByText(/Vencida|Em atraso|Inadimplente/)).toHaveCount(0)

  await row.getByRole('button', { name: /Detalhes/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Aluguel' })
  await dialog.getByRole('button', { name: 'Pular ocorrência' }).click()
  await expect(
    dialog.getByText('Esta data sairá das previsões em aberto. Você pode desfazer depois.'),
  ).toBeVisible()
  await dialog.getByRole('button', { name: 'Pular ocorrência' }).click()
  await expect(dialog.getByText('Pulada', { exact: true })).toHaveCount(1)
  await expect(dialog.getByRole('button', { name: 'Reabrir ocorrência' })).toBeFocused()

  await app.moveTo('2027-05-07')
  await expect(row.getByText('Pulada', { exact: true })).toBeVisible()
  await row.getByRole('button', { name: /Detalhes/ }).click()
  await dialog.getByRole('button', { name: 'Reabrir ocorrência' }).click()
  await expect(dialog.getByText('Sem correspondência')).toHaveCount(1)
})

test('os dias de previsão são validados na agenda', async ({ page }) => {
  await openRecurring(page)
  const field = page.getByRole('spinbutton', { name: 'Dias de previsão' })
  await field.fill('91')
  await page.getByRole('button', { name: 'Salvar dias de previsão' }).click()
  await expect(page.getByText('Escolha de 1 a 90 dias.')).toBeVisible()
  await field.fill('1')
  await page.getByRole('button', { name: 'Salvar dias de previsão' }).click()
  await expect(page.getByText('Escolha de 1 a 90 dias.')).toHaveCount(0)
  await expect(field).toHaveValue('1')
  // Com um dia de previsão, 05/05 sai da janela que começa em 04/05.
  await expect(page.getByRole('article', { name: 'Aluguel, 05/05/2027' })).toHaveCount(0)
})

test('agenda e resumo usam o mês da URL após troca e recarga', async ({ page }) => {
  await openRecurring(page)
  const requests: URL[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname.includes('/recurring/')) requests.push(url)
  })
  await page.goto('/recurring?month=2024-02')
  await expect(page.getByRole('button', { name: /Escolher mês, fevereiro de 2024/ })).toBeVisible()
  await expect
    .poll(
      () =>
        requests.filter(
          (url) =>
            url.searchParams.get('from') === '2024-02-01' &&
            url.searchParams.get('to') === '2024-02-29',
        ).length,
    )
    .toBe(2)
  await page.getByLabel('Conta bancária', { exact: true }).selectOption('acc-bank')
  await page.getByLabel('Categoria', { exact: true }).selectOption('cat-moradia')
  await page.getByRole('button', { name: 'Próximo mês' }).click()
  await expect(page.getByLabel('Conta bancária', { exact: true })).toHaveValue('acc-bank')
  await expect(page.getByLabel('Categoria', { exact: true })).toHaveValue('cat-moradia')
  await expect
    .poll(() =>
      requests.some(
        (url) =>
          url.pathname.endsWith('/occurrences') &&
          url.searchParams.get('from') === '2024-03-01' &&
          url.searchParams.get('to') === '2024-03-31' &&
          url.searchParams.get('accountId') === 'acc-bank' &&
          url.searchParams.get('categoryId') === 'cat-moradia',
      ),
    )
    .toBe(true)
  await page.reload()
  await expect(page.getByRole('button', { name: /Escolher mês, março de 2024/ })).toBeVisible()
})

test('agenda identifica a associação automática da conta fixa', async ({ page }) => {
  await openRecurring(page)
  await page.route('**/api/v1/recurring/occurrences?*', async (route) => {
    const url = new URL(route.request().url())
    if (!url.pathname.endsWith('/occurrences')) return route.fallback()
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            id: 'occ-auto',
            ruleId: 'rule-auto',
            name: 'Internet',
            state: 'MATCHED',
            expectedOn: '2027-05-05',
            amountMode: 'FIXED',
            amount: '100.00',
            currency: 'BRL',
            direction: 'EXPENSE',
            accountId: 'acc-bank',
            account: { id: 'acc-bank', name: 'Conta principal' },
            category: null,
            version: 2,
            inAgenda: true,
            match: { matchId: 'match-auto', version: 1, transactionId: 'tx-auto' },
            matchOrigin: 'AUTO',
          },
        ],
        nextCursor: null,
        today: '2027-05-04',
        zone: 'America/Sao_Paulo',
        generatedThrough: '2027-08-01',
        coverage: { complete: true, gapFrom: null, gapTo: null },
      }),
    })
  })
  await page.reload()
  const row = page.getByRole('article', { name: 'Internet, 05/05/2027' })
  await expect(row.getByText('Associada automaticamente')).toBeVisible()
})
