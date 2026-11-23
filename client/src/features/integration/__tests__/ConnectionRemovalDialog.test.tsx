import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { Connection } from '@/lib/api/finance'
import { ConnectionRemovalDialog } from '@/features/integration/components/ConnectionRemovalDialog'
import { expectNoA11yViolations } from '@/test/axe'

const CONNECTION: Connection = {
  id: 'conn-1',
  itemIdMasked: 'item…0001',
  institutionName: 'Banco Alfa',
  displayName: 'Banco principal',
  nameCustomized: true,
  status: 'SYNCED',
  accountCount: 2,
}

function renderDialog(onConfirm = vi.fn(), onClose = vi.fn()) {
  return {
    onConfirm,
    onClose,
    ...render(
      <ConnectionRemovalDialog
        open
        connection={CONNECTION}
        onClose={onClose}
        onConfirm={onConfirm}
      />,
    ),
  }
}

describe('ConnectionRemovalDialog', () => {
  it('explica as duas consequências e separa desativar de excluir', () => {
    renderDialog()

    expect(screen.getByRole('button', { name: 'Desativar e manter dados' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Excluir conexão e dados' })).toBeInTheDocument()
    expect(screen.getByText(/Interrompe novas sincronizações/)).toBeInTheDocument()
    expect(
      screen.getByText(/histórico importado, as faturas e os relatórios permanecem/),
    ).toBeInTheDocument()
    expect(screen.getByText(/metadados históricos/)).toBeInTheDocument()
  })

  it('usa desativar como opção segura direta', async () => {
    const onConfirm = vi.fn()
    const user = userEvent.setup()
    renderDialog(onConfirm)

    await user.click(screen.getByRole('button', { name: 'Desativar e manter dados' }))
    expect(onConfirm).toHaveBeenCalledWith(false)
  })

  it('exige confirmação deliberada para excluir', async () => {
    const onConfirm = vi.fn()
    const user = userEvent.setup()
    renderDialog(onConfirm)

    const deleteButton = screen.getByRole('button', { name: 'Excluir conexão e dados' })
    expect(deleteButton).toBeDisabled()

    await user.click(
      screen.getByRole('checkbox', {
        name: /Entendo que as transações importadas serão apagadas/i,
      }),
    )
    expect(deleteButton).toBeEnabled()
    await user.click(deleteButton)
    expect(onConfirm).toHaveBeenCalledWith(true)
  })

  it('não tem violações de acessibilidade', async () => {
    const { container } = renderDialog()
    await expectNoA11yViolations(container)
  })
})
