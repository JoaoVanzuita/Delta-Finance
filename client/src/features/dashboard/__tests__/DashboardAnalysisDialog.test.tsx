import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { DashboardAnalysisDialog } from '@/features/dashboard/components/DashboardAnalysisDialog'
import { renderWithProviders } from '@/test/render'

describe('DashboardAnalysisDialog', () => {
  it('abre a análise em modal amplo e fecha pelo rodapé', async () => {
    const onClose = vi.fn()
    renderWithProviders(
      <DashboardAnalysisDialog open onClose={onClose}>
        <p>Conteúdo da análise</p>
      </DashboardAnalysisDialog>,
    )

    const dialog = screen.getByRole('dialog', { name: 'Análise do período' })
    expect(dialog).toBeVisible()
    expect(dialog).toHaveClass('sm:max-w-4xl', 'max-h-[92dvh]')
    expect(screen.getByText('Conteúdo da análise')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Voltar ao resumo' }))
    expect(onClose).toHaveBeenCalled()
  })
})
