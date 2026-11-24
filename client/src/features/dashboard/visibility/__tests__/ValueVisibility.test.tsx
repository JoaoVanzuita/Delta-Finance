import { useState } from 'react'

import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  HIDDEN_VALUE_LABEL,
  MASKED_MONEY,
  MoneyText,
  useValueVisibility,
  ValueVisibilityProvider,
} from '@/features/dashboard/visibility'
import { renderWithProviders } from '@/test/render'

function VisibilityProbe() {
  const { namespace, hidden, toggle, formatMoney, formatCompact, accessibleValue } =
    useValueVisibility()
  const [drawerOpen, setDrawerOpen] = useState(false)
  return (
    <div>
      <p data-testid="namespace">{namespace}</p>
      <button type="button" aria-pressed={hidden} onClick={toggle}>
        {hidden ? 'Mostrar valores' : 'Ocultar valores'}
      </button>
      <p data-testid="money">
        <MoneyText value="1234.56" />
      </p>
      <p data-testid="compact">{formatCompact(1234)}</p>
      <p data-testid="accessible">{accessibleValue('R$ 1.234,56')}</p>
      <p data-testid="non-money">32,5% das despesas · 3 lançamentos</p>
      <button type="button" onClick={() => setDrawerOpen((current) => !current)}>
        Alternar drawer
      </button>
      {drawerOpen ? (
        <div role="dialog" aria-label="Detalhamento">
          <p data-testid="drawer-money">
            <MoneyText value="220.00" />
          </p>
        </div>
      ) : null}
      <table>
        <caption>Tabela de teste</caption>
        <tbody>
          <tr>
            <td data-testid="table-money">
              <MoneyText value="100.00" />
            </td>
          </tr>
        </tbody>
      </table>
      <p data-testid="formatted">{formatMoney('42.00')}</p>
    </div>
  )
}

function renderProbe(namespace = 'user-1') {
  return renderWithProviders(
    <ValueVisibilityProvider namespace={namespace}>
      <VisibilityProbe />
    </ValueVisibilityProvider>,
    { route: '/dashboard' },
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('ocultação de valores do dashboard', () => {
  it('mascara texto, tabela e nomes acessíveis sem esconder percentuais e contagens', async () => {
    const user = userEvent.setup()
    renderProbe()

    expect(screen.getByTestId('money')).toHaveTextContent(/R\$\s*1\.234,56/)
    await user.click(screen.getByRole('button', { name: 'Ocultar valores' }))

    expect(screen.getByRole('button', { name: 'Mostrar valores' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByTestId('money')).toHaveTextContent(MASKED_MONEY)
    expect(screen.getByTestId('money')).not.toHaveTextContent('1.234,56')
    expect(screen.getAllByLabelText(HIDDEN_VALUE_LABEL).length).toBeGreaterThan(0)
    expect(screen.getByTestId('table-money')).toHaveTextContent(MASKED_MONEY)
    expect(screen.getByTestId('formatted')).toHaveTextContent(MASKED_MONEY)
    expect(screen.getByTestId('accessible')).toHaveTextContent(HIDDEN_VALUE_LABEL)
    expect(screen.getByTestId('non-money')).toHaveTextContent('32,5% das despesas · 3 lançamentos')
  })

  it('cobre representação compacta e mantém drawer aberto ao alternar', async () => {
    const user = userEvent.setup()
    renderProbe()

    await user.click(screen.getByRole('button', { name: 'Alternar drawer' }))
    expect(screen.getByRole('dialog', { name: 'Detalhamento' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ocultar valores' }))
    expect(screen.getByRole('dialog', { name: 'Detalhamento' })).toBeInTheDocument()
    expect(screen.getByTestId('compact')).toHaveTextContent(MASKED_MONEY)
    expect(screen.getByTestId('drawer-money')).toHaveTextContent(MASKED_MONEY)
  })

  it('restaura a preferência local por usuário e não dispara rede ao alternar', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    const { unmount } = renderProbe('user-1')

    await user.click(screen.getByRole('button', { name: 'Ocultar valores' }))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(window.localStorage.getItem('delta.dashboard.visibility.user-1')).toBe('true')
    unmount()

    renderProbe('user-1')
    expect(screen.getByTestId('money')).toHaveTextContent(MASKED_MONEY)
    expect(screen.getByRole('button', { name: 'Mostrar valores' })).toBeInTheDocument()

    const other = renderProbe('user-2')
    expect(screen.getAllByTestId('money')[1]).toHaveTextContent(/R\$\s*1\.234,56/)
    other.unmount()
  })

  it('deriva o namespace do usuário autenticado, sem compartilhar entre duas sessões', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (String(url).includes('/auth/me')) {
        return Promise.resolve(
          new Response(JSON.stringify({ id: 'user-a', username: 'alice' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        )
      }
      return Promise.resolve(new Response('{}', { status: 404 }))
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    const first = renderWithProviders(
      <ValueVisibilityProvider>
        <VisibilityProbe />
      </ValueVisibilityProvider>,
      { route: '/dashboard' },
    )
    await waitFor(() => expect(screen.getByTestId('namespace')).toHaveTextContent('user-a'))
    await user.click(screen.getByRole('button', { name: 'Ocultar valores' }))
    expect(window.localStorage.getItem('delta.dashboard.visibility.user-a')).toBe('true')
    first.unmount()

    fetchMock.mockImplementation((url: string) => {
      if (String(url).includes('/auth/me')) {
        return Promise.resolve(
          new Response(JSON.stringify({ id: 'user-b', username: 'bob' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        )
      }
      return Promise.resolve(new Response('{}', { status: 404 }))
    })
    renderWithProviders(
      <ValueVisibilityProvider>
        <VisibilityProbe />
      </ValueVisibilityProvider>,
      { route: '/dashboard' },
    )
    await waitFor(() => expect(screen.getByTestId('namespace')).toHaveTextContent('user-b'))
    expect(screen.getByTestId('money')).toHaveTextContent(/R\$\s*1\.234,56/)
  })

  it('desativa e restaura os valores imediatamente sem refetch', async () => {
    const user = userEvent.setup()
    renderProbe()

    await user.click(screen.getByRole('button', { name: 'Ocultar valores' }))
    expect(screen.getByTestId('money')).toHaveTextContent(MASKED_MONEY)
    await user.click(screen.getByRole('button', { name: 'Mostrar valores' }))
    expect(screen.getByTestId('money')).toHaveTextContent(/R\$\s*1\.234,56/)
    expect(screen.queryByLabelText(HIDDEN_VALUE_LABEL)).not.toBeInTheDocument()
  })
})
