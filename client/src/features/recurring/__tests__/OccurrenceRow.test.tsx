import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { OccurrenceRow } from '../components/OccurrenceRow'
import { OCCURRENCE_STATES } from '../labels'
import { expectCleanCopy, occurrence } from './fixtures'

describe('OccurrenceRow', () => {
  it.each(Object.entries(OCCURRENCE_STATES))('mostra um único estado para %s', (state, label) => {
    render(
      <OccurrenceRow
        occurrence={{ ...occurrence, state: state as typeof occurrence.state }}
        onAction={vi.fn()}
      />,
    )

    expect(screen.getAllByText(label)).toHaveLength(1)
    for (const other of Object.values(OCCURRENCE_STATES).filter((value) => value !== label)) {
      expect(screen.queryByText(other)).not.toBeInTheDocument()
    }
    expect(screen.getAllByText('05/05/2027')).toHaveLength(1)
    expect(
      screen.getByRole('button', {
        name: new RegExp(`^Detalhes: Aluguel, 05/05/2027, ${label}, `),
      }),
    ).toBeEnabled()
    expect(document.querySelector('svg.lucide-chevron-right')).not.toBeNull()
    expect(document.body.textContent).not.toContain(state)
    expectCleanCopy()
  })

  it('distingue valor estimado, em aberto e zero comprovado', () => {
    const { rerender } = render(
      <OccurrenceRow occurrence={{ ...occurrence, amountMode: 'VARIABLE' }} onAction={vi.fn()} />,
    )
    expect(screen.getByText('Valor estimado')).toBeInTheDocument()

    rerender(
      <OccurrenceRow
        occurrence={{ ...occurrence, amountMode: 'VARIABLE', amount: null }}
        onAction={vi.fn()}
      />,
    )
    expect(screen.getByText('Valor em aberto')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('R$')
  })
})
