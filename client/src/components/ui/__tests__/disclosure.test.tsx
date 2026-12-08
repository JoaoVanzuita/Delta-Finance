import { useState } from 'react'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { Disclosure } from '@/components/ui/disclosure'

function Harness({
  initialOpen = false,
  children,
  emptyMessage,
}: {
  readonly initialOpen?: boolean
  readonly children?: React.ReactNode
  readonly emptyMessage?: string
}) {
  const [open, setOpen] = useState(initialOpen)
  return (
    <Disclosure
      title="Detalhes técnicos"
      hint="4 itens"
      open={open}
      onOpenChange={setOpen}
      emptyMessage={emptyMessage}
    >
      {children ?? <p>Regra aplicada: Mercado</p>}
    </Disclosure>
  )
}

describe('Disclosure', () => {
  it('começa recolhido, anuncia o estado e revela o conteúdo ao abrir', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const trigger = screen.getByRole('button', { name: /detalhes técnicos/i })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    const region = document.getElementById(trigger.getAttribute('aria-controls') ?? '')
    expect(region).not.toBeNull()
    expect(region).not.toBeVisible()

    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('group', { name: 'Detalhes técnicos' })).toHaveTextContent(
      'Regra aplicada: Mercado',
    )
  })

  it('fecha novamente e preserva o foco no gatilho', async () => {
    const user = userEvent.setup()
    render(<Harness initialOpen />)
    const trigger = screen.getByRole('button', { name: /detalhes técnicos/i })
    const region = document.getElementById(trigger.getAttribute('aria-controls') ?? '')
    expect(region).toBeVisible()
    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(region).not.toBeVisible()
    expect(trigger).toHaveFocus()
  })

  it('mostra estado vazio explícito quando não há conteúdo', async () => {
    const user = userEvent.setup()
    render(
      <Disclosure
        title="Detalhes técnicos"
        open
        onOpenChange={() => {}}
        emptyMessage="Nenhum detalhe técnico registrado."
      />,
    )
    expect(screen.getByRole('group', { name: 'Detalhes técnicos' })).toHaveTextContent(
      'Nenhum detalhe técnico registrado.',
    )
    await user.tab()
    expect(screen.getByRole('button', { name: /detalhes técnicos/i })).toHaveClass('min-h-11')
  })
})
