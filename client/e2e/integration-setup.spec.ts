import { expect, test, type Page } from '@playwright/test'

/**
 * E2E da configuração da integração (stub de API).
 *
 * Prova que o Client Secret é write-only, que o itemId é mascarado, que o
 * limite é exibido com data e que não existe campo/instrução de Connect Token.
 */

interface StubState {
  configured: boolean
  invalidNextUpdate: boolean
  connections: Array<Record<string, unknown>>
}

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'alice.familia',
  createdAt: '2026-10-22T12:00:00Z',
}

async function installStub(page: Page): Promise<StubState> {
  const state: StubState = { configured: false, invalidNextUpdate: false, connections: [] }

  await page.context().addCookies([
    {
      name: 'XSRF-TOKEN',
      value: 'csrf-token',
      domain: '127.0.0.1',
      path: '/',
    },
  ])

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace('/api/v1', '')
    const method = request.method()

    if (path === '/auth/csrf') {
      await route.fulfill({ status: 204 })
      return
    }
    if (path === '/auth/me' || path === '/auth/login') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(USER),
      })
      return
    }
    if (path === '/auth/logout') {
      await route.fulfill({ status: 204 })
      return
    }

    if (path === '/integrations/pluggy' && method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'integration-1',
          provider: 'MEU_PLUGGY',
          clientIdMasked: state.configured ? 'clie…lice' : undefined,
          status: state.configured ? 'ACTIVE' : 'INCOMPLETE',
          connectionCount: state.connections.length,
          connectionLimit: 5,
          connectionLimitCheckedAt: '2026-10-22',
        }),
      })
      return
    }
    if (path === '/integrations/pluggy' && method === 'PUT') {
      if (state.invalidNextUpdate) {
        state.invalidNextUpdate = false
        await route.fulfill({
          status: 502,
          contentType: 'application/problem+json',
          body: JSON.stringify({
            type: 'urn:delta-finance:error:provider_auth_failed',
            title: 'Bad Gateway',
            status: 502,
            code: 'PROVIDER_AUTH_FAILED',
            detail: 'Não foi possível validar as credenciais com o provedor.',
          }),
        })
        return
      }
      state.configured = true
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'integration-1',
          provider: 'MEU_PLUGGY',
          clientIdMasked: 'clie…lice',
          status: 'INCOMPLETE',
          connectionCount: state.connections.length,
          connectionLimit: 5,
          connectionLimitCheckedAt: '2026-10-22',
        }),
      })
      return
    }
    if (path === '/integrations/pluggy/validate' && method === 'POST') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          valid: true,
          message: 'Credenciais válidas.',
          itemValidated: false,
        }),
      })
      return
    }
    if (path === '/connections' && method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: state.connections, hasMore: false }),
      })
      return
    }
    if (path === '/sync/status' && method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          integrations: [
            {
              id: 'integration-1',
              provider: 'MEU_PLUGGY',
              clientIdMasked: state.configured ? 'clie…lice' : undefined,
              status: state.configured ? 'SYNCED' : 'INCOMPLETE',
              lastSyncAttemptAt: '2026-10-22T12:00:00Z',
              lastSuccessfulSyncAt: state.configured ? '2026-10-22T12:00:00Z' : undefined,
              connectionCount: state.connections.length,
              connectionLimit: 5,
              connectionLimitCheckedAt: '2026-10-22',
            },
          ],
          connections: state.connections,
          pendingJobs: 0,
        }),
      })
      return
    }
    if (path === '/sync/runs' && method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: state.configured
            ? [
                {
                  id: 'run-1',
                  status: 'SUCCESS',
                  startedAt: '2026-10-22T12:00:00Z',
                  finishedAt: '2026-10-22T12:00:05Z',
                  readCount: 12,
                  createdCount: 3,
                  updatedCount: 4,
                },
              ]
            : [],
          hasMore: false,
        }),
      })
      return
    }
    if (path.endsWith('/sync') && method === 'POST') {
      await route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({ accepted: true }),
      })
      return
    }
    if (path === '/connections' && method === 'POST') {
      const connection = {
        id: 'connection-1',
        itemIdMasked: 'item…-001',
        institutionName: 'Banco Alfa',
        status: 'SYNCED',
        consentExpiresAt: '2027-10-22T12:00:00Z',
        lastSyncAt: '2026-10-22T12:00:00Z',
        accountCount: 2,
      }
      state.connections = [connection]
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(connection),
      })
      return
    }
    if (path.startsWith('/connections/') && method === 'DELETE') {
      if (url.searchParams.get('deleteHistory') === 'true') {
        state.connections = []
      }
      await route.fulfill({ status: 204 })
      return
    }
    if (path === '/accounts' && method === 'GET') {
      const items = state.configured
        ? [
            {
              id: 'acc-1',
              type: 'BANK',
              subtype: 'CHECKING_ACCOUNT',
              origin: 'IMPORTED',
              institutionName: 'Banco Alfa',
              alias: 'Conta Alfa',
              currency: 'BRL',
              currentBalance: '1500.00',
              status: 'ACTIVE',
              lastSyncAt: '2026-10-22T12:00:00Z',
            },
            {
              id: 'acc-2',
              type: 'CREDIT',
              subtype: 'CREDIT_CARD',
              origin: 'IMPORTED',
              institutionName: 'Banco Alfa',
              alias: 'Cartão Alfa',
              currency: 'BRL',
              currentBalance: '-250.00',
              status: 'ACTIVE',
              lastSyncAt: '2026-10-22T12:00:00Z',
              cardProfile: {
                accountId: 'acc-2',
                closingDay: 5,
                dueDay: 15,
                creditLimit: '5000.00',
                creditBalance: '0.00',
              },
            },
            {
              id: 'acc-3',
              type: 'BANK',
              origin: 'IMPORTED',
              institutionName: 'Banco Dólar',
              alias: 'Conta Dólar',
              currency: 'USD',
              currentBalance: '10.00',
              status: 'ACTIVE',
            },
          ]
        : []
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items }),
      })
      return
    }
    if (path === '/wealth/overview' && method === 'GET') {
      const items = state.configured
        ? [
            {
              sourceType: 'ACCOUNT',
              sourceId: 'acc-1',
              description: 'Conta Alfa',
              value: '1000.00',
              included: true,
              origin: 'IMPORTED',
              stale: false,
            },
            {
              sourceType: 'CARD',
              sourceId: 'acc-2',
              description: 'Cartão Alfa',
              value: '250.00',
              included: true,
              origin: 'IMPORTED',
              stale: false,
            },
          ]
        : []
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          referenceDate: '2026-10-24',
          grossAssets: '1000.00',
          liabilities: '250.00',
          netWorth: '750.00',
          completeness: 'COMPLETE',
          hasData: items.length > 0,
          items,
        }),
      })
      return
    }
    if (path === '/cards/overview' && method === 'GET') {
      const items = state.configured
        ? [
            {
              accountId: 'acc-2',
              alias: 'Cartão Alfa',
              institutionName: 'Banco Alfa',
              status: 'ACTIVE',
              currency: 'BRL',
              hasCycle: true,
              closingDay: 5,
              dueDay: 15,
              creditLimit: '5000.00',
              creditBalance: '0.00',
              usedAmount: '250.00',
              outstanding: '250.00',
              utilization: '5.00',
              nextDueDate: '2026-11-15',
              currentInvoice: {
                id: 'invoice-1',
                cardAccountId: 'acc-2',
                cycleStart: '2026-09-06',
                cycleEnd: '2026-10-05',
                closingDate: '2026-10-05',
                dueDate: '2026-11-15',
                status: 'CLOSED',
                total: '250.00',
                paymentsTotal: '0.00',
                outstanding: '250.00',
                appliedCredit: '0.00',
                minimumPayment: null,
                source: 'LOCAL',
                hasAdjustments: false,
                adjustmentCount: 0,
              },
              nextDueInvoice: null,
              invoiceSummary: { amount: '250.00', dueDate: '2026-11-15', status: 'CLOSED' },
              availableLimit: '4750.00',
              overdueAmount: null,
              unallocatedCount: 0,
            },
          ]
        : []
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          totalOutstanding: state.configured ? '250.00' : '0.00',
          totalLimit: state.configured ? '5000.00' : '0.00',
          totalUsed: state.configured ? '250.00' : '0.00',
          nextDueDate: state.configured ? '2026-11-15' : null,
          items,
        }),
      })
      return
    }
    if (path === '/transactions' && method === 'GET') {
      const items = state.configured
        ? [
            {
              id: 'tx-1',
              accountId: 'acc-1',
              source: 'IMPORTED',
              type: 'DEBIT',
              status: 'POSTED',
              postedOn: '2026-10-20',
              amount: '-12.50',
              currency: 'BRL',
              description: 'Padaria',
            },
            {
              id: 'tx-2',
              accountId: 'acc-1',
              source: 'IMPORTED',
              type: 'DEBIT',
              status: 'PENDING',
              postedOn: '2026-10-21',
              amount: '-20.00',
              currency: 'BRL',
              description: 'Farmácia',
            },
          ]
        : []
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items, hasMore: false }),
      })
      return
    }

    await route.fulfill({
      status: 404,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        type: 'urn:delta-finance:error:not_found',
        title: 'Not Found',
        status: 404,
        code: 'NOT_FOUND',
      }),
    })
  })

  return state
}

test.describe('configuração da integração', () => {
  async function openAdvanced(page: Page) {
    await page.getByText('Configuração Meu Pluggy').click()
  }

  async function saveCredentials(page: Page) {
    await openAdvanced(page)
    await page.getByLabel('Client ID').fill('client-alice')
    await page.getByLabel('Client Secret').fill('secret-alice')
    await page.getByRole('button', { name: 'Salvar credenciais' }).click()
    await expect(page.getByText('Credenciais validadas e salvas.')).toBeVisible()
  }

  async function connectViaWizard(page: Page, code = 'item-1') {
    await page.getByRole('link', { name: 'Conectar instituição' }).first().click()
    await page.getByRole('button', { name: 'Continuar' }).click()
    await page.getByLabel(/Código da conexão/).fill(code)
    await page.getByRole('button', { name: 'Validar e conectar' }).click()
    await expect(page).toHaveURL(/connected=1/)
  }

  test('salva credenciais, mascara itemId e exibe limite datado', async ({ page }) => {
    const state = await installStub(page)
    await page.goto('/settings/integration')
    await page.getByText('Diagnóstico', { exact: true }).click()

    await expect(page.getByRole('heading', { name: 'Instituições conectadas' })).toBeVisible()
    await expect(page.getByText(/Connect Token/i)).toHaveCount(0)

    await saveCredentials(page)
    await expect(page.getByText('clie…lice').first()).toBeVisible()
    await expect(page.getByText(/0 de 5 conexões da modalidade Meu Pluggy/)).toBeVisible()

    await connectViaWizard(page)

    await expect(page.getByText('Instituição conectada').first()).toBeVisible()
    await expect(page.getByText('Banco Alfa').first()).toBeVisible()
    await expect(page.getByText(/item…-001/).first()).toBeVisible()
    await expect(page.getByText(/1 de 5 conexões da modalidade Meu Pluggy/)).toBeVisible()
    expect(state.connections).toHaveLength(1)
  })

  test('valida credenciais sem salvar', async ({ page }) => {
    await installStub(page)
    await page.goto('/settings/integration')
    await page.getByText('Diagnóstico', { exact: true }).click()

    await openAdvanced(page)
    await page.getByLabel('Client ID').fill('client-alice')
    await page.getByLabel('Client Secret').fill('secret-alice')
    await page.getByRole('button', { name: 'Validar sem salvar' }).click()

    await expect(
      page.getByText('Credenciais válidas. Salve para ativar a integração.'),
    ).toBeVisible()
  })

  test('mantém a configuração anterior quando a atualização é inválida', async ({ page }) => {
    const state = await installStub(page)
    await page.goto('/settings/integration')
    await page.getByText('Diagnóstico', { exact: true }).click()

    await saveCredentials(page)
    await expect(page.getByText('clie…lice').first()).toBeVisible()

    state.invalidNextUpdate = true
    await page.getByLabel('Client ID').fill('client-invalido')
    await page.getByLabel('Client Secret').fill('segredo-invalido')
    await page.getByRole('button', { name: 'Salvar credenciais' }).click()

    await expect(
      page.getByText('Não foi possível validar as credenciais com o provedor.'),
    ).toBeVisible()
    await expect(page.getByText('clie…lice').first()).toBeVisible()
  })

  test('sincroniza e remove conexão separando ações destrutivas', async ({ page }) => {
    const state = await installStub(page)
    await page.goto('/settings/integration')
    await page.getByText('Diagnóstico', { exact: true }).click()
    await saveCredentials(page)
    await connectViaWizard(page)
    await page.getByText('Diagnóstico', { exact: true }).click()

    await page.getByRole('button', { name: 'Verificar dados disponíveis' }).first().click()
    await expect(
      page.getByText(
        'Consulta enfileirada. O resultado aparecerá no histórico; isso não atualiza a instituição de origem.',
      ),
    ).toBeVisible()

    await page.getByRole('button', { name: 'Remover', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Remover conexão' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Desativar e manter dados' })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Excluir conexão e dados' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Desativar e manter dados' }).click()

    await expect(
      page.getByText(/Conexão desativada. O histórico importado foi preservado/),
    ).toBeVisible()
    expect(state.connections).toHaveLength(1)

    await page.getByRole('button', { name: 'Remover', exact: true }).click()
    const secondDialog = page.getByRole('dialog', { name: 'Remover conexão' })
    await secondDialog
      .getByRole('checkbox', { name: /Entendo que as transações importadas serão apagadas/i })
      .check()
    await secondDialog.getByRole('button', { name: 'Excluir conexão e dados' }).click()
    await expect(page.getByText(/Conexão e dados importados removidos/)).toBeVisible()
    expect(state.connections).toHaveLength(0)
  })

  test('lista contas e transações importadas com sinais de moeda e pendência', async ({ page }) => {
    await installStub(page)
    await page.goto('/settings/integration')
    await page.getByText('Diagnóstico', { exact: true }).click()
    await saveCredentials(page)

    await page.goto('/accounts')
    await expect(page).toHaveURL(/\/wealth#contas$/)
    await expect(page.locator('#contas').getByText('Conta Alfa')).toBeVisible()
    await expect(page.locator('#contas').getByText('Cartão Alfa')).toHaveCount(0)
    await expect(page.locator('#cartoes').getByText('Cartão Alfa')).toHaveCount(1)

    await page.goto('/accounts#cartoes')
    await expect(page).toHaveURL(/\/wealth#cartoes$/)
    await expect(page.getByRole('region', { name: 'Cartões', exact: true })).toBeVisible()
    await page.getByRole('button', { name: /Cartão Alfa/ }).click()
    await expect(page.getByRole('dialog', { name: 'Cartão Alfa' })).toBeVisible()
    await page.keyboard.press('Escape')
    // Conta em moeda estrangeira fica fora da lista do patrimônio.
    await expect(page.getByText('Conta Dólar')).toHaveCount(0)

    await page.goto('/transactions')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByText('Padaria')).toBeVisible()
    await expect(page.getByText('Farmácia')).toBeVisible()
    await expect(
      page.getByRole('listitem').filter({ hasText: 'Farmácia' }).getByText('Pendente'),
    ).toBeVisible()
  })
})
