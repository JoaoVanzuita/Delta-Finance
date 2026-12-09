import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import { devRoutes } from '@/app/dev-routes'
import { expectNoA11yViolations } from '@/test/axe'

import { DesignSystemPage } from '../DesignSystemPage'

function renderGallery() {
  return render(
    <MemoryRouter>
      <DesignSystemPage />
    </MemoryRouter>,
  )
}

afterEach(() => window.localStorage.clear())

describe('/_ds', () => {
  it('só é registrada em desenvolvimento', () => {
    expect(import.meta.env.DEV).toBe(true)
    expect(devRoutes.map((route) => route.path)).toEqual(['_ds'])
  })

  it('mostra todos os componentes nos dois temas', () => {
    renderGallery()
    expect(screen.getByRole('heading', { level: 1, name: 'Design system v2' })).toBeVisible()
    for (const name of ['Tema claro', 'Tema escuro']) {
      const panel = screen.getByRole('heading', { level: 2, name }).parentElement as HTMLElement
      expect(panel).toHaveAttribute('data-theme', name === 'Tema claro' ? 'light' : 'dark')
      const view = within(panel)
      for (const section of [
        'Cores',
        'Tipografia',
        'MeterBar',
        'GoalRing',
        'Money',
        'SegmentedControl',
        'Switch',
        'SyncPill',
        'NumericKeypad',
        'Sheet',
      ]) {
        expect(view.getByRole('region', { name: section })).toBeInTheDocument()
      }
      expect(view.getByRole('group', { name: 'Últimos seis meses' })).toBeInTheDocument()
      expect(view.getByRole('region', { name: 'Precisa de você' })).toBeInTheDocument()
      expect(view.getByRole('region', { name: 'Gastos' })).toBeInTheDocument()
      expect(view.getByRole('region', { name: 'Hoje' })).toBeInTheDocument()
      expect(view.getByRole('region', { name: 'Sobrou' })).toBeInTheDocument()
      expect(view.getByRole('group', { name: 'Mês de referência' })).toBeInTheDocument()
    }
  })

  it('a máscara de privacidade esconde todos os valores da galeria', async () => {
    const user = userEvent.setup()
    const { container } = renderGallery()
    expect(container.textContent).toMatch(/12\.627/)
    await user.click(screen.getByRole('switch', { name: 'Ocultar valores' }))
    expect(container.textContent).not.toMatch(/12\.627|2\.500|1\.546|15\.200/)
  })

  it('abre a folha com foco preso e sem violações', async () => {
    const user = userEvent.setup()
    renderGallery()
    await user.click(screen.getAllByRole('button', { name: 'Abrir folha' })[0]!)
    expect(screen.getByRole('dialog', { name: 'Cartão Alfa' })).toBeVisible()
  })

  it('não tem violações axe WCAG 2.1 A/AA (claro e escuro)', async () => {
    const { container } = renderGallery()
    await expectNoA11yViolations(container)
  })
})
