import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ConnectionCreatedBanner } from '@/features/integration/components/ConnectionCreatedBanner'
import { expectNoA11yViolations } from '@/test/axe'

describe('ConnectionCreatedBanner', () => {
  it('confirma a conexão e informa a importação em segundo plano', () => {
    render(<ConnectionCreatedBanner connectionId="conn-1" onDismiss={vi.fn()} />)

    expect(screen.getByText('Instituição conectada')).toBeInTheDocument()
    expect(
      screen.getByText(/importação inicial pode continuar em segundo plano/),
    ).toBeInTheDocument()
    expect(screen.getByText(/sem prometer tempo real/)).toBeInTheDocument()
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })

  it('oferece “Ver resultado” e dispensa sem storage', async () => {
    const onDismiss = vi.fn()
    const onViewResult = vi.fn()
    render(
      <ConnectionCreatedBanner
        connectionId="conn-1"
        onDismiss={onDismiss}
        onViewResult={onViewResult}
      />,
    )

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Ver resultado' }))
    expect(onViewResult).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Dispensar' }))
    expect(onDismiss).toHaveBeenCalled()
    expect(localStorage.length).toBe(0)
  })

  it('não tem violações de acessibilidade', async () => {
    const { container } = render(<ConnectionCreatedBanner onDismiss={vi.fn()} />)
    await expectNoA11yViolations(container)
  })
})
