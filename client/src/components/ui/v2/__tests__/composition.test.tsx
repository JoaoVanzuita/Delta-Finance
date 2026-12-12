import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { CompositionBar, CompositionDonut, composition } from '..'
import { clearV2Storage, renderV2 } from './helpers'

afterEach(clearV2Storage)

const PARTS = Array.from({ length: 7 }, (_, i) => ({
  key: `p${i}`,
  label: `Parte ${i + 1}`,
  value: String((i + 1) * 100),
  color: `var(--df-category-${i + 1})`,
}))

describe('composition', () => {
  it('zera tudo quando não há valor positivo', () => {
    const out = composition([
      { key: 'a', value: 0 },
      { key: 'b', value: 0 },
    ])
    expect(out.map((p) => p.share)).toEqual([0, 0])
  })

  it('ignora negativos', () => {
    const out = composition([
      { key: 'a', value: -50 },
      { key: 'b', value: 150 },
    ])
    expect(out).toEqual([
      { key: 'a', share: 0 },
      { key: 'b', share: 1 },
    ])
  })

  it('não gera NaN com valores inválidos', () => {
    const out = composition([{ key: 'a', value: Number.NaN }])
    expect(out[0]?.share).toBe(0)
  })
})

describe('CompositionBar', () => {
  it('agrupa o excedente em Outros', () => {
    const { container } = renderV2(<CompositionBar label="Gastos" parts={PARTS} max={5} />)
    const items = container.querySelectorAll('dl > div')
    expect(items).toHaveLength(5)
    expect(items[4]?.textContent).toContain('Outros')
    expect(screen.getByRole('img', { name: /Gastos/ })).toBeInTheDocument()
  })

  it('oculta valores na legenda', () => {
    const { container } = renderV2(<CompositionBar label="Gastos" parts={PARTS} />, {
      hidden: true,
    })
    expect(container.querySelector('dl')?.textContent).not.toContain('R$')
    expect(screen.getByRole('img').getAttribute('aria-label')).not.toMatch(/R\$|\d{3}/)
  })

  it('nunca produz largura NaN', () => {
    const zero = PARTS.map((p) => ({ ...p, value: '0' }))
    const { container } = renderV2(<CompositionBar label="Zero" parts={zero} />)
    const widths = [...container.querySelectorAll<HTMLElement>('[data-segment]')].map(
      (el) => el.style.width,
    )
    expect(widths.join()).not.toContain('NaN')
  })
})

describe('CompositionDonut', () => {
  it('agrupa o excedente em Outros e desenha uma fatia por parte', () => {
    const { container } = renderV2(<CompositionDonut label="Gastos" parts={PARTS} max={5} />)
    expect(container.querySelectorAll('[data-segment]')).toHaveLength(5)
    expect(container.querySelectorAll('dl > div')).toHaveLength(5)
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('Outros')
  })

  it('sem legenda não repete a lista que já vem abaixo', () => {
    const { container } = renderV2(<CompositionDonut label="Gastos" parts={PARTS} legend={false} />)
    expect(container.querySelector('dl')).toBeNull()
    expect(screen.getByRole('img')).toBeInTheDocument()
  })

  it('oculta valores no nome acessível', () => {
    renderV2(<CompositionDonut label="Gastos" parts={PARTS} />, { hidden: true })
    expect(screen.getByRole('img').getAttribute('aria-label')).not.toMatch(/R\$|\d{3}/)
  })

  it('nunca produz comprimento NaN', () => {
    const zero = PARTS.map((p) => ({ ...p, value: '0' }))
    const { container } = renderV2(<CompositionDonut label="Zero" parts={zero} />)
    const dashes = [...container.querySelectorAll('[data-segment]')].map((el) =>
      el.getAttribute('stroke-dasharray'),
    )
    expect(dashes.join()).not.toContain('NaN')
  })
})
