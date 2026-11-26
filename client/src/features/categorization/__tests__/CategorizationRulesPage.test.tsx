import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { CategorizationRulesPage } from '@/features/categorization/pages/CategorizationRulesPage'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

const RULE = {
  id: 'rule-1',
  name: 'Padaria',
  matcherKind: 'MERCHANT',
  matcherValue: 'padaria',
  categoryId: 'cat-1',
  categoryName: 'Casa',
  priority: 500,
  definitionVersion: 1,
  active: true,
}

const PREVIEW = {
  id: 'batch-rule',
  mode: 'RULE',
  status: 'PREVIEW',
  categoryId: 'cat-1',
  categoryName: 'Casa',
  ruleId: 'rule-1',
  candidateCount: 2,
  affectedCount: 1,
  protectedCount: 1,
  currencies: [{ key: 'BRL', count: 2, total: '20.00' }],
  statuses: [{ key: 'POSTED', count: 2 }],
  types: [{ key: 'DEBIT', count: 2 }],
  conflicts: [
    {
      ruleId: 'rule-1',
      ruleName: 'Padaria',
      priority: 500,
      matchedCount: 2,
      winnerCount: 2,
      winner: true,
    },
    {
      ruleId: 'rule-2',
      ruleName: 'Mercado',
      priority: 900,
      matchedCount: 1,
      winnerCount: 0,
      winner: false,
    },
  ],
  sample: [{ transactionId: 'tx-1', description: 'Padaria', result: 'PENDING' }],
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function stub(failRules = false) {
  const mock = vi.fn((url: string, init?: RequestInit) => {
    if (url.includes('/auth/csrf')) return new Response(null, { status: 204 })
    if (url.endsWith('/categorization-rules') && (!init?.method || init.method === 'GET')) {
      if (failRules) {
        return jsonResponse(
          {
            type: 'urn:delta-finance:error:internal_error',
            title: 'Service Unavailable',
            status: 503,
            code: 'INTERNAL_ERROR',
            detail: 'Falha ao carregar regras.',
          },
          503,
        )
      }
      return jsonResponse([RULE])
    }
    if (url.endsWith('/categorization-rules/rule-1/preview')) return jsonResponse(PREVIEW)
    if (url.endsWith('/categorization-rules/rule-1/revert')) return jsonResponse({ reverted: 1 })
    if (url.endsWith('/categorization-rules/rule-1') && init?.method === 'PATCH') {
      return jsonResponse({ ...RULE, active: false })
    }
    if (url.includes('/categories')) {
      return jsonResponse({ items: [{ id: 'cat-1', name: 'Casa', kind: 'EXPENSE', active: true }] })
    }
    if (url.includes('/accounts')) return jsonResponse({ items: [] })
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

describe('página de regras', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('lista, testa com conflitos e desativa sem sair da página', async () => {
    const fetchMock = stub()
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    renderWithProviders(<CategorizationRulesPage />)

    expect(await screen.findByText('Padaria')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Testar' }))
    expect(await screen.findByText('Testar regra em transações')).toBeInTheDocument()
    expect(screen.getByText(/Mercado/)).toBeInTheDocument()
    expect(screen.getByText(/Moedas:/).parentElement).toHaveTextContent('BRL')

    const closeButtons = screen.getAllByRole('button', { name: 'Fechar' })
    await user.click(closeButtons[closeButtons.length - 1] as HTMLElement)
    await user.click(screen.getByRole('button', { name: 'Desativar' }))
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/categorization-rules/rule-1',
        expect.objectContaining({ method: 'PATCH' }),
      )
    })
  })

  it('abre o formulário de nova regra e mantém acessibilidade', async () => {
    stub()
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    const { container } = renderWithProviders(<CategorizationRulesPage />)

    await screen.findByText('Padaria')
    await user.click(screen.getByRole('button', { name: 'Nova regra' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('mostra erro acionável quando a lista falha', async () => {
    const fetchMock = stub(true)
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    renderWithProviders(<CategorizationRulesPage />)

    expect(await screen.findByText('Não foi possível carregar as regras')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/categorization-rules')),
      ).toHaveLength(2)
    })
  })
})
