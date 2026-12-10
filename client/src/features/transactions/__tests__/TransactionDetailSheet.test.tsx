import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { TransactionDetailSheet } from '@/features/transactions/components/TransactionDetailSheet'
import type { Transaction } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

const TRANSACTION = {
  id: 'tx-1',
  accountId: 'acc-1',
  categoryId: 'cat-1',
  categoryName: 'Casa',
  categorySource: 'USER_OVERRIDE',
  categoryRuleId: 'rule-9',
  categoryRuleName: 'Regra Padaria',
  categoryRuleVersion: 2,
  categoryRulePriority: 700,
  categoryRuleMatcherKind: 'MERCHANT',
  categoryRuleMatcherValue: 'padaria',
  categoryRuleCurrentVersion: 3,
  providerCategory: 'Food and drink',
  externalIdMasked: '1234',
  source: 'IMPORTED',
  type: 'DEBIT',
  status: 'POSTED',
  postedOn: '2026-10-20',
  amount: '-45.00',
  currency: 'BRL',
  description: 'Padaria',
  descriptionSource: 'PADARIA ORIGINAL',
  amountSource: '-45.00',
  editedFields: ['category'],
  reconciliationState: 'NONE',
  excludedFromAnalysis: false,
  suggestedCategoryId: 'cat-2',
  suggestedCategoryName: 'Feira',
  suggestionReason: 'Regra Mercado',
  suggestionRuleId: 'rule-1',
  suggestionRuleVersion: 1,
} as Transaction

const HISTORY = {
  items: [
    {
      id: 'history-1',
      changedAt: '2026-10-21T12:00:00Z',
      origin: 'BATCH',
      oldCategoryId: null,
      oldCategoryName: null,
      newCategoryId: 'cat-1',
      newCategoryName: 'Casa',
      categorySourceAfter: 'USER_OVERRIDE',
      reason: 'Correção em lote',
    },
  ],
  hasMore: false,
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function stub() {
  const mock = vi.fn((url: string, init: RequestInit) => {
    if (url.includes('/category-history')) return jsonResponse(HISTORY)
    if (url.endsWith('/transactions/tx-1') && init.method === 'PATCH') {
      return jsonResponse({ ...TRANSACTION, categoryId: null })
    }
    if (url.endsWith('/transactions/tx-1')) return jsonResponse(TRANSACTION)
    if (url.includes('/categories')) {
      return jsonResponse({
        items: [
          { id: 'cat-1', name: 'Casa', kind: 'EXPENSE', active: true },
          { id: 'cat-2', name: 'Feira', kind: 'EXPENSE', active: true },
        ],
      })
    }
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

async function expandTechnical(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /detalhes técnicos/i }))
}

describe('detalhe da transação', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('mostra categoria, conta, data, valor e notas na primeira camada', async () => {
    stub()
    renderWithProviders(
      <TransactionDetailSheet
        open
        transaction={TRANSACTION}
        onClose={vi.fn()}
        onCorrect={vi.fn()}
        accountName="Conta Casa"
      />,
    )

    expect(await screen.findByText('Padaria')).toBeInTheDocument()
    expect(screen.getByText('Conta Casa')).toBeInTheDocument()
    expect(screen.getAllByText(/20\/10\/2026/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/R\$ 45,00/).length).toBeGreaterThan(0)
    expect(screen.getByText('Notas')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Conta nos gastos' })).toBeChecked()
    expect(screen.getAllByText('Categoria').length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /detalhes técnicos/i })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    // Nada de jargão na primeira camada: proveniência e regra ficam recolhidas.
    expect(screen.getByText('Food and drink')).not.toBeVisible()
    expect(screen.getByText(/prioridade 700/)).not.toBeVisible()
  })

  it('revela proveniência, regra, sugestão e histórico no bloco recolhido', async () => {
    stub()
    const user = userEvent.setup()
    renderWithProviders(
      <TransactionDetailSheet
        open
        transaction={TRANSACTION}
        onClose={vi.fn()}
        onCorrect={vi.fn()}
        accountName="Conta Casa"
      />,
    )

    await expandTechnical(user)
    expect(screen.getByRole('button', { name: /detalhes técnicos/i })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(await screen.findByText('Correção manual')).toBeInTheDocument()
    expect(screen.getByText('Food and drink')).toBeInTheDocument()
    expect(screen.getByText(/Regra Padaria/)).toBeInTheDocument()
    expect(screen.getByText(/prioridade 700/)).toBeInTheDocument()
    expect(screen.getByText(/Condição correspondida/)).toBeInTheDocument()
    expect(screen.getByText(/“padaria”/)).toBeInTheDocument()
    expect(screen.getByText(/Regra alterada/)).toBeInTheDocument()
    expect(screen.getByText('1234')).toBeInTheDocument()
    expect(screen.queryByText(/tx-1/)).not.toBeInTheDocument()
    expect(screen.getAllByText(/Feira/).length).toBeGreaterThan(0)
    expect(screen.getByText('Categoria sugerida')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Histórico de categoria/ })).toBeInTheDocument()
    expect(await screen.findByText(/Lote confirmado/)).toBeInTheDocument()
    expect(screen.getByText(/Motivo: Correção em lote/)).toBeInTheDocument()
    expect(screen.getByText(/Dados de correção/)).toBeInTheDocument()
  })

  it('mostra estado vazio explícito quando não há detalhe técnico', async () => {
    const manual = {
      ...TRANSACTION,
      source: 'MANUAL',
      categorySource: undefined,
      categoryRuleId: undefined,
      categoryRuleName: undefined,
      providerCategory: undefined,
      descriptionSource: undefined,
      amountSource: undefined,
      externalIdMasked: undefined,
      suggestedCategoryId: undefined,
      suggestedCategoryName: undefined,
      suggestionReason: undefined,
      reconciliationState: undefined,
      invoiceId: undefined,
      relatedTransactionId: undefined,
      editedFields: [],
    } as Transaction
    const mock = vi.fn((url: string) => {
      if (url.includes('/category-history')) return jsonResponse({ items: [], hasMore: false })
      if (url.endsWith('/transactions/tx-1')) return jsonResponse(manual)
      if (url.includes('/categories')) return jsonResponse({ items: [] })
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', mock)
    const user = userEvent.setup()
    renderWithProviders(
      <TransactionDetailSheet
        open
        transaction={manual}
        onClose={vi.fn()}
        onCorrect={vi.fn()}
        accountName="Conta Casa"
      />,
    )

    await expandTechnical(user)
    expect(
      screen.getByText('Nenhum detalhe técnico registrado para este lançamento.'),
    ).toBeInTheDocument()
  })

  it('mantém os valores ocultos na primeira camada e no detalhe técnico', async () => {
    window.localStorage.setItem('delta.dashboard.visibility.teste', 'true')
    stub()
    const user = userEvent.setup()
    renderWithProviders(
      <ValueVisibilityProvider namespace="teste">
        <TransactionDetailSheet
          open
          transaction={TRANSACTION}
          onClose={vi.fn()}
          onCorrect={vi.fn()}
          accountName="Conta Casa"
        />
      </ValueVisibilityProvider>,
    )

    expect((await screen.findAllByText('R$ ••••')).length).toBeGreaterThan(0)
    await expandTechnical(user)
    expect(screen.getAllByText('R$ ••••').length).toBeGreaterThan(1)
    expect(screen.getAllByLabelText('Valor oculto').length).toBeGreaterThan(0)
    expect(screen.queryByText(/45,00/)).not.toBeInTheDocument()
    window.localStorage.removeItem('delta.dashboard.visibility.teste')
  })

  it('reverte pelo PATCH e preserva o histórico', async () => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const fetchMock = stub()
    const user = userEvent.setup()
    renderWithProviders(
      <TransactionDetailSheet
        open
        transaction={TRANSACTION}
        onClose={vi.fn()}
        onCorrect={vi.fn()}
        accountName="Conta Casa"
      />,
    )

    await expandTechnical(user)
    await user.click(await screen.findByRole('button', { name: 'Reverter' }))
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/transactions/tx-1',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ clearCategory: true }),
        }),
      )
    })
  })

  it('liga e desliga "Conta nos gastos" pelo PUT /analysis', async () => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const excluded = { ...TRANSACTION, excludedFromAnalysis: true } as Transaction
    const mock = vi.fn((url: string) => {
      if (url.includes('/category-history')) return jsonResponse(HISTORY)
      if (url.endsWith('/analysis'))
        return jsonResponse({ ...TRANSACTION, excludedFromAnalysis: false })
      if (url.endsWith('/transactions/tx-1')) return jsonResponse(excluded)
      if (url.includes('/categories')) {
        return jsonResponse({
          items: [{ id: 'cat-1', name: 'Casa', kind: 'EXPENSE', active: true }],
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', mock)
    const user = userEvent.setup()
    renderWithProviders(
      <TransactionDetailSheet
        open
        transaction={excluded}
        onClose={vi.fn()}
        onCorrect={vi.fn()}
        accountName="Conta Casa"
      />,
    )

    const toggle = await screen.findByRole('switch', { name: 'Conta nos gastos' })
    expect(toggle).not.toBeChecked()
    await user.click(toggle)
    await waitFor(() => {
      expect(mock).toHaveBeenCalledWith(
        '/api/v1/transactions/tx-1/analysis',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ counts: true }),
        }),
      )
    })
  })

  it('oferece "É entre minhas contas" em transferência, com a contraparte', async () => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const transfer = {
      ...TRANSACTION,
      type: 'TRANSFER',
      counterpartTransactionId: 'tx-9',
    } as Transaction
    const mock = vi.fn((url: string) => {
      if (url.includes('/category-history')) return jsonResponse(HISTORY)
      if (url.endsWith('/analysis'))
        return jsonResponse({ ...transfer, excludedFromAnalysis: true })
      if (url.endsWith('/transactions/tx-1')) return jsonResponse(transfer)
      if (url.includes('/categories')) return jsonResponse({ items: [] })
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', mock)
    const user = userEvent.setup()
    renderWithProviders(
      <TransactionDetailSheet open transaction={transfer} onClose={vi.fn()} onCorrect={vi.fn()} />,
    )

    await user.click(await screen.findByRole('button', { name: 'É entre minhas contas' }))
    await waitFor(() => {
      expect(mock).toHaveBeenCalledWith(
        '/api/v1/transactions/tx-1/analysis',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ counts: false, ownTransfer: { counterpartId: 'tx-9' } }),
        }),
      )
    })
  })

  it('mostra erro acionável quando o detalhe falha', async () => {
    const mock = vi.fn((url: string) => {
      if (url.includes('/category-history')) return jsonResponse({ items: [], hasMore: false })
      if (url.endsWith('/transactions/tx-1')) {
        return jsonResponse(
          {
            type: 'about:blank',
            title: 'Erro',
            status: 500,
            code: 'INTERNAL_ERROR',
            detail: 'Falha temporária',
          },
          500,
        )
      }
      if (url.includes('/categories')) return jsonResponse({ items: [] })
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', mock)
    const user = userEvent.setup()
    renderWithProviders(
      <TransactionDetailSheet
        open
        transaction={TRANSACTION}
        onClose={vi.fn()}
        onCorrect={vi.fn()}
        accountName="Conta Casa"
      />,
    )

    expect(await screen.findByText('Não foi possível carregar os detalhes')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    await waitFor(() => {
      expect(
        mock.mock.calls.filter(([url]) => String(url).endsWith('/transactions/tx-1')).length,
      ).toBeGreaterThan(1)
    })
  })

  it('mostra o vínculo automático e desfaz pelo “Não é”', async () => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const matched = {
      ...TRANSACTION,
      matching: {
        kind: 'TRANSFER',
        origin: 'AUTO',
        matchId: 'match-1',
        actions: ['UNDO'],
        reviewOptions: [],
      },
    } satisfies Transaction
    const mock = vi.fn((url: string, init: RequestInit) => {
      if (url.includes('/category-history')) return jsonResponse(HISTORY)
      if (url.endsWith('/internal-matches/match-1/undo') && init.method === 'POST') {
        return jsonResponse({ ...matched, matching: null })
      }
      if (url.includes('/categories')) {
        return jsonResponse({
          items: [{ id: 'cat-1', name: 'Casa', kind: 'EXPENSE', active: true }],
        })
      }
      if (url.endsWith('/transactions/tx-1')) return jsonResponse(matched)
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', mock)
    const user = userEvent.setup()
    renderWithProviders(
      <TransactionDetailSheet
        open
        transaction={matched}
        onClose={vi.fn()}
        onCorrect={vi.fn()}
        accountName="Conta Casa"
      />,
    )

    expect(await screen.findByText('Entre suas contas')).toBeInTheDocument()
    expect(screen.getByText('Reconhecida automaticamente')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Não é' }))
    await waitFor(() => {
      expect(mock).toHaveBeenCalledWith(
        '/api/v1/internal-matches/match-1/undo',
        expect.objectContaining({ method: 'POST' }),
      )
    })
  })
})
