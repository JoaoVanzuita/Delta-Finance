import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '@/test/render'

import { RuleList } from '../components/RuleList'
import { expectCleanCopy, rule } from './fixtures'

describe('RuleList', () => {
  it('mostra um estado por regra e só as ações válidas', () => {
    renderWithProviders(
      <RuleList
        rules={[
          rule,
          {
            ...rule,
            id: 'rule-2',
            name: 'Água',
            state: 'PAUSED',
            account: null,
            actions: ['EDIT', 'RESUME', 'END'],
          },
          { ...rule, id: 'rule-3', name: 'Curso', state: 'ENDED', actions: [] },
        ]}
        onEdit={vi.fn()}
        onHistory={vi.fn()}
      />,
    )
    const [active, paused, ended] = screen.getAllByRole('article') as HTMLElement[]
    expect(within(active as HTMLElement).getByText('Ativa')).toBeVisible()
    expect(active).toHaveTextContent('Próxima data: 05/05/2027')
    expect(within(paused as HTMLElement).getByText('Pausada')).toBeVisible()
    expect(paused).toHaveTextContent(
      'A conta bancária foi removida. Escolha outra para retomar a regra.',
    )
    expect(
      within(paused as HTMLElement).getByRole('button', { name: 'Retomar regra' }),
    ).toBeEnabled()
    expect(within(ended as HTMLElement).getByText('Encerrada')).toBeVisible()
    expect(
      within(ended as HTMLElement)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Histórico'])
    expectCleanCopy()
  })
})
