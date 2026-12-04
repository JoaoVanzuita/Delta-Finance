import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { recurringApi } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

import { RuleLifecycle } from '../components/RuleLifecycle'
import { expectCleanCopy, rule } from './fixtures'

describe('RuleLifecycle', () => {
  beforeEach(() => vi.restoreAllMocks())

  it.each([
    [
      'Pausar regra',
      'PAUSE',
      'As previsões abertas de hoje em diante saem da agenda. Você pode retomar a regra depois.',
    ],
    [
      'Encerrar regra',
      'END',
      'As previsões abertas de hoje em diante saem da agenda e o histórico continua disponível. O encerramento é imediato e definitivo.',
    ],
  ])('%s explica o alcance e devolve o foco ao cancelar', async (label, action, text) => {
    const lifecycle = vi.spyOn(recurringApi, 'lifecycle').mockResolvedValue(rule)
    renderWithProviders(<RuleLifecycle rule={rule} />)
    const trigger = screen.getByRole('button', { name: label })

    await userEvent.click(trigger)
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription(text)
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(lifecycle).not.toHaveBeenCalled()

    await userEvent.click(trigger)
    await userEvent.click(screen.getAllByRole('button', { name: label }).at(-1) as HTMLElement)
    await waitFor(() =>
      expect(lifecycle).toHaveBeenCalledWith('rule-1', action, 1, expect.any(String)),
    )
    expectCleanCopy()
  })

  it('não oferece retomada para a encerrada', () => {
    renderWithProviders(<RuleLifecycle rule={{ ...rule, state: 'ENDED', actions: [] }} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
