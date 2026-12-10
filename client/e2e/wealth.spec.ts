import { expect, test, type Page } from '@playwright/test'

/**
 * E2E de patrimônio consolidado (stub de API).
 *
 * Prova consolidação sem dupla contagem, composição com lacunas e CRUD de itens
 * manuais.
 */

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'alice.familia',
  createdAt: '2026-10-22T12:00:00Z',
}

const TODAY = '2026-10-24'

interface ManualItem {
  id: string
  kind: 'ASSET' | 'LIABILITY'
  type: string
  description: string
  referenceValue: string
  referenceDate: string
  notes?: string
}

interface State {
  manualItems: ManualItem[]
}

function overview(state: State) {
  const baseItems = [
    {
      sourceType: 'ACCOUNT',
      sourceId: 'acc-bank',
      description: 'Conta Alfa',
      origin: 'IMPORTED',
      value: '1000.00',
      included: true,
      referenceDate: TODAY,
      stale: false,
    },
    {
      sourceType: 'ACCOUNT',
      sourceId: 'acc-gap',
      description: 'Conta sem saldo',
      value: '0.00',
      included: false,
      exclusionReason: 'Saldo não informado.',
      origin: 'IMPORTED',
      stale: false,
    },
    {
      sourceType: 'CARD',
      sourceId: 'card-1',
      description: 'Cartão Alfa',
      origin: 'IMPORTED',
      value: '100.00',
      included: true,
      referenceDate: TODAY,
      stale: false,
    },
  ]
  const manual = state.manualItems.map((item) => ({
    sourceType: item.kind === 'ASSET' ? 'MANUAL_ASSET' : 'MANUAL_LIABILITY',
    sourceId: item.id,
    description: item.description,
    value: item.referenceValue,
    included: true,
    origin: 'MANUAL',
    referenceDate: item.referenceDate,
    stale: false,
  }))
  const items = [...baseItems, ...manual]
  const gross = items
    .filter(
      (item) =>
        item.included && item.sourceType !== 'CARD' && item.sourceType !== 'MANUAL_LIABILITY',
    )
    .reduce((sum, item) => sum + Number(item.value), 0)
  const liabilities = items
    .filter(
      (item) =>
        item.included && (item.sourceType === 'CARD' || item.sourceType === 'MANUAL_LIABILITY'),
    )
    .reduce((sum, item) => sum + Number(item.value), 0)
  return {
    referenceDate: TODAY,
    grossAssets: gross.toFixed(2),
    liabilities: liabilities.toFixed(2),
    netWorth: (gross - liabilities).toFixed(2),
    completeness: 'PARTIAL',
    hasData: true,
    items,
  }
}

async function installStub(page: Page): Promise<State> {
  const state: State = {
    manualItems: [
      {
        id: 'item-1',
        kind: 'ASSET',
        type: 'INVESTMENT',
        description: 'Tesouro reserva',
        referenceValue: '500.00',
        referenceDate: '2026-10-23',
      },
      {
        id: 'item-2',
        kind: 'LIABILITY',
        type: 'LOAN',
        description: 'Empréstimo',
        referenceValue: '200.00',
        referenceDate: '2026-10-23',
      },
    ],
  }

  await page
    .context()
    .addCookies([{ name: 'XSRF-TOKEN', value: 'csrf-token', domain: '127.0.0.1', path: '/' }])

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/api/v1', '')
    const method = request.method()

    if (path === '/auth/csrf') return route.fulfill({ status: 204 })
    if (path === '/auth/me') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(USER),
      })
    }
    if (path === '/wealth/history' || path === '/investments/history') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    }
    if (path === '/wealth/overview') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(overview(state)),
      })
    }
    if (path === '/wealth/manual-items' && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: state.manualItems }),
      })
    }
    if (path === '/wealth/manual-items' && method === 'POST') {
      const body = request.postDataJSON() as Record<string, string>
      const created: ManualItem = {
        id: `item-${state.manualItems.length + 1}`,
        kind: body.kind as ManualItem['kind'],
        type: body.type ?? '',
        description: body.description ?? '',
        referenceValue: body.referenceValue ?? '0.00',
        referenceDate: body.referenceDate ?? TODAY,
        notes: body.notes,
      }
      state.manualItems = [created, ...state.manualItems]
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(created),
      })
    }
    if (path.startsWith('/wealth/manual-items/') && method === 'DELETE') {
      const id = path.split('/').pop()
      state.manualItems = state.manualItems.filter((item) => item.id !== id)
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
  })

  return state
}

test('consolida patrimônio e cria item manual sem inferir passado', async ({ page }) => {
  await installStub(page)
  await page.goto('/wealth')

  await expect(page.getByRole('heading', { level: 1, name: 'Patrimônio' })).toBeAttached()
  const hero = page.getByRole('region', { name: 'Patrimônio líquido' })
  await expect(hero.getByText(/R\$\s*1\.200,00/).first()).toBeAttached()
  await expect(page.getByRole('group', { name: 'Últimos 12 meses' })).toBeVisible()

  const accounts = page.getByRole('region', { name: 'Contas' })
  await expect(accounts.getByText('Conta Alfa')).toBeVisible()
  // Item fora do cálculo não vira linha nem zero.
  await expect(accounts.getByText('Conta sem saldo')).toBeHidden()

  await page.getByRole('button', { name: 'Adicionar' }).click()
  const sheet = page.getByRole('dialog', { name: 'Novo bem' })
  await sheet.getByLabel('Natureza').selectOption('ASSET')
  await sheet.getByLabel('Tipo do item').fill('IMOVEL')
  await sheet.getByLabel('Descrição').fill('Apartamento')
  await sheet.getByLabel('Valor de referência').fill('250000.00')
  await sheet.getByLabel('Data de referência').fill(TODAY)
  await sheet.getByRole('button', { name: 'Salvar' }).click()

  const assets = page.getByRole('region', { name: 'Outros bens' })
  await expect(assets.getByText('Apartamento')).toBeVisible()
  await expect(hero.getByText(/R\$\s*251\.200,00/).first()).toBeAttached()

  await assets.getByRole('button', { name: /Apartamento/ }).click()
  await page
    .getByRole('dialog', { name: 'Editar bem' })
    .getByRole('button', { name: 'Excluir' })
    .click()
  const deleteDialog = page.getByRole('dialog', { name: /Excluir “Apartamento”/ })
  await deleteDialog.getByRole('button', { name: 'Excluir' }).click()
  await expect(assets.getByText('Apartamento')).toBeHidden()
  await expect(hero.getByText(/R\$\s*1\.200,00/).first()).toBeAttached()
})

test('não apresenta valor manual como cotação de mercado', async ({ page }) => {
  await installStub(page)
  await page.goto('/wealth')

  await page.getByRole('button', { name: 'Adicionar' }).click()
  const sheet = page.getByRole('dialog', { name: 'Novo bem' })
  await expect(sheet.getByText(/não uma cotação/i)).toBeVisible()
  await sheet.getByRole('button', { name: 'Cancelar' }).click()
})

test('endereços antigos de contas e cartões levam à seção em Patrimônio', async ({ page }) => {
  await installStub(page)
  await page.goto('/accounts')
  await expect(page).toHaveURL(/\/wealth.*#contas/)
  await page.goto('/cards')
  await expect(page).toHaveURL(/\/wealth.*#cartoes/)
})
