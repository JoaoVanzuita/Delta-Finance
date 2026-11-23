import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ConnectionLimitNotice } from '@/features/integration/components/ConnectionLimitNotice'
import { expectNoA11yViolations } from '@/test/axe'

describe('ConnectionLimitNotice', () => {
  it('mostra quantidade usada, limite e data de referência sem confundir com contas', () => {
    render(<ConnectionLimitNotice used={2} limit={5} checkedAt="2026-11-22" />)

    expect(screen.getByText('2 de 5 conexões da modalidade Meu Pluggy')).toBeInTheDocument()
    expect(
      screen.getByText(/não se confunde com a quantidade de contas ou cartões/),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Limite atingido/)).not.toBeInTheDocument()
  })

  it('usa a variante compacta e expõe ação quando o limite é atingido', () => {
    render(
      <ConnectionLimitNotice
        used={5}
        limit={5}
        checkedAt="2026-11-22"
        compact
        action={<button type="button">Administrar conexões</button>}
      />,
    )

    expect(screen.getByText(/Limite atingido/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Administrar conexões' })).toBeInTheDocument()
  })

  it('mantém compatibilidade com a prop legada count', () => {
    render(<ConnectionLimitNotice count={1} limit={5} checkedAt="2026-11-22" />)
    expect(screen.getByText('1 de 5 conexões da modalidade Meu Pluggy')).toBeInTheDocument()
  })

  it('não tem violações de acessibilidade', async () => {
    render(<ConnectionLimitNotice used={1} limit={5} checkedAt="2026-11-22" compact />)
    await expectNoA11yViolations()
  })
})
