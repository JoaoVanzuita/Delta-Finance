import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'

import { ConnectInstitutionLink } from '@/features/integration/components/ConnectInstitutionLink'
import { expectNoA11yViolations } from '@/test/axe'

describe('ConnectInstitutionLink', () => {
  it('usa o rótulo “Conectar instituição” e preserva a origem', () => {
    render(
      <MemoryRouter>
        <ConnectInstitutionLink from="accounts" />
      </MemoryRouter>,
    )

    const link = screen.getByRole('link', { name: 'Conectar instituição' })
    expect(link).toHaveAttribute('href', '/settings/integration/connect?from=accounts&step=intro')
  })

  it('não coloca dado sensível na URL', () => {
    render(
      <MemoryRouter>
        <ConnectInstitutionLink from="dashboard" />
      </MemoryRouter>,
    )
    const href = screen.getByRole('link', { name: 'Conectar instituição' }).getAttribute('href')
    expect(href).not.toMatch(/itemId|secret|token|accountId/i)
  })

  it('não tem violações de acessibilidade', async () => {
    render(
      <MemoryRouter>
        <ConnectInstitutionLink from="cards" />
      </MemoryRouter>,
    )
    await expectNoA11yViolations()
  })
})
