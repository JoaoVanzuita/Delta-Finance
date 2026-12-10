import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CardCycleSettings } from '@/features/invoices/components/CardCycleSettings'
import { renderWithProviders } from '@/test/render'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('configuração do ciclo do cartão', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('mostra estado de cartão sem ciclo e salva valores válidos', async () => {
    const fetchMock = vi.fn((url: string, init: RequestInit) => {
      if (url.includes('/cards/acc-1/profile') && init.method === 'PUT') {
        return jsonResponse({
          accountId: 'acc-1',
          closingDay: 5,
          dueDay: 15,
          creditLimit: '1000.00',
          creditBalance: '0.00',
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderWithProviders(<CardCycleSettings accountId="acc-1" profile={null} />)

    expect(screen.getByText(/ainda não tem ciclo configurado/i)).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Dia de fechamento'))
    await user.type(screen.getByLabelText('Dia de fechamento'), '5')
    await user.clear(screen.getByLabelText('Dia de vencimento'))
    await user.type(screen.getByLabelText('Dia de vencimento'), '15')
    await user.type(screen.getByLabelText('Limite (R$)'), '1000,00')
    await user.click(screen.getByRole('button', { name: 'Salvar ciclo' }))

    expect(await screen.findByText('Ciclo do cartão atualizado.')).toBeInTheDocument()
    const putCall = fetchMock.mock.calls.find(([, init]) => init.method === 'PUT')
    expect(putCall).toBeDefined()
    expect(JSON.parse(String(putCall?.[1].body))).toMatchObject({
      closingDay: 5,
      dueDay: 15,
      creditLimit: '1000.00',
    })
  })

  it('valida dia 1–31 e limite não negativo antes de chamar a API', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderWithProviders(<CardCycleSettings accountId="acc-1" profile={null} />)

    await user.clear(screen.getByLabelText('Dia de fechamento'))
    await user.type(screen.getByLabelText('Dia de fechamento'), '0')
    await user.click(screen.getByRole('button', { name: 'Salvar ciclo' }))
    expect(
      await screen.findByText('O dia de fechamento deve estar entre 1 e 31.'),
    ).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Dia de fechamento'))
    await user.type(screen.getByLabelText('Dia de fechamento'), '5')
    await user.type(screen.getByLabelText('Limite (R$)'), '-1')
    await user.click(screen.getByRole('button', { name: 'Salvar ciclo' }))
    expect(await screen.findByText('O limite deve ser maior ou igual a zero.')).toBeInTheDocument()

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('editaFinalDoCartao', async () => {
    const fetchMock = vi.fn((_url: string, _init: RequestInit) =>
      jsonResponse({
        accountId: 'acc-1',
        closingDay: 10,
        dueDay: 20,
        creditBalance: '0.00',
        last4: '5614',
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    renderWithProviders(
      <CardCycleSettings
        accountId="acc-1"
        profile={{
          accountId: 'acc-1',
          closingDay: 10,
          dueDay: 20,
          creditBalance: '0.00',
          last4: '3940',
        }}
      />,
    )
    const field = screen.getByLabelText('Final do cartão')

    await user.clear(field)
    await user.type(field, '56a4')
    await user.click(screen.getByRole('button', { name: 'Salvar ciclo' }))
    expect(await screen.findByText('Informe os 4 últimos dígitos.')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()

    await user.clear(field)
    await user.type(field, '5614')
    await user.click(screen.getByRole('button', { name: 'Salvar ciclo' }))
    expect(await screen.findByText('Ciclo do cartão atualizado.')).toBeInTheDocument()
    const putCall = fetchMock.mock.calls.find(([, init]) => init.method === 'PUT')
    expect(JSON.parse(String(putCall?.[1].body))).toMatchObject({ last4: '5614' })
  })

  it('pré-carrega o perfil existente', () => {
    renderWithProviders(
      <CardCycleSettings
        accountId="acc-1"
        profile={{
          accountId: 'acc-1',
          closingDay: 10,
          dueDay: 20,
          creditLimit: '2500.00',
          creditBalance: '15.00',
        }}
      />,
    )

    expect(screen.getByLabelText('Dia de fechamento')).toHaveValue(10)
    expect(screen.getByLabelText('Dia de vencimento')).toHaveValue(20)
    expect(screen.getByLabelText('Limite (R$)')).toHaveValue('2500.00')
  })

  it('hidrata quando o perfil chega depois da montagem', () => {
    const { rerender } = renderWithProviders(<CardCycleSettings accountId="acc-1" profile={null} />)

    expect(screen.getByLabelText('Dia de fechamento')).toHaveValue(1)
    expect(screen.getByLabelText('Dia de vencimento')).toHaveValue(1)

    rerender(
      <CardCycleSettings
        accountId="acc-1"
        profile={{
          accountId: 'acc-1',
          closingDay: 12,
          dueDay: 25,
          creditLimit: '3200.00',
          creditBalance: '0.00',
        }}
      />,
    )

    expect(screen.getByLabelText('Dia de fechamento')).toHaveValue(12)
    expect(screen.getByLabelText('Dia de vencimento')).toHaveValue(25)
    expect(screen.getByLabelText('Limite (R$)')).toHaveValue('3200.00')
  })

  it('dispensa a configuração de datas quando o ciclo oficial está completo', async () => {
    const fetchMock = vi.fn((url: string, init: RequestInit) => {
      if (url.includes('/cards/acc-1/profile') && init.method === 'PUT') {
        return jsonResponse({
          accountId: 'acc-1',
          closingDay: 10,
          dueDay: 20,
          creditLimit: '3000.00',
          creditBalance: '0.00',
          cycleSource: 'PROVIDER',
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderWithProviders(
      <CardCycleSettings
        accountId="acc-1"
        profile={{
          accountId: 'acc-1',
          closingDay: 10,
          dueDay: 20,
          creditLimit: '2500.00',
          creditBalance: '0.00',
          creditLimitSource: 'PROVIDER',
          cycleSource: 'PROVIDER',
        }}
      />,
    )

    expect(screen.queryByLabelText('Dia de fechamento')).not.toBeInTheDocument()
    expect(screen.getByText(/informados pela instituição/)).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Limite (R$)'))
    await user.type(screen.getByLabelText('Limite (R$)'), '3000,00')
    await user.click(screen.getByRole('button', { name: 'Salvar limite' }))

    const putCall = fetchMock.mock.calls.find(([, init]) => init.method === 'PUT')
    expect(JSON.parse(String(putCall?.[1].body))).toMatchObject({
      closingDay: 10,
      dueDay: 20,
      creditLimit: '3000.00',
    })
  })

  it('mostra os dias editáveis quando o ciclo é manual', () => {
    renderWithProviders(
      <CardCycleSettings
        accountId="acc-1"
        profile={{
          accountId: 'acc-1',
          closingDay: 10,
          dueDay: 20,
          creditLimit: '2500.00',
          creditBalance: '0.00',
          cycleSource: 'USER',
        }}
      />,
    )

    expect(screen.getByLabelText('Dia de fechamento')).toHaveValue(10)
    expect(screen.getByLabelText('Dia de vencimento')).toHaveValue(20)
    expect(screen.getByRole('button', { name: 'Salvar ciclo' })).toBeInTheDocument()
  })

  it('não sobrescreve edição do usuário em refetch com o mesmo perfil', async () => {
    const user = userEvent.setup()
    const profile = {
      accountId: 'acc-1',
      closingDay: 10,
      dueDay: 20,
      creditLimit: '2500.00',
      creditBalance: '15.00',
    }
    const { rerender } = renderWithProviders(
      <CardCycleSettings accountId="acc-1" profile={profile} />,
    )

    await user.clear(screen.getByLabelText('Dia de fechamento'))
    await user.type(screen.getByLabelText('Dia de fechamento'), '7')

    rerender(<CardCycleSettings accountId="acc-1" profile={{ ...profile }} />)

    expect(screen.getByLabelText('Dia de fechamento')).toHaveValue(7)
  })
})
