import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { accountsApi, categoriesApi, recurringApi } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import {
  invalidateInvoiceViews,
  invalidateReconciliationViews,
  invalidateTransactionViews,
  purgeRecurringViews,
} from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'
import { createTestQueryClient, renderWithProviders } from '@/test/render'

import { RecurringPage } from '../pages/RecurringPage'
import { detail, occurrence, rule } from './fixtures'

vi.mock('@/features/auth/hooks/useSession', () => ({
  useSession: () => ({ data: { id: 'user-1' }, isPending: false }),
}))

describe('atualização das previsões', () => {
  beforeEach(() => vi.restoreAllMocks())

  it.each([invalidateTransactionViews, invalidateInvoiceViews, invalidateReconciliationViews])(
    'relê as previsões depois de mudanças no extrato (%o)',
    async (invalidate) => {
      const client = createTestQueryClient()
      client.setDefaultOptions({ queries: { gcTime: Infinity } })
      client.setQueryData(queryKeys.recurringOccurrence('occ-1'), detail())
      await invalidate(client)
      expect(client.getQueryState(queryKeys.recurringOccurrence('occ-1'))?.isInvalidated).toBe(true)
    },
  )

  it('remove o cache das previsões no descarte do extrato', () => {
    const client = createTestQueryClient()
    client.setDefaultOptions({ queries: { gcTime: Infinity } })
    client.setQueryData(queryKeys.recurringOccurrence('occ-1'), detail())
    purgeRecurringViews(client)
    expect(client.getQueryData(queryKeys.recurringOccurrence('occ-1'))).toBeUndefined()
  })

  it('fecha o detalhe e avisa quando o comprovante foi revogado', async () => {
    vi.spyOn(recurringApi, 'settings').mockResolvedValue({
      horizonDays: 90,
      version: 0,
      today: '2027-05-04',
      endsOn: '2027-08-02',
    })
    vi.spyOn(recurringApi, 'rules').mockResolvedValue({ items: [rule], nextCursor: null })
    vi.spyOn(recurringApi, 'agenda').mockResolvedValue({
      items: [{ ...occurrence, state: 'SKIPPED' }],
      nextCursor: null,
      today: '2027-05-04',
      zone: 'America/Sao_Paulo',
      generatedThrough: '2027-08-02',
      coverage: { complete: true, gapFrom: null, gapTo: null },
    })
    vi.spyOn(recurringApi, 'summary').mockResolvedValue({
      scope: 'MONTH_ALL',
      period: '2027-05',
      today: '2027-05-04',
      groups: [],
    })
    vi.spyOn(recurringApi, 'occurrence').mockResolvedValue(
      detail({ occurrence: { ...occurrence, state: 'SKIPPED' } }),
    )
    vi.spyOn(recurringApi, 'decide').mockRejectedValue(
      new ApiError(409, 'RECURRING_RECEIPT_REVOKED', 'x'),
    )
    vi.spyOn(accountsApi, 'accounts').mockResolvedValue({ items: [] })
    vi.spyOn(categoriesApi, 'categories').mockResolvedValue({ items: [] })

    renderWithProviders(<RecurringPage />)
    await userEvent.click(await screen.findByRole('button', { name: /Detalhes: Aluguel/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Reabrir ocorrência' }))

    expect(
      await screen.findByText(
        'Os dados do extrato foram removidos. Consulte o histórico da previsão.',
      ),
    ).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
