import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BatchPreviewDialog } from '@/features/transactions/components/BatchPreviewDialog'
import { renderWithProviders } from '@/test/render'

const BATCH = {
  id: 'batch-1',
  mode: 'SELECTION',
  status: 'PREVIEW',
  categoryId: 'cat-1',
  categoryName: 'Casa',
  candidateCount: 2,
  affectedCount: 2,
  protectedCount: 0,
  overrideCount: 1,
  appliedCount: 0,
  failedCount: 0,
  previewExpiresAt: '2026-11-24T23:59:59Z',
  sample: [
    {
      transactionId: 'tx-1',
      description: 'Mercado',
      accountName: 'Conta Casa',
      amount: '-10.00',
      currency: 'BRL',
      postedOn: '2026-10-20',
      result: 'PENDING',
      previousCategoryId: 'cat-2',
      previousCategoryName: 'Casa',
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

type BatchFixture = Omit<typeof BATCH, 'sample'> & {
  sample: ((typeof BATCH.sample)[number] & { errorCode?: string })[]
  similarityCriterion?: string
  currencies?: { key: string; count: number; total: string }[]
}

function stub(batch: BatchFixture = BATCH) {
  const mock = vi.fn((url: string, _init?: RequestInit) => {
    if (url.includes('/preview')) return jsonResponse(batch)
    if (url.endsWith('/apply'))
      return jsonResponse({
        ...batch,
        status: 'APPLIED',
        appliedCount: 2,
        sample: batch.sample.map((item) => ({ ...item, result: 'APPLIED' })),
      })
    if (url.endsWith('/undo'))
      return jsonResponse({
        ...batch,
        status: 'REVERTED',
        sample: batch.sample.map((item) => ({ ...item, result: 'REVERTED' })),
      })
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

describe('preview de lote', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('mostra o conjunto e aplica exatamente o preview', async () => {
    const fetchMock = stub()
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    renderWithProviders(
      <BatchPreviewDialog
        open
        request={{ mode: 'SELECTION', categoryId: 'cat-1', transactionIds: ['tx-1'] }}
        onClose={vi.fn()}
      />,
    )

    expect(await screen.findByText('Mercado')).toBeInTheDocument()
    expect(screen.getByText(/categoria anterior: Casa/)).toBeInTheDocument()
    expect(screen.getAllByText('2').length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: /Confirmar 2 alterações/ }))
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/transactions/category-batches/batch-1/apply',
        expect.objectContaining({ method: 'POST' }),
      )
    })
    expect(await screen.findByRole('button', { name: 'Desfazer' })).toBeInTheDocument()
    expect(await screen.findByText('APPLIED')).toBeInTheDocument()
  })

  it('mantém a lista completa presa ao lote aplicado após a prévia ser recriada', async () => {
    let previewCalls = 0
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/preview')) {
        previewCalls++
        return jsonResponse(previewCalls === 1 ? BATCH : { ...BATCH, id: 'batch-2' })
      }
      if (url.endsWith('/apply')) {
        return jsonResponse({
          ...BATCH,
          status: 'APPLIED',
          appliedCount: 2,
          sample: BATCH.sample.map((item) => ({ ...item, result: 'APPLIED' })),
        })
      }
      if (url.includes('/items')) {
        const batchId = url.includes('batch-2') ? 'batch-2' : 'batch-1'
        return jsonResponse({
          items: [
            {
              ...BATCH.sample[0],
              result: batchId === 'batch-1' ? 'APPLIED' : 'PENDING',
            },
          ],
          hasMore: false,
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    renderWithProviders(
      <BatchPreviewDialog
        open
        request={{ mode: 'SELECTION', categoryId: 'cat-1', transactionIds: ['tx-1'] }}
        onClose={vi.fn()}
      />,
    )

    await screen.findByText('Mercado')
    await user.click(screen.getByRole('button', { name: /Confirmar 2 alterações/ }))
    await screen.findByRole('button', { name: 'Desfazer' })
    await waitFor(() => expect(previewCalls).toBeGreaterThanOrEqual(2))
    await user.click(screen.getByRole('button', { name: 'Ver lista completa' }))

    expect(await screen.findByText('APPLIED')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/batch-1/items'))).toBe(true)
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/batch-2/items'))).toBe(false)
  })

  it('mostra o alvo de análise, o já no alvo e envia o estado pretendido', async () => {
    const analysisBatch = {
      ...BATCH,
      mode: 'SET_EXCLUDED',
      categoryId: null,
      categoryName: null,
      targetExcludedFromAnalysis: true,
      affectedCount: 1,
      protectedCount: 1,
      sample: [
        { ...BATCH.sample[0], previousExcludedFromAnalysis: false },
        {
          ...BATCH.sample[0],
          transactionId: 'tx-2',
          description: 'Já ignorada',
          result: 'IGNORED_PROTECTED',
          errorCode: 'ALREADY_IN_STATE',
          previousExcludedFromAnalysis: true,
        },
      ],
    } as unknown as BatchFixture
    const fetchMock = stub(analysisBatch)
    renderWithProviders(
      <BatchPreviewDialog
        open
        request={{
          mode: 'SET_EXCLUDED',
          targetExcludedFromAnalysis: true,
          selectionMode: 'SELECTION',
          transactionIds: ['tx-1', 'tx-2'],
        }}
        onClose={vi.fn()}
      />,
    )

    expect(await screen.findByText(/Estado: ignorar nas análises/)).toBeInTheDocument()
    expect(screen.getByText('Já nesse estado')).toBeInTheDocument()
    expect(screen.getByText(/análise anterior: incluída/)).toBeInTheDocument()
    const previewCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/preview'))
    expect(String(previewCall?.[1]?.body)).toContain('"targetExcludedFromAnalysis":true')
  })

  it('desfaz dentro da janela e mostra o resultado', async () => {
    const fetchMock = stub()
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    renderWithProviders(
      <BatchPreviewDialog
        open
        request={{ mode: 'SELECTION', categoryId: 'cat-1', transactionIds: ['tx-1'] }}
        onClose={vi.fn()}
      />,
    )
    await screen.findByText('Mercado')
    await user.click(screen.getByRole('button', { name: /Confirmar 2 alterações/ }))
    await user.click(await screen.findByRole('button', { name: 'Desfazer' }))
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/transactions/category-batches/batch-1/undo',
        expect.objectContaining({ method: 'POST' }),
      )
    })
    expect(await screen.findByText(/Reversão concluída para todo o lote/)).toBeInTheDocument()
  })

  it('mostra o critério determinístico da prévia de semelhantes', async () => {
    stub({
      ...BATCH,
      mode: 'SIMILAR',
      similarityCriterion:
        'Mesmo estabelecimento/descrição normalizada "mercado central", mesma conta e tipo DEBIT',
    })
    renderWithProviders(
      <BatchPreviewDialog
        open
        request={{ mode: 'SIMILAR', categoryId: 'cat-1', referenceTransactionId: 'tx-1' }}
        onClose={vi.fn()}
      />,
    )

    expect(await screen.findByText(/Critério de semelhança/)).toBeInTheDocument()
    expect(screen.getByText(/Mesmo estabelecimento\/descrição normalizada/)).toBeInTheDocument()
  })

  it('exibe motivo humano para transação protegida', async () => {
    stub({
      ...BATCH,
      protectedCount: 1,
      affectedCount: 1,
      sample: [
        {
          ...BATCH.sample[0]!,
          result: 'IGNORED_PROTECTED',
          errorCode: 'CATEGORY_NATURE_CONFLICT',
        },
      ],
    })
    renderWithProviders(
      <BatchPreviewDialog
        open
        request={{ mode: 'SELECTION', categoryId: 'cat-1', transactionIds: ['tx-1'] }}
        onClose={vi.fn()}
      />,
    )

    expect(await screen.findByText(/Categoria incompatível com a natureza/)).toBeInTheDocument()
    expect(screen.queryByText('CATEGORY_NATURE_CONFLICT')).not.toBeInTheDocument()
  })

  it('exige inclusão explícita de transações com override', async () => {
    stub()
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    renderWithProviders(
      <BatchPreviewDialog
        open
        request={{ mode: 'SELECTION', categoryId: 'cat-1', transactionIds: ['tx-1'] }}
        onClose={vi.fn()}
      />,
    )
    expect(await screen.findByText(/Incluir 1 transação/)).toBeInTheDocument()
  })

  it('mostra moedas agrupadas sem converter nem somar', async () => {
    stub({
      ...BATCH,
      currencies: [
        { key: 'BRL', count: 2, total: '30.00' },
        { key: 'USD', count: 1, total: '20.00' },
      ],
    })
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    renderWithProviders(
      <BatchPreviewDialog
        open
        request={{ mode: 'ALL_FILTER', categoryId: 'cat-1', q: 'mercado' }}
        onClose={vi.fn()}
      />,
    )

    expect(await screen.findByText(/BRL \(2\)/)).toBeInTheDocument()
    expect(screen.getByText(/USD \(1\)/)).toBeInTheDocument()
    // As moedas permanecem separadas; nenhum total somado entre elas é exibido.
    expect(screen.queryByText(/50,00/)).not.toBeInTheDocument()
  })
})
