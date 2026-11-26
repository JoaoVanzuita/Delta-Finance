import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RulePreviewDialog } from '@/features/categorization/components/RulePreviewDialog'
import { renderWithProviders } from '@/test/render'

const BATCH = {
  id: 'batch-rule',
  mode: 'RULE',
  status: 'PREVIEW',
  categoryId: 'cat-1',
  categoryName: 'Casa',
  candidateCount: 3,
  affectedCount: 2,
  protectedCount: 1,
  currencies: [{ key: 'BRL', count: 3, total: '30.00' }],
  statuses: [{ key: 'POSTED', count: 3 }],
  types: [{ key: 'DEBIT', count: 3 }],
  conflicts: [
    {
      ruleId: 'rule-1',
      ruleName: 'Padaria',
      priority: 500,
      specificity: 1,
      matchedCount: 3,
      winnerCount: 3,
      winner: true,
      winnerReason: 'maior prioridade',
    },
  ],
  sample: [
    {
      transactionId: 'tx-1',
      description: 'Padaria',
      result: 'PENDING',
      currency: 'BRL',
      previousCategoryId: 'cat-2',
      previousCategoryName: 'Padaria antiga',
      previousCategorySource: 'PROVIDER',
    },
  ],
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function stub(partial = false) {
  const mock = vi.fn((url: string) => {
    if (url.includes('/auth/csrf')) return new Response(null, { status: 204 })
    if (url.includes('/categorization-rules/rule-1/preview')) return jsonResponse(BATCH)
    if (url.endsWith('/apply'))
      return jsonResponse({
        ...BATCH,
        status: partial ? 'PARTIAL' : 'APPLIED',
        appliedCount: partial ? 1 : 2,
        failedCount: partial ? 1 : 0,
      })
    if (url.endsWith('/revert')) return jsonResponse({ reverted: 1 })
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

describe('preview de regra', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('mostra contagem, protegidos e moedas antes de aplicar', async () => {
    stub()
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    renderWithProviders(<RulePreviewDialog ruleId="rule-1" onClose={vi.fn()} />)

    expect(await screen.findByText(/Moedas:/)).toBeInTheDocument()
    expect(screen.getByText(/Moedas:/).parentElement).toHaveTextContent('BRL')
    expect(screen.getByText('Protegidos')).toBeInTheDocument()
    expect(screen.getByText('1')).toBeInTheDocument()
    expect(screen.getByText(/Categoria de destino:/).closest('p')).toHaveTextContent('Casa')
    expect(screen.getByText(/categoria anterior: Padaria antiga/)).toHaveTextContent('Provedor')
    expect(screen.getByText(/especificidade 1/)).toHaveTextContent('maior prioridade')
    expect(screen.getByRole('button', { name: /Aplicar a 2 transação/ })).toBeInTheDocument()
  })

  it('aplica e reverte pela própria regra', async () => {
    const fetchMock = stub()
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    renderWithProviders(<RulePreviewDialog ruleId="rule-1" onClose={vi.fn()} />)

    await user.click(await screen.findByRole('button', { name: /Aplicar a 2 transação/ }))
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/transactions/category-batches/batch-rule/apply',
        expect.objectContaining({ method: 'POST' }),
      )
    })
    await user.click(screen.getByRole('button', { name: 'Reverter aplicação' }))
    expect(await screen.findByText(/1 transação\(ões\) revertida/)).toBeInTheDocument()
  })

  it('mantém a lista completa presa ao lote aplicado após recriar a prévia', async () => {
    let previewCalls = 0
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/categorization-rules/rule-1/preview')) {
        previewCalls++
        return jsonResponse(previewCalls === 1 ? BATCH : { ...BATCH, id: 'batch-rule-2' })
      }
      if (url.endsWith('/apply'))
        return jsonResponse({
          ...BATCH,
          status: 'APPLIED',
          appliedCount: 2,
          sample: BATCH.sample.map((item) => ({ ...item, result: 'APPLIED' })),
        })
      if (url.includes('/items'))
        return jsonResponse({
          items: [
            {
              ...BATCH.sample[0],
              result: url.includes('batch-rule-2') ? 'PENDING' : 'APPLIED',
            },
          ],
          hasMore: false,
        })
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    renderWithProviders(<RulePreviewDialog ruleId="rule-1" onClose={vi.fn()} />)

    await user.click(await screen.findByRole('button', { name: /Aplicar a 2 transação/ }))
    await screen.findByText(/2 aplicada/)
    await waitFor(() => expect(previewCalls).toBeGreaterThanOrEqual(2))
    await user.click(screen.getByRole('button', { name: 'Ver lista completa' }))

    expect(await screen.findByText(/APPLIED/)).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/batch-rule/items'))).toBe(
      true,
    )
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/batch-rule-2/items'))).toBe(
      false,
    )
  })

  it('mostra falhas parciais e permite repetir apenas os falhos', async () => {
    const fetchMock = stub(true)
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    renderWithProviders(<RulePreviewDialog ruleId="rule-1" onClose={vi.fn()} />)

    await user.click(await screen.findByRole('button', { name: /Aplicar a 2 transação/ }))
    expect(await screen.findByText(/1 aplicada\(s\), 1 falha\(s\)/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Repetir 1 falha(s)' }))
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(([url]) =>
          String(url).endsWith('/transactions/category-batches/batch-rule/apply'),
        ),
      ).toHaveLength(2)
    })
  })
})
