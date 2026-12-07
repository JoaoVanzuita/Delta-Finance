import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { TransactionDetailDrawer } from '@/features/transactions/components/TransactionDetailDrawer'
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

describe('detalhe da transação', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('explica proveniência, sugestão e histórico sem expor ID integral', async () => {
    stub()
    renderWithProviders(
      <TransactionDetailDrawer
        open
        transaction={TRANSACTION}
        onClose={vi.fn()}
        onCorrect={vi.fn()}
        accountName="Conta Casa"
        categoryName="Casa"
      />,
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
    expect(screen.getByText(/Feira/)).toBeInTheDocument()
    expect(screen.getByText('Categoria sugerida')).toBeInTheDocument()
    expect(await screen.findByText(/Sem categoria → Casa/)).toBeInTheDocument()
    expect(screen.getByText(/Lote confirmado/)).toBeInTheDocument()
    expect(screen.getByText(/Motivo: Correção em lote/)).toBeInTheDocument()
  })

  it('reverte pelo PATCH e preserva o histórico', async () => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const fetchMock = stub()
    const user = userEvent.setup()
    renderWithProviders(
      <TransactionDetailDrawer
        open
        transaction={TRANSACTION}
        onClose={vi.fn()}
        onCorrect={vi.fn()}
        accountName="Conta Casa"
        categoryName="Casa"
      />,
    )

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

  it('inclui novamente pela ação inversa e reaproveita a invalidação', async () => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const excluded = { ...TRANSACTION, excludedFromAnalysis: true } as Transaction
    const mock = vi.fn((url: string) => {
      if (url.includes('/category-history')) return jsonResponse(HISTORY)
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
      <TransactionDetailDrawer
        open
        transaction={excluded}
        onClose={vi.fn()}
        onCorrect={vi.fn()}
        accountName="Conta Casa"
        categoryName="Casa"
      />,
    )

    expect(await screen.findByText('Ignorada nas análises')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Incluir nas análises' }))
    await waitFor(() => {
      expect(mock).toHaveBeenCalledWith(
        '/api/v1/transactions/tx-1',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ excludedFromAnalysis: false }),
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
      <TransactionDetailDrawer
        open
        transaction={TRANSACTION}
        onClose={vi.fn()}
        onCorrect={vi.fn()}
        accountName="Conta Casa"
        categoryName="Casa"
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
      <TransactionDetailDrawer
        open
        transaction={matched}
        onClose={vi.fn()}
        onCorrect={vi.fn()}
        accountName="Conta Casa"
        categoryName="Casa"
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

  it('oferece aplicar a semelhantes e criar regra a partir da correção', async () => {
    stub()
    const onApplySimilar = vi.fn()
    const onCreateRule = vi.fn()
    const user = userEvent.setup()
    renderWithProviders(
      <TransactionDetailDrawer
        open
        transaction={TRANSACTION}
        onClose={vi.fn()}
        onCorrect={vi.fn()}
        onApplySimilar={onApplySimilar}
        onCreateRule={onCreateRule}
        accountName="Conta Casa"
        categoryName="Casa"
      />,
    )

    await user.click(
      await screen.findByRole('button', { name: 'Aplicar a transações semelhantes' }),
    )
    await user.click(screen.getByRole('button', { name: 'Criar regra' }))
    expect(onApplySimilar).toHaveBeenCalledWith(expect.objectContaining({ id: 'tx-1' }))
    expect(onCreateRule).toHaveBeenCalledWith(expect.objectContaining({ id: 'tx-1' }))
  })
})
