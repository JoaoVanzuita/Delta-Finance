import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { recurringApi, type Account } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

import { RuleEditor } from '../components/RuleEditor'
import { expectCleanCopy, rule } from './fixtures'

const account = {
  id: 'acc-1',
  type: 'BANK',
  origin: 'MANUAL',
  alias: 'Conta principal',
  currency: 'BRL',
  currentBalance: '0.00',
} as Account

function setup(editing?: typeof rule) {
  renderWithProviders(
    <RuleEditor
      rule={editing}
      accounts={[account]}
      categories={[]}
      onClose={vi.fn()}
      onSaved={vi.fn()}
    />,
  )
}

async function fillRequired(first: string) {
  await userEvent.type(screen.getByLabelText('Nome'), 'Luz')
  await userEvent.selectOptions(screen.getByLabelText('Conta bancária'), 'acc-1')
  await userEvent.type(screen.getByLabelText('Primeira data prevista'), first)
}

describe('RuleEditor', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('começa sem zero, sem horizonte e recusa valor fixo vazio', async () => {
    const create = vi.spyOn(recurringApi, 'createRule')
    setup()
    expect(screen.getByLabelText('Valor previsto')).toHaveValue('')
    expect(screen.queryByText('Dias de previsão')).not.toBeInTheDocument()
    await fillRequired('2027-01-31')
    expect(screen.getByText('Próxima data curta: 28/02/2027')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }))
    expect(screen.getByText('Informe um valor maior que zero.')).toBeVisible()
    expect(create).not.toHaveBeenCalled()
    expectCleanCopy()
  })

  it('cria variável sem quantia', async () => {
    const create = vi.spyOn(recurringApi, 'createRule').mockResolvedValue(rule)
    setup()
    await fillRequired('2027-05-05')
    await userEvent.click(screen.getByRole('radio', { name: 'Valor variável' }))
    expect(screen.getByLabelText('Estimativa (opcional)')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }))
    await waitFor(() => expect(create).toHaveBeenCalledOnce())
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      amount: null,
      amountMode: 'VARIABLE',
      categoryId: null,
      currency: 'BRL',
    })
  })

  it('orienta a vigência na edição e limpa a estimativa', async () => {
    const update = vi.spyOn(recurringApi, 'updateRule').mockResolvedValue(rule)
    setup({ ...rule, amountMode: 'VARIABLE', amount: '80.00' })
    expect(
      screen.getByText('A mudança vale para previsões abertas a partir de hoje.'),
    ).toBeVisible()
    await userEvent.clear(screen.getByLabelText('Estimativa (opcional)'))
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(update).toHaveBeenCalledOnce())
    expect(update.mock.calls[0]?.[1]).toMatchObject({ amount: null, expectedVersion: 1 })
  })
})
