import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Alert } from '@/components/ui/alert'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'

describe('estados compartilhados', () => {
  it('alerta usa role adequado e mantém título e conteúdo', () => {
    render(
      <Alert variant="danger" title="Falha ao salvar">
        Tente novamente em instantes.
      </Alert>,
    )
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Falha ao salvar')
    expect(alert).toHaveTextContent('Tente novamente em instantes.')
  })

  it('skeleton e empty state expõem estado semântico', () => {
    render(
      <div>
        <Skeleton lines={2} data-testid="skeleton" />
        <EmptyState
          title="Nenhuma conta"
          description="Crie uma conta manual para começar."
          action={<button type="button">Criar conta</button>}
        />
      </div>,
    )

    expect(screen.getByTestId('skeleton')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('heading', { name: 'Nenhuma conta' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Criar conta' })).toBeInTheDocument()
  })
})
