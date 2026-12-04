import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/lib/api/problem'

import { AgendaFeedback } from '../components/AgendaFeedback'
import { expectCleanCopy } from './fixtures'

describe('AgendaFeedback', () => {
  it('anuncia o carregamento sem contadores', () => {
    render(<AgendaFeedback loading />)
    expect(screen.getByRole('status')).toHaveTextContent('Carregando previsões')
    expect(document.body.textContent).not.toMatch(/\d/)
  })

  it('oferece nova tentativa na falha local sem expor o erro técnico', async () => {
    const retry = vi.fn()
    render(<AgendaFeedback error={new ApiError(500, 'HTTP_500', 'SQL state')} onRetry={retry} />)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getByText('As previsões não carregaram. Tente novamente.')).toBeVisible()
    expect(document.body.textContent).not.toContain('SQL')
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(retry).toHaveBeenCalledOnce()
    expectCleanCopy()
  })

  it('separa sessão expirada de atualização bancária', () => {
    const { rerender } = render(
      <AgendaFeedback error={new ApiError(401, 'UNAUTHENTICATED', 'x')} onRetry={vi.fn()} />,
    )
    expect(screen.getByText('Sua sessão expirou. Entre novamente.')).toBeVisible()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()

    rerender(<AgendaFeedback updateFailed />)
    expect(
      screen.getByText('A atualização falhou. Consulte o último extrato disponível.'),
    ).toBeVisible()
  })
})
