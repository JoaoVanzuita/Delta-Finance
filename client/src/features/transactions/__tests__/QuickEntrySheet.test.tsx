import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { QuickEntrySheet } from '@/features/transactions/components/QuickEntrySheet'
import { renderWithProviders } from '@/test/render'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function stub() {
  const mock = vi.fn((url: string, init: RequestInit = {}) => {
    if (url.endsWith('/transactions') && init.method === 'POST') {
      return jsonResponse({ id: 'new-1' }, 201)
    }
    if (url.endsWith('/accounts')) {
      return jsonResponse({
        items: [
          { id: 'acc-1', alias: 'Conta Casa', currency: 'BRL', status: 'ACTIVE' },
          { id: 'acc-2', alias: 'Reserva', currency: 'BRL', status: 'ACTIVE' },
        ],
      })
    }
    if (url.endsWith('/categories')) {
      return jsonResponse({
        items: [
          { id: 'cat-1', name: 'Mercado', kind: 'EXPENSE', active: true },
          { id: 'cat-2', name: 'Salário', kind: 'INCOME', active: true },
        ],
      })
    }
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

function postedBody(mock: ReturnType<typeof stub>) {
  const call = mock.mock.calls.find(([, init]) => init?.method === 'POST')
  return call ? JSON.parse(String(call[1]?.body)) : null
}

function pointer(kind: 'coarse' | 'fine') {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes(`pointer: ${kind}`),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
}

describe('lançamento rápido', () => {
  beforeEach(() => {
    pointer('coarse')
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('digita no teclado, escolhe a categoria e envia direction OUT', async () => {
    const mock = stub()
    const user = userEvent.setup()
    renderWithProviders(<QuickEntrySheet onClose={vi.fn()} />)

    await user.click(await screen.findByRole('button', { name: 'Mercado' }))
    for (const key of ['4', '2', '9', '0'])
      await user.click(screen.getByRole('button', { name: key }))
    await user.selectOptions(screen.getByLabelText('Conta'), 'acc-1')
    await user.click(screen.getByRole('button', { name: 'Registrar' }))

    await waitFor(() => expect(postedBody(mock)).not.toBeNull())
    const body = postedBody(mock)
    expect(body).toMatchObject({
      direction: 'OUT',
      amount: '42.90',
      accountId: 'acc-1',
      categoryId: 'cat-1',
      description: 'Mercado',
    })
    expect(body.type).toBeUndefined()
  })

  it('Entrada mostra categorias de receita e envia direction IN', async () => {
    const mock = stub()
    const user = userEvent.setup()
    renderWithProviders(<QuickEntrySheet onClose={vi.fn()} />)

    await user.click(await screen.findByRole('radio', { name: 'Entrada' }))
    expect(screen.queryByRole('button', { name: 'Mercado' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Salário' }))
    await user.click(screen.getByRole('button', { name: '5' }))
    await user.click(screen.getByRole('button', { name: '00' }))
    await user.selectOptions(screen.getByLabelText('Conta'), 'acc-1')
    await user.click(screen.getByRole('button', { name: 'Registrar' }))

    await waitFor(() => expect(postedBody(mock)).not.toBeNull())
    expect(postedBody(mock)).toMatchObject({ direction: 'IN', amount: '5.00' })
  })

  it('Transferência exige destino e envia direction TRANSFER', async () => {
    const mock = stub()
    const user = userEvent.setup()
    renderWithProviders(<QuickEntrySheet onClose={vi.fn()} />)

    await user.click(await screen.findByRole('radio', { name: 'Transferência' }))
    await user.click(screen.getByRole('button', { name: '1' }))
    await user.click(screen.getByRole('button', { name: '00' }))
    await user.selectOptions(screen.getByLabelText('De'), 'acc-1')
    await user.click(screen.getByRole('button', { name: 'Registrar' }))
    expect(await screen.findByText(/conta de destino/i)).toBeVisible()
    expect(postedBody(mock)).toBeNull()

    await user.selectOptions(screen.getByLabelText('Para'), 'acc-2')
    await user.click(screen.getByRole('button', { name: 'Registrar' }))
    await waitFor(() => expect(postedBody(mock)).not.toBeNull())
    expect(postedBody(mock)).toMatchObject({
      direction: 'TRANSFER',
      accountId: 'acc-1',
      transferAccountId: 'acc-2',
    })
  })

  it('recusa valor zero e guarda data e notas em "Mais opções"', async () => {
    const mock = stub()
    const user = userEvent.setup()
    renderWithProviders(<QuickEntrySheet onClose={vi.fn()} />)

    await screen.findByRole('button', { name: 'Mercado' })
    expect(screen.queryByLabelText('Data')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Registrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Digite um valor.')
    expect(postedBody(mock)).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Mais opções' }))
    expect(screen.getByLabelText('Data')).toBeVisible()
    expect(screen.getByLabelText('Notas')).toBeVisible()
  })

  it('com mouse não mostra o teclado e aceita digitar o valor', async () => {
    stub()
    pointer('fine')
    const user = userEvent.setup()
    renderWithProviders(<QuickEntrySheet onClose={vi.fn()} />)

    await screen.findByRole('button', { name: 'Mercado' })
    expect(screen.queryByRole('group', { name: 'Teclado numérico' })).not.toBeInTheDocument()
    const field = screen.getByLabelText('Valor')
    expect(field).toHaveFocus()
    await user.type(field, '4290')
    expect(field).toHaveValue('42,90')
    await user.type(field, '{Backspace}')
    expect(field).toHaveValue('4,29')
  })

  it('com toque mostra o teclado numérico', async () => {
    stub()
    renderWithProviders(<QuickEntrySheet onClose={vi.fn()} />)
    await screen.findByRole('button', { name: 'Mercado' })
    expect(screen.getByRole('group', { name: 'Teclado numérico' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Valor')).not.toBeInTheDocument()
  })
})
