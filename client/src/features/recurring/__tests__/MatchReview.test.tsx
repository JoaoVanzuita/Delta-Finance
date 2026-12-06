import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { recurringApi, type RecurringCandidatePage } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { renderWithProviders } from '@/test/render'

import { MatchResult } from '../components/MatchResult'
import { MatchReview } from '../components/MatchReview'
import { detail, expectCleanCopy, occurrence, preview, transaction } from './fixtures'

const twin = { ...transaction, id: 'tx-2', postedOn: '2027-05-04' }

const page: RecurringCandidatePage = {
  items: [
    { transaction, reasons: [], divergences: [] },
    { transaction: twin, reasons: [], divergences: [] },
  ],
  nextCursor: null,
  from: '2027-05-02',
  to: '2027-05-08',
  extract: null,
}

function setup(candidates: RecurringCandidatePage = page) {
  vi.spyOn(recurringApi, 'occurrence').mockResolvedValue(detail())
  vi.spyOn(recurringApi, 'candidates').mockResolvedValue(candidates)
  const handlers = { onClose: vi.fn(), onConfirmed: vi.fn(), onSourcePurged: vi.fn() }
  renderWithProviders(<MatchReview occurrenceId="occ-1" {...handlers} />)
  return handlers
}

async function chooseSecond() {
  const radios = await screen.findAllByRole('radio')
  await userEvent.click(radios[1] as HTMLElement)
  await userEvent.click(screen.getByRole('button', { name: 'Ver prévia' }))
}

describe('MatchReview', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('não pré-seleciona entre homônimos e confirma o escolhido', async () => {
    const previewCall = vi
      .spyOn(recurringApi, 'preview')
      .mockResolvedValue({ ...preview, transaction: twin })
    const confirm = vi.spyOn(recurringApi, 'confirm').mockResolvedValue({
      match: { matchId: 'match-1', version: 1, transactionId: 'tx-2' },
      occurrence: { ...occurrence, state: 'MATCHED' },
      transaction: twin,
      impact: preview.impact,
    })
    const handlers = setup()

    const radios = await screen.findAllByRole('radio')
    expect(radios).toHaveLength(2)
    radios.forEach((radio) => expect(radio).not.toBeChecked())
    expect(screen.getByRole('button', { name: 'Ver prévia' })).toBeDisabled()
    await chooseSecond()
    expect(previewCall).toHaveBeenCalledWith('occ-1', 'tx-2', 'SUGGESTED')

    const dialog = screen.getByRole('dialog')
    const forecast = within(dialog).getByRole('region', { name: 'Conta fixa' })
    const extract = await within(dialog).findByRole('region', { name: 'Extrato' })
    expect(within(forecast).getAllByText('Sem correspondência')).toHaveLength(1)
    expect(within(forecast).getByText('05/05/2027')).toBeVisible()
    expect(within(forecast).getByText(/1\.000,00/)).toBeVisible()
    expect(extract).toHaveTextContent('Efetivado · 04/05/2027 · Conta principal')
    expect(within(dialog).getAllByText(/980,00/)).toHaveLength(1)
    expect(within(dialog).getByText(/^Todas as previsões de maio/)).toBeVisible()
    expect(within(dialog).getByText(/1\.200,00 → R\$\s200,00/)).toBeVisible()
    expect(dialog).toHaveTextContent(/R\$\s20,00 a menos que o previsto/)
    expect(confirm).not.toHaveBeenCalled()
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    expectCleanCopy(dialog)

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar associação' }))
    await waitFor(() => expect(handlers.onConfirmed).toHaveBeenCalledWith(preview.impact))
    expect(confirm).toHaveBeenCalledWith(
      'occ-1',
      { transactionId: 'tx-2', mode: 'SUGGESTED', reviewToken: 'token-1' },
      expect.any(String),
    )
  })

  it.each([
    ['datas iguais', '2027-05-05', '05/05/2027'],
    ['meses diferentes', '2027-06-01', '01/06/2027'],
  ])('distingue os dois registros com %s', async (_, postedOn, label) => {
    vi.spyOn(recurringApi, 'preview').mockResolvedValue({
      ...preview,
      transaction: { ...transaction, postedOn },
    })
    setup()
    await chooseSecond()

    const dialog = screen.getByRole('dialog')
    const extract = await within(dialog).findByRole('region', { name: 'Extrato' })
    expect(extract).toHaveTextContent(`Efetivado · ${label}`)
    expect(within(extract).queryByText('Sem correspondência')).not.toBeInTheDocument()
    const forecast = within(dialog).getByRole('region', { name: 'Conta fixa' })
    expect(within(forecast).getByText('05/05/2027')).toBeVisible()
    // O impacto continua no mês da previsão.
    expect(within(dialog).getByText(/^Todas as previsões de maio/)).toBeVisible()
  })

  it('cancela sem confirmar', async () => {
    vi.spyOn(recurringApi, 'preview').mockResolvedValue(preview)
    const confirm = vi.spyOn(recurringApi, 'confirm')
    const handlers = setup()
    await chooseSecond()
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))
    expect(handlers.onClose).toHaveBeenCalledOnce()
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each([
    ['RECURRING_REVIEW_CHANGED', 'Os valores da revisão mudaram. Confira a nova prévia.'],
    ['RECURRING_MATCH_CONFLICT', 'Este lançamento já está associado. Escolha outro no extrato.'],
  ])('conduz a nova revisão no conflito %s', async (code, message) => {
    vi.spyOn(recurringApi, 'preview').mockResolvedValue(preview)
    vi.spyOn(recurringApi, 'confirm').mockRejectedValue(new ApiError(409, code, 'x'))
    const handlers = setup()
    await chooseSecond()
    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar associação' }))
    expect(await screen.findByText(message)).toBeVisible()
    expect(handlers.onConfirmed).not.toHaveBeenCalled()
  })

  it('ignora somente o par escolhido', async () => {
    const ignore = vi
      .spyOn(recurringApi, 'ignore')
      .mockResolvedValue({ occurrence, transactionId: 'tx-2', state: 'IGNORED' })
    setup()
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Ignorar sugestão: Débito sintético, 04/05/2027',
      }),
    )
    await waitFor(() => expect(ignore).toHaveBeenCalledWith('occ-1', 'tx-2', 1, expect.any(String)))
  })

  it('explica a busca sem compatíveis e a busca manual vazia', async () => {
    setup({ ...page, items: [] })
    expect(
      await screen.findByText(
        'A busca não encontrou um lançamento compatível, mas você pode conferir outras datas.',
      ),
    ).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Buscar em outras datas' }))
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }))
    expect(
      await screen.findByText(
        'Nenhum lançamento foi encontrado neste período, então tente outras datas.',
      ),
    ).toBeVisible()
    expectCleanCopy()
  })

  it('leva o resultado ao lançamento devolvido', () => {
    renderWithProviders(
      <MatchResult transaction={twin} impact={{ ...preview.impact, difference: null }} />,
    )
    expect(screen.getByRole('link', { name: /Detalhes de Débito sintético/ })).toHaveAttribute(
      'href',
      '/transactions?transactionId=tx-2',
    )
    expect(screen.getAllByText(/980,00/)).toHaveLength(1)
    expect(screen.getByText(/200,00/)).toBeVisible()
    expect(document.body.textContent).not.toContain('→')
  })
})
