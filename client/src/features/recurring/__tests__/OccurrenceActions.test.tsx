import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { recurringApi } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { renderWithProviders } from '@/test/render'

import { OccurrenceActions } from '../components/OccurrenceActions'
import { expectCleanCopy, occurrence, preview } from './fixtures'

const CONSEQUENCE = 'Esta conta não entra nas previsões deste mês. Você pode desfazer depois.'

describe('OccurrenceActions', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('pula somente depois de confirmar', async () => {
    const decide = vi.spyOn(recurringApi, 'decide').mockResolvedValue({
      occurrence: { ...occurrence, state: 'SKIPPED' },
      impact: preview.impact,
      returnsToAgenda: false,
    })
    const done = vi.fn()
    renderWithProviders(<OccurrenceActions occurrence={occurrence} onDone={done} />)
    expect(screen.queryByText(CONSEQUENCE)).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Não pagar este mês' }))
    expect(screen.getAllByText(CONSEQUENCE)).toHaveLength(1)
    expect(decide).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Não pagar este mês' }))

    await waitFor(() => expect(done).toHaveBeenCalledWith(preview.impact))
    expect(decide).toHaveBeenCalledWith('occ-1', 'SKIP', 1, expect.any(String))
    expectCleanCopy()
  })

  it('oferece apenas reabrir para a pulada', () => {
    renderWithProviders(<OccurrenceActions occurrence={{ ...occurrence, state: 'SKIPPED' }} />)
    expect(screen.getByRole('button', { name: 'Voltar a prever' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Não pagar este mês' })).not.toBeInTheDocument()
  })

  it.each([
    [true, 'A previsão volta à agenda agora. Você poderá associá-la novamente.'],
    [false, 'O vínculo termina agora e a previsão fica no histórico.'],
  ])('desfaz o vínculo escolhido pela versão (volta à agenda: %s)', async (returns, text) => {
    const undo = vi.spyOn(recurringApi, 'undo').mockResolvedValue({
      matchId: 'match-1',
      matchVersion: 3,
      matchState: 'UNDONE',
      occurrence,
      impact: preview.impact,
      returnsToAgenda: returns,
    })
    renderWithProviders(
      <OccurrenceActions
        occurrence={{ ...occurrence, state: 'MATCHED' }}
        match={{ matchId: 'match-1', version: 2 }}
        returnsToAgendaOnUndo={returns}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer associação' }))
    expect(screen.getByText(text)).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer associação' }))
    await waitFor(() => expect(undo).toHaveBeenCalledWith('match-1', 2, expect.any(String)))
  })

  it('reaproveita a chave ao repetir a intenção depois de resposta perdida', async () => {
    const decide = vi.spyOn(recurringApi, 'decide').mockRejectedValue(ApiError.network(null))
    renderWithProviders(<OccurrenceActions occurrence={{ ...occurrence, state: 'SKIPPED' }} />)

    await userEvent.click(screen.getByRole('button', { name: 'Voltar a prever' }))
    await screen.findByRole('alert')
    await userEvent.click(screen.getByRole('button', { name: 'Voltar a prever' }))

    await waitFor(() => expect(decide).toHaveBeenCalledTimes(2))
    expect(decide.mock.calls[0]?.[3]).toBe(decide.mock.calls[1]?.[3])
    expect(screen.queryByText('Alteração salva.')).not.toBeInTheDocument()
  })
})
