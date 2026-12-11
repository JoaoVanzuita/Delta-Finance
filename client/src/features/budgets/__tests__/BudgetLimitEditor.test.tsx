import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { budgetsApi, type BudgetGroup } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { renderWithProviders } from '@/test/render'

import { BudgetLimitEditor } from '../components/BudgetLimitEditor'

const GENERAL: BudgetGroup = {
  scope: 'GENERAL',
  categoryId: null,
  categoryName: 'Mês inteiro',
  canSetLimit: true,
  limitVersion: null,
  limitWriteToken: null,
  spent: '320.00',
  limit: null,
  remaining: null,
  percentage: null,
  band: null,
  excludedCount: 0,
}

describe('BudgetLimitEditor', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('normaliza vírgula e envia uma intenção de criação estável', async () => {
    const put = vi.spyOn(budgetsApi, 'putGeneral').mockResolvedValue({
      scope: 'GENERAL',
      categoryId: null,
      month: '2026-11',
      currency: 'BRL',
      limit: '400.00',
      version: 1,
      writeToken: 'token',
      effectiveFrom: '2026-11',
      derived: false,
    })
    const saved = vi.fn()
    renderWithProviders(
      <BudgetLimitEditor
        open
        month="2026-11"
        groups={[GENERAL]}
        categories={[]}
        initialTarget={{ scope: 'GENERAL' }}
        onClose={vi.fn()}
        onSaved={saved}
      />,
    )

    const input = screen.getByLabelText('Valor em reais')
    await userEvent.type(input, '400,00')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    const [, body, precondition] = put.mock.calls[0] ?? []
    expect(body).toEqual({ limit: '400.00', currency: 'BRL' })
    expect(String(precondition)).toMatch(/^create\/[0-9a-f-]{36}$/)
    expect(saved).toHaveBeenCalledWith('Limite salvo.')
  })

  it('relê o alvo, apresenta o limite vigente e troca para edição no conflito', async () => {
    const current: BudgetGroup = {
      ...GENERAL,
      limitVersion: 2,
      limitWriteToken: 'new-token',
      limit: '500.00',
      remaining: '180.00',
      percentage: '64',
      band: 'NORMAL',
    }
    const put = vi
      .spyOn(budgetsApi, 'putGeneral')
      .mockRejectedValueOnce(new ApiError(409, 'BUDGET_VERSION_CONFLICT', 'Conflito'))
      .mockResolvedValueOnce({
        scope: 'GENERAL',
        categoryId: null,
        month: '2026-11',
        currency: 'BRL',
        limit: '500.00',
        version: 3,
        writeToken: 'newer-token',
        effectiveFrom: '2026-11',
        derived: false,
      })
    const onReloadTarget = vi.fn().mockResolvedValue(current)
    const saved = vi.fn()
    renderWithProviders(
      <BudgetLimitEditor
        open
        month="2026-11"
        groups={[GENERAL]}
        categories={[]}
        initialTarget={{ scope: 'GENERAL' }}
        onClose={vi.fn()}
        onSaved={saved}
        onReloadTarget={onReloadTarget}
      />,
    )

    const input = screen.getByLabelText('Valor em reais')
    await userEvent.type(input, '400,00')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(
      await screen.findByText('O limite mudou. Confira o valor antes de salvar.'),
    ).toBeInTheDocument()
    expect(onReloadTarget).toHaveBeenCalledWith({ scope: 'GENERAL' })
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Remover limite' })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'Revisar limite' }))
    expect(input).toHaveValue('500,00')
    expect(screen.getByRole('button', { name: 'Remover limite' })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(put).toHaveBeenCalledTimes(2))
    expect(put.mock.calls[1]?.[2]).toBe('new-token')
    expect(saved).toHaveBeenCalledWith('Limite salvo.')
  })

  it('recupera resposta perdida com o mesmo UUID e corpo', async () => {
    const put = vi
      .spyOn(budgetsApi, 'putGeneral')
      .mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'Falha'))
      .mockResolvedValueOnce({
        scope: 'GENERAL',
        categoryId: null,
        month: '2026-11',
        currency: 'BRL',
        limit: '400.00',
        version: 1,
        writeToken: 'token',
        effectiveFrom: '2026-11',
        derived: false,
      })
    const saved = vi.fn()
    renderWithProviders(
      <BudgetLimitEditor
        open
        month="2026-11"
        groups={[GENERAL]}
        categories={[]}
        initialTarget={{ scope: 'GENERAL' }}
        onClose={vi.fn()}
        onSaved={saved}
      />,
    )

    const input = screen.getByLabelText('Valor em reais')
    await userEvent.type(input, '400,00')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(
      await screen.findByText('Não foi possível salvar o limite. Tente novamente.'),
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    await waitFor(() => expect(put).toHaveBeenCalledTimes(2))
    expect(put.mock.calls[0]?.[2]).toMatch(/^create\/[0-9a-f-]{36}$/)
    expect(put.mock.calls[1]?.[2]).toBe(put.mock.calls[0]?.[2])
    expect(put.mock.calls[1]?.[1]).toEqual(put.mock.calls[0]?.[1])
    expect(saved).toHaveBeenCalledWith('Limite salvo.')
  })

  it('inicia nova intenção quando o valor muda depois de falha incerta', async () => {
    const put = vi
      .spyOn(budgetsApi, 'putGeneral')
      .mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'Falha'))
      .mockResolvedValueOnce({
        scope: 'GENERAL',
        categoryId: null,
        month: '2026-11',
        currency: 'BRL',
        limit: '450.00',
        version: 1,
        writeToken: 'token',
        effectiveFrom: '2026-11',
        derived: false,
      })
    renderWithProviders(
      <BudgetLimitEditor
        open
        month="2026-11"
        groups={[GENERAL]}
        categories={[]}
        initialTarget={{ scope: 'GENERAL' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    )

    const input = screen.getByLabelText('Valor em reais')
    await userEvent.type(input, '400,00')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await screen.findByText('Não foi possível salvar o limite. Tente novamente.')

    await userEvent.clear(input)
    await userEvent.type(input, '450,00')
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    await waitFor(() => expect(put).toHaveBeenCalledTimes(2))
    expect(put.mock.calls[1]?.[2]).toMatch(/^create\/[0-9a-f-]{36}$/)
    expect(put.mock.calls[1]?.[2]).not.toBe(put.mock.calls[0]?.[2])
    expect(put.mock.calls[1]?.[1]).toEqual({ limit: '450.00', currency: 'BRL' })
  })

  it('trata conflito com alvo removido e permite nova criação', async () => {
    const food: BudgetGroup = {
      scope: 'CATEGORY',
      categoryId: 'cat-food',
      categoryName: 'Alimentação',
      canSetLimit: true,
      limitVersion: 1,
      limitWriteToken: 'old-token',
      spent: '140.00',
      limit: '400.00',
      remaining: '260.00',
      percentage: '35',
      band: 'NORMAL',
      excludedCount: 0,
    }
    const put = vi
      .spyOn(budgetsApi, 'putCategory')
      .mockRejectedValueOnce(new ApiError(409, 'BUDGET_VERSION_CONFLICT', 'Conflito'))
      .mockResolvedValueOnce({
        scope: 'CATEGORY',
        categoryId: 'cat-food',
        month: '2026-11',
        currency: 'BRL',
        limit: '450.00',
        version: 1,
        writeToken: 'new-token',
        effectiveFrom: '2026-11',
        derived: false,
      })
    const onReloadTarget = vi.fn().mockResolvedValue(null)
    const saved = vi.fn()
    renderWithProviders(
      <BudgetLimitEditor
        open
        month="2026-11"
        groups={[food]}
        categories={[]}
        initialTarget={{ scope: 'CATEGORY', categoryId: 'cat-food' }}
        onClose={vi.fn()}
        onSaved={saved}
        onReloadTarget={onReloadTarget}
      />,
    )

    const input = screen.getByLabelText('Valor em reais')
    await userEvent.type(input, '500,00')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(
      await screen.findByText('O limite mudou. Confira o valor antes de salvar.'),
    ).toBeInTheDocument()
    expect(onReloadTarget).toHaveBeenCalledWith({ scope: 'CATEGORY', categoryId: 'cat-food' })

    await userEvent.click(screen.getByRole('button', { name: 'Revisar limite' }))
    expect(input).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled()

    await userEvent.type(input, '450,00')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(put).toHaveBeenCalledTimes(2))
    expect(put.mock.calls[1]?.[3]).toMatch(/^create\/[0-9a-f-]{36}$/)
    expect(put.mock.calls[1]?.[3]).not.toBe('old-token')
    expect(saved).toHaveBeenCalledWith('Limite salvo.')
  })

  it('explica falha genérica e não anuncia sucesso', async () => {
    vi.spyOn(budgetsApi, 'putGeneral').mockRejectedValue(
      new ApiError(500, 'INTERNAL_ERROR', 'Falha'),
    )
    const saved = vi.fn()
    renderWithProviders(
      <BudgetLimitEditor
        open
        month="2026-11"
        groups={[GENERAL]}
        categories={[]}
        initialTarget={{ scope: 'GENERAL' }}
        onClose={vi.fn()}
        onSaved={saved}
      />,
    )

    await userEvent.type(screen.getByLabelText('Valor em reais'), '400,00')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(
      await screen.findByText('Não foi possível salvar o limite. Tente novamente.'),
    ).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toHaveFocus()
    expect(saved).not.toHaveBeenCalled()
  })

  it('remove o limite da linha escolhida com a pré-condição vigente', async () => {
    const food: BudgetGroup = {
      scope: 'CATEGORY',
      categoryId: 'cat-food',
      categoryName: 'Alimentação',
      canSetLimit: true,
      limitVersion: 1,
      limitWriteToken: 'tok',
      spent: '140.00',
      limit: '400.00',
      remaining: '260.00',
      percentage: '35',
      band: 'NORMAL',
      excludedCount: 0,
    }
    const del = vi.spyOn(budgetsApi, 'deleteCategory').mockResolvedValue(undefined as never)
    const saved = vi.fn()
    renderWithProviders(
      <BudgetLimitEditor
        open
        month="2026-11"
        target={food}
        groups={[food]}
        categories={[]}
        onClose={vi.fn()}
        onSaved={saved}
      />,
    )

    expect(screen.getByLabelText('Valor em reais')).toHaveValue('400,00')
    expect(screen.queryByLabelText('Alvo')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remover limite' }))

    await waitFor(() => expect(del).toHaveBeenCalledWith('2026-11', 'cat-food', 'tok', 'FROM_HERE'))
    expect(saved).toHaveBeenCalledWith('Limite removido.')
  })

  it('tentar novamente repete a remoção, não grava o valor digitado', async () => {
    const food: BudgetGroup = {
      scope: 'CATEGORY',
      categoryId: 'cat-food',
      categoryName: 'Alimentação',
      canSetLimit: true,
      limitVersion: 1,
      limitWriteToken: 'tok',
      spent: '140.00',
      limit: '400.00',
      remaining: '260.00',
      percentage: '35',
      band: 'NORMAL',
      excludedCount: 0,
    }
    const del = vi
      .spyOn(budgetsApi, 'deleteCategory')
      .mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'Falha'))
      .mockResolvedValueOnce(undefined as never)
    const put = vi.spyOn(budgetsApi, 'putCategory')
    const saved = vi.fn()
    renderWithProviders(
      <BudgetLimitEditor
        open
        month="2026-11"
        target={food}
        groups={[food]}
        categories={[]}
        onClose={vi.fn()}
        onSaved={saved}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Remover limite' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Tentar novamente' }))

    await waitFor(() => expect(del).toHaveBeenCalledTimes(2))
    expect(put).not.toHaveBeenCalled()
    expect(saved).toHaveBeenCalledWith('Limite removido.')
  })

  it('em mês passado pede o escopo antes de salvar', async () => {
    renderWithProviders(
      <BudgetLimitEditor
        open
        month="2020-01"
        groups={[GENERAL]}
        categories={[]}
        initialTarget={{ scope: 'GENERAL' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    )
    expect(screen.getByRole('radio', { name: 'Só este mês' })).toBeInTheDocument()
  })
})
