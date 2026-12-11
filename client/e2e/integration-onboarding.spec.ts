import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/**
 * E2E da jornada de instituições conectadas (F02).
 *
 * Prova: entradas em Contas/Cartões/Dashboard, wizard com credenciais e código,
 * importação inicial assíncrona sem bloquear a navegação, resultado por produto,
 * limite do conector, desativar vs excluir e ausência de segredo/código integral
 * em URL, storage e DOM.
 */

interface Connection {
  id: string
  itemIdMasked: string
  institutionName: string
  displayName: string
  nameCustomized: boolean
  status: string
  consentExpiresAt?: string | null
  lastSyncAt?: string | null
  lastErrorCode?: string | null
  accountCount: number
  quality: Record<string, unknown>
}

interface StubState {
  configured: boolean
  connections: Connection[]
  qualityState: 'IMPORT_PENDING' | 'UPDATED' | 'PARTIAL' | 'NO_DATA' | 'UNKNOWN'
  failNext: 'invalid' | 'duplicate' | 'limit' | null
  postedUrls: string[]
  limit: number
  invalidNextUpdate: boolean
  expireSession: boolean
}

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'alice.familia',
  createdAt: '2026-10-22T12:00:00Z',
}

const ACCOUNT = {
  id: 'acc-1',
  type: 'BANK',
  origin: 'IMPORTED',
  institutionName: 'Banco Alfa',
  alias: 'Conta Corrente',
  currency: 'BRL',
  currentBalance: '100.00',
  status: 'ACTIVE',
}

const SUMMARY = {
  periodStart: '2026-10-01',
  periodEnd: '2026-10-31',
  periodResult: '0.00',
  currentBalance: '0.00',
  currentBalanceReferenceAt: null,
  income: '0.00',
  expenses: '0.00',
  pendingCount: 0,
  pendingIncome: '0.00',
  pendingExpenses: '0.00',
  pendingInternalMatches: 0,
  lastSuccessfulSyncAt: null,
  cardOutstandingBalance: '0.00',
  investmentContributions: '0.00',
  investmentWithdrawals: '0.00',
  netInvestmentContributions: '0.00',
  investmentTrackingAvailable: true,
  balanceQuality: {
    coverageState: 'NOT_APPLICABLE',
    coverageReason: 'NO_CONNECTED_ACCOUNTS',
    connectionCount: 0,
    completeCount: 0,
    partialCount: 0,
    unknownCount: 0,
    errorCount: 0,
    actionRequiredCount: 0,
    temporaryErrorCount: 0,
    manualAccountCount: 0,
    freshnessState: 'UNKNOWN',
    freshnessReason: 'REFERENCE_MISSING',
  },
  nextInvoice: null,
}

function quality(state: StubState['qualityState']) {
  return {
    state,
    reasonCode: state,
    action: state === 'IMPORT_PENDING' ? 'WAIT_IMPORT' : 'NONE',
    actionRequired: false,
    providerLastUpdatedAt: state === 'IMPORT_PENDING' ? null : '2026-11-23T09:00:00Z',
    metadataCheckedAt: '2026-11-23T10:00:00Z',
    lastImportAttemptAt: null,
    lastImportCompletedAt: state === 'IMPORT_PENDING' ? null : '2026-11-23T10:05:00Z',
    lastImportCompletedStatus: state === 'IMPORT_PENDING' ? null : 'SUCCESS',
    nextAutoSyncAt: null,
    coverageState: state === 'UNKNOWN' ? 'UNKNOWN' : 'COMPLETE',
    coverageSummary: {
      knownProducts: 3,
      availableProducts: 3,
      pendingProducts: 0,
      unavailableProducts: 0,
      unknownProducts: 0,
    },
  }
}

function connection(state: StubState, overrides: Partial<Connection> = {}): Connection {
  return {
    id: 'conn-1',
    itemIdMasked: 'item…0001',
    institutionName: 'Banco Alfa',
    displayName: 'Banco Alfa',
    nameCustomized: false,
    status: 'ACTIVE',
    accountCount: 0,
    quality: quality(state.qualityState),
    ...overrides,
  }
}

async function installStub(page: Page, options: { configured?: boolean; withData?: boolean } = {}) {
  const state: StubState = {
    configured: options.configured ?? true,
    connections: [],
    qualityState: 'IMPORT_PENDING',
    failNext: null,
    postedUrls: [],
    limit: 5,
    invalidNextUpdate: false,
    expireSession: false,
  }

  await page
    .context()
    .addCookies([{ name: 'XSRF-TOKEN', value: 'csrf-token', domain: '127.0.0.1', path: '/' }])

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace('/api/v1', '')
    const method = request.method()
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    const problem = (status: number, code: string, detail: string, field?: string) =>
      route.fulfill({
        status,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          type: 'urn:delta-finance:error',
          title: 'Erro',
          status,
          code,
          detail,
          errors: field ? [{ field, message: detail }] : [],
        }),
      })

    if (path === '/auth/csrf') return route.fulfill({ status: 204 })
    if (path === '/auth/me' && state.expireSession) {
      return route.fulfill({ status: 401, body: '{}' })
    }
    if (path === '/auth/me' || path === '/auth/login') return json(USER)
    if (path === '/auth/logout') return route.fulfill({ status: 204 })

    if (path === '/integrations/pluggy' && method === 'GET') {
      return json({
        id: 'integration-1',
        provider: 'MEU_PLUGGY',
        clientIdMasked: state.configured ? 'clie…lice' : undefined,
        status: state.configured ? 'ACTIVE' : 'INCOMPLETE',
        connectionCount: state.connections.length,
        connectionLimit: state.limit,
        connectionLimitCheckedAt: '2026-11-22',
      })
    }
    if (path === '/integrations/pluggy' && method === 'PUT') {
      if (state.invalidNextUpdate) {
        state.invalidNextUpdate = false
        return problem(
          502,
          'PROVIDER_AUTH_FAILED',
          'Não foi possível validar as credenciais com o provedor.',
        )
      }
      state.configured = true
      return json({
        id: 'integration-1',
        provider: 'MEU_PLUGGY',
        clientIdMasked: 'clie…lice',
        status: 'ACTIVE',
        connectionCount: state.connections.length,
        connectionLimit: state.limit,
        connectionLimitCheckedAt: '2026-11-22',
      })
    }
    if (path === '/integrations/pluggy/validate') return json({ valid: true, itemValidated: false })

    if (path === '/connections' && method === 'GET') {
      return json({ items: state.connections, hasMore: false })
    }
    if (path === '/connections' && method === 'POST') {
      if (state.expireSession) {
        return route.fulfill({ status: 401, body: '{}' })
      }
      state.postedUrls.push(request.url())
      const failure = state.failNext
      state.failNext = null
      if (failure === 'invalid') {
        return problem(
          422,
          'VALIDATION_FAILED',
          'O código informado não pertence à sua aplicação Meu Pluggy.',
          'itemId',
        )
      }
      if (failure === 'duplicate') {
        return problem(409, 'ITEM_ALREADY_CONNECTED', 'Este código já está conectado.')
      }
      if (failure === 'limit') {
        return problem(409, 'CONNECTION_LIMIT_REACHED', 'Limite do conector atingido.')
      }
      const created = connection(state)
      state.connections = [created]
      return json(created, 201)
    }
    if (path.startsWith('/connections/') && path.endsWith('/quality')) {
      return json({
        summary: quality(state.qualityState),
        products: [
          {
            product: 'ACCOUNTS',
            originAvailability: 'AVAILABLE',
            importStatus: state.qualityState === 'IMPORT_PENDING' ? 'PENDING' : 'IMPORTED',
            resourceCount: state.qualityState === 'IMPORT_PENDING' ? 0 : 2,
            availableResourceCount: 2,
            pendingResourceCount: 0,
            unavailableResourceCount: 0,
            action: 'NONE',
          },
          {
            product: 'CREDIT_CARDS',
            originAvailability: 'AVAILABLE',
            importStatus: state.qualityState === 'IMPORT_PENDING' ? 'PENDING' : 'IMPORTED',
            resourceCount: state.qualityState === 'IMPORT_PENDING' ? 0 : 1,
            availableResourceCount: 1,
            pendingResourceCount: 0,
            unavailableResourceCount: 0,
            action: 'NONE',
          },
        ],
      })
    }
    if (path.startsWith('/connections/') && path.endsWith('/display-name') && method === 'PUT') {
      const id = path.split('/')[2]
      const body = request.postDataJSON() as { displayName: string }
      state.connections = state.connections.map((item) =>
        item.id === id ? { ...item, displayName: body.displayName, nameCustomized: true } : item,
      )
      return json(state.connections.find((item) => item.id === id))
    }
    if (path.startsWith('/connections/') && path.endsWith('/display-name') && method === 'DELETE') {
      const id = path.split('/')[2]
      state.connections = state.connections.map((item) =>
        item.id === id
          ? { ...item, displayName: item.institutionName, nameCustomized: false }
          : item,
      )
      return json(state.connections.find((item) => item.id === id))
    }
    if (path.startsWith('/connections/') && method === 'PATCH') {
      const id = path.split('/')[2]
      state.connections = state.connections.map((item) =>
        item.id === id
          ? {
              ...item,
              itemIdMasked: 'item…-009',
              status: 'SYNCED',
              quality: quality('UPDATED'),
            }
          : item,
      )
      return json(state.connections.find((item) => item.id === id))
    }
    if (path.startsWith('/connections/') && method === 'DELETE') {
      state.connections = []
      return route.fulfill({ status: 204 })
    }
    if (path.startsWith('/connections/') && method === 'POST' && path.endsWith('/sync')) {
      return json({ jobId: 'job-1' }, 202)
    }

    if (path === '/sync/status') {
      return json({
        integrations: [
          {
            id: 'integration-1',
            provider: 'MEU_PLUGGY',
            clientIdMasked: state.configured ? 'clie…lice' : undefined,
            status: state.configured ? 'SYNCED' : 'INCOMPLETE',
            connectionCount: state.connections.length,
            connectionLimit: state.limit,
            connectionLimitCheckedAt: '2026-11-22',
          },
        ],
        connections: state.connections,
        pendingJobs: state.qualityState === 'IMPORT_PENDING' ? 1 : 0,
      })
    }
    if (path === '/sync/runs') return json({ items: [], hasMore: false })
    if (path === '/accounts')
      return json({ items: options.withData ? [ACCOUNT] : [], hasMore: false })
    if (path === '/cards/overview') {
      return json({
        totalLimit: '0.00',
        nextDueDate: null,
        items: [],
      })
    }
    if (path === '/categories') return json({ items: [], hasMore: false })
    if (path === '/wealth/overview') {
      return json({
        referenceDate: '2026-12-10',
        grossAssets: '0.00',
        liabilities: '0.00',
        netWorth: '0.00',
        completeness: 'PARTIAL',
        hasData: false,
        items: [],
      })
    }
    if (path === '/wealth/history') return json([])
    if (path === '/wealth/manual-items') return json({ items: [] })
    if (path.startsWith('/investments/')) return json({ items: [] })
    if (path === '/dashboard/summary') return json(SUMMARY)
    if (path === '/dashboard/categories') return json([])
    if (path === '/dashboard/timeseries') return json([])
    if (path === '/reports/entries') return json({ items: [], hasMore: false })

    return route.fulfill({ status: 404, body: '{}' })
  })

  return state
}

async function assertNoSensitiveValues(page: Page, code: string) {
  const url = page.url()
  expect(url).not.toContain(code)
  expect(url).not.toContain('segredo')
  const storage = await page.evaluate(() => ({
    local: JSON.stringify({ ...localStorage }),
    session: JSON.stringify({ ...sessionStorage }),
  }))
  expect(storage.local).not.toContain(code)
  expect(storage.session).not.toContain(code)
  expect(await page.locator('body').innerText()).not.toContain(code)
}

test.describe('jornada de instituições conectadas', () => {
  test('Patrimônio → wizard → código → conexão criada e navegação imediata', async ({ page }) => {
    const state = await installStub(page)

    await page.goto('/wealth')
    const startedAt = Date.now()
    await page.getByRole('link', { name: 'Conectar instituição' }).first().click()
    await expect(page).toHaveURL(/\/settings\/integration\/connect/)
    await expect(page.getByRole('heading', { name: 'Conecte sua instituição' })).toBeVisible()

    await page.getByRole('button', { name: 'Continuar' }).click()
    await expect(page.getByRole('heading', { name: 'Informe o código da conexão' })).toBeVisible()

    await page.getByLabel(/Código da conexão/).fill('codigo-ficticio-0001')
    await page.getByRole('button', { name: 'Validar e conectar' }).click()

    await expect(page).toHaveURL(/connected=1/)
    await expect(page.getByText('Instituição conectada').first()).toBeVisible()
    await expect(page.getByText('Resultado da conexão')).toBeVisible()
    await expect(page.getByText('Importação inicial em andamento').first()).toBeVisible()

    expect(state.postedUrls[0]).toContain('enqueueInitialImport=true')

    const elapsedMs = Date.now() - startedAt
    test.info().annotations.push({
      type: 'SC-002',
      description: `CTA → conexão criada: ${elapsedMs} ms (limite 3 min com credenciais prontas)`,
    })
    expect(elapsedMs).toBeLessThan(3 * 60 * 1000)
    await assertNoSensitiveValues(page, 'codigo-ficticio-0001')
  })

  test('credenciais ausentes aparecem antes do código e o segredo não sobrevive', async ({
    page,
  }) => {
    const state = await installStub(page, { configured: false })
    await page.goto('/settings/integration/connect?from=cards&step=code')
    const startedAt = Date.now()

    await expect(page.getByRole('heading', { name: 'Configure o Meu Pluggy' })).toBeVisible()
    await page.getByLabel('Client ID').fill('client-e2e')
    await page.getByLabel('Client Secret').fill('segredo-e2e')
    await page.getByRole('button', { name: 'Salvar e continuar' }).click()

    await expect(page.getByRole('heading', { name: 'Informe o código da conexão' })).toBeVisible()
    await page.getByLabel(/Código da conexão/).fill('codigo-credenciais')
    await page.getByRole('button', { name: 'Validar e conectar' }).click()
    await expect(page).toHaveURL(/connected=1/)
    expect(state.connections).toHaveLength(1)

    const elapsedMs = Date.now() - startedAt
    test.info().annotations.push({
      type: 'SC-002',
      description: `Configuração de credenciais + conexão: ${elapsedMs} ms (limite 8 min)`,
    })
    expect(elapsedMs).toBeLessThan(8 * 60 * 1000)
    await assertNoSensitiveValues(page, 'segredo-e2e')
  })

  test('código inválido permanece na etapa e não cria conexão', async ({ page }) => {
    const state = await installStub(page)
    state.failNext = 'invalid'
    await page.goto('/settings/integration/connect?from=accounts&step=code')

    await page.getByLabel(/Código da conexão/).fill('codigo-invalido')
    await page.getByRole('button', { name: 'Validar e conectar' }).click()

    await expect(page.getByText(/não pertence à sua aplicação Meu Pluggy/)).toBeVisible()
    await expect(page.getByLabel(/Código da conexão/)).toHaveAttribute('aria-invalid', 'true')
    await expect(page).toHaveURL(/step=code/)
    expect(state.connections).toHaveLength(0)
  })

  test('duplicidade leva à lista sem criar outra conexão', async ({ page }) => {
    const state = await installStub(page)
    state.failNext = 'duplicate'
    await page.goto('/settings/integration/connect?from=accounts&step=code')

    await page.getByLabel(/Código da conexão/).fill('codigo-duplicado')
    await page.getByRole('button', { name: 'Validar e conectar' }).click()

    await expect(page.getByText('Instituição já conectada')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ver instituições conectadas' })).toBeVisible()
    expect(state.connections).toHaveLength(0)
  })

  test('Dashboard vazio usa a mesma CTA e com dados não cria CTA concorrente', async ({ page }) => {
    const state = await installStub(page)
    await page.goto('/dashboard')
    await expect(
      page.getByRole('heading', { name: 'Comece conectando uma instituição' }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'Conectar instituição' })).toHaveCount(1)

    state.connections = [connection(state)]
    await page.goto('/dashboard')
    await expect(
      page.getByRole('heading', { name: 'Comece conectando uma instituição' }),
    ).toHaveCount(0)
  })

  test('desativar e excluir têm consequências distintas', async ({ page }) => {
    const state = await installStub(page)
    state.connections = [connection(state, { quality: quality('UPDATED') })]
    await page.goto('/settings/integration')
    await page.getByText('Diagnóstico', { exact: true }).click()

    await page
      .getByRole('button', { name: /^Abrir / })
      .first()
      .click()
    await page.getByRole('button', { name: 'Remover' }).first().click()
    await expect(page.getByRole('button', { name: 'Desativar e manter dados' })).toBeVisible()
    await expect(page.getByText(/metadados históricos/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Excluir conexão e dados' })).toBeDisabled()

    await page.getByRole('button', { name: 'Desativar e manter dados' }).click()
    await expect(page.getByText(/Conexão desativada/)).toBeVisible()
  })

  test('wizard e página central não têm violações WCAG 2.1 A/AA', async ({ page }) => {
    await installStub(page)
    await page.goto('/settings/integration/connect?from=accounts&step=code')
    await expect(page.getByRole('heading', { name: 'Informe o código da conexão' })).toBeVisible()

    const wizard = await new AxeBuilder({ page: page as never })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(wizard.violations).toEqual([])

    await page.goto('/settings/integration')
    await page.getByText('Diagnóstico', { exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Conexões' })).toBeVisible()
    const central = await new AxeBuilder({ page: page as never })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(central.violations).toEqual([])
  })

  test('resultado cobre parcial, sem dados e desconhecido sem zero artificial', async ({
    page,
  }) => {
    const state = await installStub(page)
    for (const [qualityState, label] of [
      ['PARTIAL', 'Importação parcial'],
      ['NO_DATA', 'Sem dados encontrados'],
      ['UNKNOWN', 'Dados não informados'],
    ] as const) {
      state.qualityState = qualityState
      state.connections = [connection(state, { quality: quality(qualityState) })]
      await page.goto('/settings/integration?connected=1')
      await page.getByText('Diagnóstico', { exact: true }).click()
      await expect(page.getByText(label).first()).toBeVisible()
      await page
        .getByRole('button', { name: /^Abrir / })
        .first()
        .click()
      await page.getByText('Detalhes da conexão').first().click()
      await expect(page.getByText('Instituição atualizou').first()).toBeVisible()
      await expect(page.getByText('Delta consultou').first()).toBeVisible()
    }
  })

  test('renomeia localmente e atualiza a autorização sem duplicar', async ({ page }) => {
    const state = await installStub(page)
    state.connections = [connection(state, { quality: quality('UPDATED') })]
    await page.goto('/settings/integration')
    await page.getByText('Diagnóstico', { exact: true }).click()

    await page
      .getByRole('button', { name: /^Abrir / })
      .first()
      .click()
    await page.getByRole('button', { name: 'Renomear' }).click()
    await page.getByLabel('Nome de exibição').fill('Banco Principal')
    await page.getByRole('button', { name: 'Salvar', exact: true }).click()
    await expect(page.getByText('Banco Principal').first()).toBeVisible()
    await expect(page.getByText('Instituição no Pluggy: Banco Alfa').first()).toBeVisible()

    await page.getByRole('button', { name: 'Atualizar autorização' }).last().click()
    await page.getByLabel('Código da conexão (Item ID)').fill('novo-codigo')
    await page.getByRole('button', { name: 'Validar e reconciliar' }).click()
    await expect(page.getByText(/Autorização validada/)).toBeVisible()
    expect(state.connections).toHaveLength(1)
  })

  test('avatar abre Configurações e retoma o fluxo salvo de instituições', async ({ page }) => {
    const state = await installStub(page)
    state.connections = [connection(state, { quality: quality('UPDATED') })]

    await page.goto('/dashboard')
    await page.getByRole('button', { name: /Menu da conta/ }).click()
    await page.getByRole('link', { name: 'Configurações' }).click()
    await expect(page).toHaveURL(/\/settings$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Configurações' })).toBeVisible()
    await page.getByRole('link', { name: /Instituições/ }).click()
    await expect(page).toHaveURL(/\/settings\/integration$/)

    await page.getByRole('link', { name: 'Conectar instituição' }).first().click()
    await expect(page).toHaveURL(/\/settings\/integration\/connect/)
    await page.goBack()
    await expect(page).toHaveURL(/\/settings\/integration$/)

    await page.goto('/settings/integration/connect?from=settings&step=code')
    await expect(page.getByRole('heading', { name: 'Informe o código da conexão' })).toBeVisible()
  })

  test('credenciais inválidas preservam a configuração anterior', async ({ page }) => {
    const state = await installStub(page)
    await page.goto('/settings/integration')
    await page.getByText('Diagnóstico', { exact: true }).click()
    await page.getByText('Configuração Meu Pluggy').click()

    state.invalidNextUpdate = true
    await page.getByLabel('Client ID').fill('client-invalido')
    await page.getByLabel('Client Secret').fill('segredo-invalido')
    await page.getByRole('button', { name: 'Salvar credenciais' }).click()

    await expect(
      page.getByText('Não foi possível validar as credenciais com o provedor.'),
    ).toBeVisible()
    await expect(page.getByText('clie…lice').first()).toBeVisible()
  })

  test('limite do conector bloqueia o envio do código', async ({ page }) => {
    const state = await installStub(page)
    state.limit = 1
    state.connections = [connection(state)]
    await page.goto('/settings/integration/connect?from=accounts&step=code')

    await expect(page.getByText(/Limite atingido/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Validar e conectar' })).toBeDisabled()
  })

  test('resultado concluído mostra contagens separadas e conexão pronta', async ({ page }) => {
    const state = await installStub(page)
    state.qualityState = 'UPDATED'
    state.connections = [connection(state, { quality: quality('UPDATED') })]
    await page.goto('/settings/integration?connected=1')

    await expect(page.getByText('Contas na instituição')).toBeVisible()
    await expect(page.getByText('Cartões na instituição')).toBeVisible()
    await expect(page.getByText('Conexão pronta').first()).toBeVisible()
    await expect(page.getByText('2', { exact: true }).first()).toBeVisible()
    await expect(page.getByText('1', { exact: true }).first()).toBeVisible()
  })

  test('restaura o nome original e reativa conexão desativada com novo código', async ({
    page,
  }) => {
    const state = await installStub(page)
    const unavailable = {
      ...connection(state, { quality: quality('UPDATED') }),
      status: 'ITEM_UNAVAILABLE',
      quality: {
        ...quality('UPDATED'),
        state: 'ACTION_REQUIRED',
        action: 'UPDATE_ITEM_ID',
        actionRequired: true,
      },
    }
    state.connections = [unavailable]
    await page.goto('/settings/integration')
    await page.getByText('Diagnóstico', { exact: true }).click()

    await expect(page.getByText('Conexão indisponível').first()).toBeVisible()
    await page
      .getByRole('button', { name: /^Abrir / })
      .first()
      .click()
    await page.getByRole('button', { name: 'Renomear' }).click()
    await page.getByLabel('Nome de exibição').fill('Banco Reativado')
    await page.getByRole('button', { name: 'Salvar', exact: true }).click()
    await expect(page.getByText('Banco Reativado').first()).toBeVisible()
    await page.getByRole('button', { name: 'Restaurar nome original do Pluggy' }).click()
    await expect(page.getByText('Nome original restaurado.')).toBeVisible()

    await page.getByRole('button', { name: 'Atualizar autorização' }).last().click()
    await page.getByLabel('Código da conexão (Item ID)').fill('codigo-reativacao')
    await page.getByRole('button', { name: 'Validar e reconciliar' }).click()
    await expect(page.getByText(/Autorização validada/)).toBeVisible()
    await expect(page.getByText('Conexão pronta').first()).toBeVisible()
    expect(state.connections).toHaveLength(1)
  })

  test('ação de administrar do limite e diálogo de remoção são acessíveis', async ({ page }) => {
    const state = await installStub(page)
    state.limit = 1
    state.connections = [connection(state, { quality: quality('UPDATED') })]
    await page.goto('/settings/integration')
    await page.getByText('Diagnóstico', { exact: true }).click()

    await page.getByRole('button', { name: 'Administrar conexões' }).click()
    await expect(page).toHaveURL(/settings\/integration/)
    await expect(page.getByRole('heading', { level: 2, name: 'Conexões' })).toBeVisible()

    await page
      .getByRole('button', { name: /^Abrir / })
      .first()
      .click()
    await page.getByRole('button', { name: 'Remover' }).first().click()
    await expect(page.getByRole('dialog', { name: 'Remover conexão' })).toBeVisible()
    const dialogA11y = await new AxeBuilder({ page: page as never })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(dialogA11y.violations).toEqual([])
    await page.getByRole('button', { name: 'Cancelar' }).click()
  })

  test('sessão expirada leva ao login sem reter o código digitado', async ({ page }) => {
    const state = await installStub(page)
    await page.goto('/settings/integration/connect?from=accounts&step=code')

    await page.getByLabel(/Código da conexão/).fill('codigo-sigiloso')
    state.expireSession = true
    await page.getByRole('button', { name: 'Validar e conectar' }).click()

    await expect(page).toHaveURL(/\/login/, { timeout: 10_000 })
    const text = await page.locator('body').innerText()
    expect(text).not.toContain('codigo-sigiloso')
    expect(text).not.toContain('segredo')
  })

  test('wizard é responsivo e operável por teclado em 360 px', async ({ page }) => {
    await installStub(page)
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/settings/integration/connect?from=accounts&step=intro')

    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
    )
    expect(fits).toBe(true)

    await page.getByRole('button', { name: 'Continuar' }).focus()
    await page.keyboard.press('Enter')
    const heading = page.getByRole('heading', { name: 'Informe o código da conexão' })
    await expect(heading).toBeVisible()
    await expect(heading).toBeFocused()
  })

  test('DOM principal não expõe termos técnicos proibidos', async ({ page }) => {
    const state = await installStub(page)
    state.connections = [connection(state, { quality: quality('UPDATED') })]
    await page.goto('/settings/integration')
    await page.getByText('Diagnóstico', { exact: true }).click()

    const text = await page.locator('body').innerText()
    expect(text).not.toMatch(/connect\s*token/i)
    expect(text).not.toMatch(/apiKey/)
    expect(text).not.toMatch(/accountId/)
    expect(text).not.toMatch(/itemId/)
  })

  test('retoma a etapa e o contexto após recarregar, sem reter o código', async ({ page }) => {
    const state = await installStub(page)
    await page.goto('/settings/integration/connect?from=cards&step=code')

    const input = page.getByLabel(/Código da conexão/)
    await input.fill('codigo-nao-enviado')
    await page.reload()

    await expect(page).toHaveURL(/from=cards/)
    await expect(page).toHaveURL(/step=code/)
    await expect(page.getByRole('heading', { name: 'Informe o código da conexão' })).toBeVisible()
    await expect(page.getByLabel(/Código da conexão/)).toHaveValue('')
    expect(state.postedUrls).toHaveLength(0)
    await assertNoSensitiveValues(page, 'codigo-nao-enviado')
  })

  test('página central é responsiva em 390 px e mantém ações visíveis', async ({ page }) => {
    const state = await installStub(page)
    state.connections = [connection(state, { quality: quality('UPDATED') })]
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/settings/integration')
    await page.getByText('Diagnóstico', { exact: true }).click()

    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
    )
    expect(fits).toBe(true)
    await expect(page.getByRole('link', { name: 'Conectar instituição' }).first()).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Conexões' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Abrir / }).first()).toBeVisible()
  })
})
