import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { recurringApi, type RecurringHistoryEntry } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

import { RuleHistory } from '../components/RuleHistory'
import { expectCleanCopy, rule } from './fixtures'

const entry: RecurringHistoryEntry = {
  id: 'h-1',
  at: '2027-05-07T12:00:00Z',
  actor: 'SYSTEM',
  action: 'MATCH_INVALIDATED',
  version: 2,
  effectiveOn: null,
  reason: 'SOURCE_DISCARDED',
  occurrenceId: 'occ-1',
  expectedOn: '2027-05-05',
  transaction: { id: 'tx-1', postedOn: null, amount: null, description: null },
  terms: null,
}

describe('RuleHistory', () => {
  it('mostra decisão, motivo e data sem códigos nem campos expurgados', async () => {
    vi.spyOn(recurringApi, 'history').mockResolvedValue({ items: [entry], nextCursor: null })
    renderWithProviders(<RuleHistory rule={rule} onClose={vi.fn()} />)

    expect(await screen.findByText('Associação invalidada')).toBeVisible()
    expect(screen.getByText('Os dados do extrato foram removidos')).toBeVisible()
    expect(screen.getByRole('dialog')).toHaveTextContent('Decisão em 07/05/2027')
    expect(screen.getByRole('dialog').textContent).not.toMatch(/SOURCE_|MATCH_|R\$/)
    expectCleanCopy(screen.getByRole('dialog'))
  })

  it('rotula cada decisão uma vez, com o lançamento escolhido', async () => {
    const chosen = {
      id: 'tx-2',
      postedOn: '2027-05-06',
      amount: '-980.00',
      description: 'Débito sintético',
    }
    vi.spyOn(recurringApi, 'history').mockResolvedValue({
      items: [
        { ...entry, id: 'h-2', action: 'SUGGESTION_IGNORED', reason: null, transaction: chosen },
        { ...entry, id: 'h-3', action: 'MATCH_UNDONE', reason: null, transaction: null },
      ],
      nextCursor: null,
    })
    renderWithProviders(<RuleHistory rule={{ ...rule, account: null }} onClose={vi.fn()} />)

    expect(await screen.findAllByText('Sugestão ignorada')).toHaveLength(1)
    expect(screen.getAllByText('Associação desfeita')).toHaveLength(1)
    expect(screen.getByRole('link', { name: /Débito sintético/ })).toHaveAttribute(
      'href',
      '/transactions?transactionId=tx-2',
    )
    expect(
      screen.getByText('A conta bancária foi removida. Escolha outra para retomar a regra.'),
    ).toBeVisible()
  })
})
