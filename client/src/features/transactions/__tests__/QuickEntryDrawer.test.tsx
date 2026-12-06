import { useState } from 'react'

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { QuickEntryDrawer } from '@/features/transactions/components/QuickEntryDrawer'
import { todayIsoDate } from '@/lib/format'
import { renderWithProviders } from '@/test/render'

const ACCOUNTS = {
  items: [
    {
      id: 'acc-1',
      type: 'CASH',
      origin: 'MANUAL',
      currency: 'BRL',
      currentBalance: '100.00',
      alias: 'Carteira',
      status: 'ACTIVE',
    },
    {
      id: 'acc-2',
      type: 'BANK',
      origin: 'MANUAL',
      currency: 'BRL',
      currentBalance: '500.00',
      alias: 'Conta Casa',
      status: 'ACTIVE',
    },
    {
      id: 'acc-3',
      type: 'BANK',
      origin: 'IMPORTED',
      currency: 'BRL',
      currentBalance: '900.00',
      alias: 'Conta Banco',
      status: 'ACTIVE',
    },
    {
      id: 'acc-4',
      type: 'BANK',
      origin: 'MANUAL',
      currency: 'USD',
      currentBalance: '20.00',
      alias: 'Dólar',
      status: 'ACTIVE',
    },
    {
      id: 'acc-5',
      type: 'BANK',
      origin: 'MANUAL',
      currency: 'BRL',
      currentBalance: '0.00',
      alias: 'Arquivada',
      status: 'INACTIVE',
    },
  ],
}

const CATEGORIES = {
  items: [{ id: 'cat-1', name: 'Alimentação', kind: 'EXPENSE', predefined: true, active: true }],
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>

function stubApi(handler: Handler) {
  const mock = vi.fn((url: string, init: RequestInit) => {
    if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
    if (url.includes('/categories')) return jsonResponse(CATEGORIES)
    if (url.includes('/transactions') && init.method === 'POST') {
      return handler(url, init)
    }
    if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

function Harness({ userId = 'user-1' }: { readonly userId?: string }) {
  const [open, setOpen] = useState(true)
  const [created, setCreated] = useState(0)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir painel
      </button>
      <output aria-label="criações">{created}</output>
      {open ? (
        <QuickEntryDrawer
          open
          userId={userId}
          onClose={() => setOpen(false)}
          onCreated={() => setCreated((value) => value + 1)}
        />
      ) : null}
    </>
  )
}

function renderDrawer() {
  return renderWithProviders(<Harness />, { route: '/dashboard' })
}

async function fillAmountDescription(amount = '12,50', description = 'Café') {
  const user = userEvent.setup()
  await screen.findByRole('option', { name: 'Carteira' })
  await user.selectOptions(screen.getByLabelText('Conta'), 'acc-1')
  await user.type(screen.getByLabelText('Valor (R$)'), amount)
  await user.type(screen.getByLabelText('Descrição'), description)
  return user
}

describe('painel de lançamento rápido', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    window.localStorage.clear()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('abre como diálogo único com data de hoje de São Paulo e despesa padrão', async () => {
    stubApi(() => jsonResponse({ id: 'tx-1' }, 201))
    renderDrawer()

    const dialog = screen.getByRole('dialog', { name: 'Novo lançamento' })
    expect(dialog).toBeVisible()
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Despesa' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Data')).toHaveValue(todayIsoDate())
  })

  it('valida conta, descrição e valor antes de chamar a API', async () => {
    const fetchMock = stubApi(() => jsonResponse({ id: 'tx-1' }, 201))
    const user = userEvent.setup()
    renderDrawer()

    await screen.findByRole('option', { name: 'Carteira' })
    await user.click(screen.getByRole('button', { name: 'Registrar' }))

    expect(await screen.findByText('Selecione a conta.')).toBeInTheDocument()
    expect(screen.getByText('Informe a descrição.')).toBeInTheDocument()
    expect(screen.getByText('Informe um valor diferente de zero.')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([, init]) => init.method === 'POST')).toBe(false)
  })

  it('registra despesa sem categoria e envia chave de idempotência', async () => {
    let posted: Record<string, unknown> | undefined
    let key: string | null = null
    stubApi((_url, init) => {
      posted = JSON.parse(String(init.body)) as Record<string, unknown>
      key = new Headers(init.headers).get('Idempotency-Key')
      return jsonResponse({ id: 'tx-1', type: 'DEBIT' }, 201)
    })
    renderDrawer()
    const user = await fillAmountDescription()

    await user.click(screen.getByRole('button', { name: 'Registrar' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(posted).toEqual({
      accountId: 'acc-1',
      type: 'DEBIT',
      postedOn: todayIsoDate(),
      amount: '12.50',
      description: 'Café',
    })
    expect(key).toBeTruthy()
    expect(screen.getByLabelText('criações')).toHaveTextContent('1')
  })

  it('avisa sobre origem importada antes de salvar', async () => {
    stubApi(() => jsonResponse({ id: 'tx-1' }, 201))
    const user = userEvent.setup()
    renderDrawer()

    await screen.findByRole('option', { name: 'Conta Banco' })
    await user.selectOptions(screen.getByLabelText('Conta'), 'acc-3')

    expect(
      screen.getByText(/o saldo da instituição não é ajustado por lançamentos manuais/i),
    ).toBeVisible()
  })

  it('exige destino próprio, ativo e da mesma moeda na transferência', async () => {
    let posted: Record<string, unknown> | undefined
    stubApi((_url, init) => {
      posted = JSON.parse(String(init.body)) as Record<string, unknown>
      return jsonResponse({ id: 'tx-1', type: 'TRANSFER' }, 201)
    })
    renderDrawer()
    const user = userEvent.setup()

    await screen.findByRole('option', { name: 'Carteira' })
    await user.click(screen.getByRole('button', { name: 'Transferência' }))
    await user.selectOptions(screen.getByLabelText('Conta'), 'acc-1')
    const destination = screen.getByLabelText('Conta de destino')
    expect(within(destination).queryByRole('option', { name: 'Dólar' })).toBeNull()
    expect(within(destination).queryByRole('option', { name: 'Arquivada' })).toBeNull()
    expect(within(destination).queryByRole('option', { name: 'Carteira' })).toBeNull()

    await user.type(screen.getByLabelText('Valor (R$)'), '100,00')
    await user.type(screen.getByLabelText('Descrição'), 'Para poupança')
    await user.selectOptions(destination, 'acc-2')
    await user.click(screen.getByRole('button', { name: 'Registrar' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(posted).toMatchObject({
      accountId: 'acc-1',
      type: 'TRANSFER',
      transferAccountId: 'acc-2',
      amount: '100.00',
    })
  })

  it('repete a mesma intenção após falha de transporte, com mesmo corpo e chave', async () => {
    const requests: Array<{ body: string; key: string | null }> = []
    let calls = 0
    stubApi((_url, init) => {
      calls += 1
      requests.push({
        body: String(init.body),
        key: new Headers(init.headers).get('Idempotency-Key'),
      })
      if (calls === 1) {
        return Promise.reject(new TypeError('Failed to fetch'))
      }
      return jsonResponse({ id: 'tx-1', type: 'DEBIT' }, 201)
    })
    renderDrawer()
    const user = await fillAmountDescription()

    await user.click(screen.getByRole('button', { name: 'Registrar' }))
    const retry = await screen.findByRole('button', { name: 'Repetir envio' })
    expect(screen.getByText(/A resposta não chegou/)).toBeVisible()

    await user.click(retry)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    expect(requests).toHaveLength(2)
    expect(requests[0]?.body).toBe(requests[1]?.body)
    expect(requests[0]?.key).toBeTruthy()
    expect(requests[0]?.key).toBe(requests[1]?.key)
  })

  it('libera uma chave nova para uma compra idêntica após o sucesso', async () => {
    const keys: Array<string | null> = []
    stubApi((_url, init) => {
      keys.push(new Headers(init.headers).get('Idempotency-Key'))
      return jsonResponse({ id: `tx-${keys.length}`, type: 'DEBIT' }, 201)
    })
    renderDrawer()
    const user = await fillAmountDescription()
    await user.click(screen.getByRole('button', { name: 'Registrar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Abrir painel' }))
    await fillAmountDescription()
    await user.click(screen.getByRole('button', { name: 'Registrar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    expect(keys).toHaveLength(2)
    expect(keys[0]).toBeTruthy()
    expect(keys[1]).toBeTruthy()
    expect(keys[0]).not.toBe(keys[1])
  })

  it('mostra conflito do servidor sem repetir automaticamente', async () => {
    let posts = 0
    stubApi(() => {
      posts += 1
      return new Response(
        JSON.stringify({
          type: 'urn:delta-finance:error:idempotency_key_reused',
          title: 'Conflict',
          status: 409,
          code: 'IDEMPOTENCY_KEY_REUSED',
          detail: 'A chave já foi usada com outro conteúdo.',
          requestId: 'req-test',
        }),
        { status: 409, headers: { 'content-type': 'application/problem+json' } },
      )
    })
    renderDrawer()
    const user = await fillAmountDescription()

    await user.click(screen.getByRole('button', { name: 'Registrar' }))

    expect(await screen.findByText('A chave já foi usada com outro conteúdo.')).toBeVisible()
    expect(posts).toBe(1)
    expect(screen.getByRole('dialog')).toBeVisible()
  })

  it('orienta quando não há conta ativa e mantém o registro desabilitado', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/accounts')) {
          return jsonResponse({ items: [ACCOUNTS.items[4]] })
        }
        if (url.includes('/categories')) return jsonResponse(CATEGORIES)
        return jsonResponse({}, 404)
      }),
    )
    renderDrawer()

    expect(await screen.findByText('Nenhuma conta ativa')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Cadastrar conta' })).toHaveAttribute(
      'href',
      '/accounts/new',
    )
    expect(screen.getByRole('button', { name: 'Registrar' })).toBeDisabled()
  })

  it('reabre com a última conta confirmada e descarta uma seleção não confirmada', async () => {
    stubApi(() => jsonResponse({ id: 'tx-1' }, 201))
    renderDrawer()
    const user = await fillAmountDescription()
    await user.click(screen.getByRole('button', { name: 'Registrar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Abrir painel' }))
    await screen.findByRole('option', { name: 'Conta Casa' })
    expect(screen.getByLabelText('Conta')).toHaveValue('acc-1')

    await user.selectOptions(screen.getByLabelText('Conta'), 'acc-2')
    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Abrir painel' }))
    await screen.findByRole('option', { name: 'Conta Casa' })
    expect(screen.getByLabelText('Conta')).toHaveValue('acc-1')
  })

  it('passa o rascunho para o formulário completo sem abrir outro diálogo', async () => {
    stubApi(() => jsonResponse({ id: 'tx-1' }, 201))
    renderDrawer()
    const user = await fillAmountDescription()

    await user.click(screen.getByRole('button', { name: 'Mais opções' }))

    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Despesa' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Conta')).toHaveValue('acc-1')
    expect(screen.getByLabelText('Valor (R$)')).toHaveValue('12,50')
    expect(screen.getByLabelText('Descrição')).toHaveValue('Café')
    expect(screen.getByLabelText('Tipo')).toHaveValue('DEBIT')
  })
})
