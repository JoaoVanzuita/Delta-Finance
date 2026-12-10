import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { InvestmentPerimeterSuggestions } from '@/features/investments/components/InvestmentPerimeterSuggestions'
import { renderWithProviders } from '@/test/render'

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

describe('perímetro de investimento (R20)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('confirma sozinha a conta única e só pergunta quando há mais de uma', async () => {
    const mock = vi.fn(() => jsonResponse({}))
    vi.stubGlobal('fetch', mock)
    const onConfirmed = vi.fn()
    renderWithProviders(
      <InvestmentPerimeterSuggestions
        onConfirmed={onConfirmed}
        suggestions={{
          items: [
            { connectionId: 'c1', accounts: [{ accountId: 'a1', displayName: 'Conta Única' }] },
            {
              connectionId: 'c2',
              accounts: [
                { accountId: 'a2', displayName: 'Conta Corrente' },
                { accountId: 'a3', displayName: 'Conta Investimento' },
              ],
            },
          ],
        }}
      />,
    )

    await waitFor(() => expect(onConfirmed).toHaveBeenCalledTimes(1))
    const calls = mock.mock.calls as unknown as Array<[string, RequestInit]>
    expect(
      calls.some(([url, init]) => url.endsWith('/accounts/a1/investment') && init.method === 'PUT'),
    ).toBe(true)
    expect(
      calls.some(([url]) => url.includes('/accounts/a2/') || url.includes('/accounts/a3/')),
    ).toBe(false)
    expect(screen.queryByText('Conta Única')).toBeNull()
    expect(screen.getByText('Conta Corrente')).toBeInTheDocument()
    expect(screen.getByText('Conta Investimento')).toBeInTheDocument()
  })
})
