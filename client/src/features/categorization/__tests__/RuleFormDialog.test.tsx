import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RuleFormDialog } from '@/features/categorization/components/RuleFormDialog'
import type { CategorizationRule } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function stub(status = 200) {
  const mock = vi.fn((url: string, init: RequestInit) => {
    if (url.includes('/categorization-rules') && init.method === 'POST') {
      if (status !== 200) {
        return jsonResponse(
          {
            type: 'about:blank',
            title: 'Conflito',
            status,
            code: 'RULE_NO_CONDITION',
            detail: 'A regra precisa de ao menos uma condição.',
          },
          status,
        )
      }
      return jsonResponse({ id: 'rule-1', name: 'Padaria', categoryId: 'cat-1' }, 201)
    }
    if (url.includes('/categorization-rules/rule-1') && init.method === 'PATCH') {
      return jsonResponse({ id: 'rule-1', name: 'Padaria', categoryId: 'cat-1', active: false })
    }
    if (url.includes('/categories')) {
      return jsonResponse({ items: [{ id: 'cat-1', name: 'Casa', kind: 'EXPENSE', active: true }] })
    }
    if (url.includes('/accounts')) {
      return jsonResponse({
        items: [
          {
            id: 'acc-1',
            type: 'BANK',
            origin: 'MANUAL',
            alias: 'Conta Casa',
            currency: 'BRL',
            currentBalance: '0.00',
            status: 'ACTIVE',
          },
        ],
      })
    }
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

describe('formulário de regra', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('exige nome, categoria e ao menos uma condição', async () => {
    stub()
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    renderWithProviders(<RuleFormDialog onClose={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: 'Salvar regra' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Informe o nome e a categoria')
  })

  it('envia a regra e fecha somente após persistência', async () => {
    const fetchMock = stub()
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    const onClose = vi.fn()
    renderWithProviders(<RuleFormDialog onClose={onClose} />)

    await screen.findByRole('option', { name: 'Casa' })
    await user.type(screen.getByLabelText('Nome'), 'Padaria')
    await user.selectOptions(screen.getByLabelText('Categoria de destino'), 'cat-1')
    await user.type(screen.getByLabelText('Texto da condição'), 'padaria central')
    await user.click(screen.getByRole('button', { name: 'Salvar regra' }))

    await vi.waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/categorization-rules',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('mostra o erro do servidor sem fechar', async () => {
    stub(409)
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    const onClose = vi.fn()
    renderWithProviders(<RuleFormDialog onClose={onClose} />)

    await screen.findByRole('option', { name: 'Casa' })
    await user.type(screen.getByLabelText('Nome'), 'Padaria')
    await user.selectOptions(screen.getByLabelText('Categoria de destino'), 'cat-1')
    await user.type(screen.getByLabelText('Texto da condição'), 'padaria')
    await user.click(screen.getByRole('button', { name: 'Salvar regra' }))

    expect(await screen.findByText('A regra precisa de ao menos uma condição.')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('envia active=false ao criar uma regra desativada', async () => {
    const fetchMock = stub()
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    renderWithProviders(<RuleFormDialog onClose={vi.fn()} />)

    await screen.findByRole('option', { name: 'Casa' })
    await user.type(screen.getByLabelText('Nome'), 'Padaria inativa')
    await user.selectOptions(screen.getByLabelText('Categoria de destino'), 'cat-1')
    await user.type(screen.getByLabelText('Texto da condição'), 'padaria')
    await user.click(screen.getByRole('checkbox', { name: 'Regra ativa' }))
    await user.click(screen.getByRole('button', { name: 'Salvar regra' }))

    await vi.waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url]) => String(url).endsWith('/categorization-rules')),
      ).toBe(true),
    )
    const post = fetchMock.mock.calls.find(
      ([url, init]) => String(url).endsWith('/categorization-rules') && init?.method === 'POST',
    )
    expect(JSON.parse(String(post?.[1]?.body)).active).toBe(false)
  })

  it('preserva regra apenas por conta e não envia matcher vazio', async () => {
    const fetchMock = stub()
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    const onClose = vi.fn()
    renderWithProviders(
      <RuleFormDialog
        rule={
          {
            id: 'rule-1',
            name: 'Conta apenas',
            matcherKind: null,
            matcherValue: null,
            categoryId: 'cat-1',
            accountId: 'acc-1',
            transactionType: 'DEBIT',
            priority: 500,
            definitionVersion: 1,
            active: true,
          } as unknown as CategorizationRule
        }
        onClose={onClose}
      />,
    )

    await screen.findByRole('option', { name: 'Casa' })
    await user.click(screen.getByRole('button', { name: 'Salvar regra' }))
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled())
    const patch = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).includes('/categorization-rules/rule-1') && init?.method === 'PATCH',
    )
    const body = JSON.parse(String(patch?.[1]?.body))
    expect(body.matcherKind).toBeUndefined()
    expect(body.matcherValue).toBeUndefined()
    expect(body.accountId).toBe('acc-1')
  })

  it('preserva o estado inativo ao editar a regra', async () => {
    const fetchMock = stub()
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    const onClose = vi.fn()
    renderWithProviders(
      <RuleFormDialog
        rule={{
          id: 'rule-1',
          name: 'Padaria',
          matcherKind: 'TOKEN',
          matcherValue: 'padaria',
          categoryId: 'cat-1',
          priority: 500,
          definitionVersion: 1,
          active: false,
        }}
        onClose={onClose}
      />,
    )

    await screen.findByRole('option', { name: 'Casa' })
    await user.click(screen.getByRole('button', { name: 'Salvar regra' }))
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled())
    const patch = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).includes('/categorization-rules/rule-1') && init?.method === 'PATCH',
    )
    expect(patch).toBeTruthy()
    expect(JSON.parse(String(patch?.[1]?.body)).active).toBe(false)
  })
})
