import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { IdentificationQueue } from '../components/IdentificationQueue'
import { expectCleanCopy, occurrence } from './fixtures'

describe('IdentificationQueue', () => {
  it('lista só as abertas, com um título e sem badge coletivo por linha', async () => {
    const search = vi.fn()
    render(
      <IdentificationQueue
        occurrences={[
          occurrence,
          { ...occurrence, id: 'occ-2', name: 'Salário', state: 'MATCHED' },
          { ...occurrence, id: 'occ-3', name: 'Luz', state: 'SKIPPED' },
        ]}
        onSearch={search}
      />,
    )
    expect(screen.getAllByText('Aguardando identificação')).toHaveLength(1)
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: /Procurar no extrato: Aluguel/ }))
    expect(search).toHaveBeenCalledWith(occurrence)
    expectCleanCopy()
  })

  it('explica o vazio com o próximo passo', () => {
    render(<IdentificationQueue occurrences={[]} onSearch={vi.fn()} />)
    expect(screen.getByText(/então confira outro mês/)).toBeVisible()
  })
})
