import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { expectNoA11yViolations } from '@/test/axe'

import { GoalRing, HeroFigure, MeterBar, Money, Sparkbars, meterStateFor, splitMoney } from '..'
import { clearV2Storage, renderV2 } from './helpers'

afterEach(() => {
  clearV2Storage()
  vi.restoreAllMocks()
})

describe('splitMoney', () => {
  it('separa sinal, símbolo, inteiro e centavos sem converter para ponto flutuante', () => {
    expect(splitMoney('12627.90')).toMatchObject({
      sign: '',
      symbol: 'R$',
      integer: '12.627',
      cents: ',90',
      text: 'R$ 12.627,90',
    })
    expect(splitMoney('-42.9')).toMatchObject({ sign: '−', integer: '42', cents: ',90' })
    expect(splitMoney('15200', 'BRL', 'always')).toMatchObject({ sign: '+', integer: '15.200' })
    expect(splitMoney('12345678901234567.89').integer).toBe('12.345.678.901.234.567')
  })

  it('devolve o texto bruto quando o valor não é decimal', () => {
    expect(splitMoney(null)).toMatchObject({ fallback: true, text: 'Não informado' })
  })
})

describe('Money', () => {
  it('lê o valor completo uma única vez e atenua R$ e centavos', () => {
    const { container } = renderV2(<Money value="12627.90" />)
    expect(screen.getAllByText('R$ 12.627,90')).toHaveLength(1)
    const visual = container.querySelector('[aria-hidden="true"]')
    expect(visual).toHaveTextContent('R$12.627,90')
    expect(screen.getByText('R$', { selector: '[aria-hidden] span' })).toHaveClass('text-ink-faint')
    expect(container.firstElementChild).toHaveClass('numeric')
  })

  it('mostra sinal e tom de entrada, e omite R$ visual no modo bare', () => {
    const { container } = renderV2(<Money value="15200" signDisplay="always" tone="income" bare />)
    expect(screen.getByText('+R$ 15.200,00')).toBeInTheDocument()
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent('+15.200,00')
    expect(container.firstElementChild).toHaveClass('text-income')
  })

  it('usa o mesmo sinal tipográfico para saídas', () => {
    renderV2(<Money value="-42.90" />)
    expect(screen.getByText('−R$ 42,90')).toBeInTheDocument()
  })

  it('com valores ocultos não vaza o valor no texto visível nem no nome acessível', () => {
    const { container } = renderV2(<Money value="12627.90" />, { hidden: true })
    expect(container.textContent).not.toMatch(/12\.627|90/)
    expect(screen.getByText('Valor oculto')).toBeInTheDocument()
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent('R$ ••••')
    expect(container.firstElementChild).toHaveAttribute('data-hidden-money', 'true')
  })
})

describe('HeroFigure', () => {
  it('mostra legenda, número principal e entradas/saídas com rótulo visível', async () => {
    renderV2(
      <HeroFigure
        caption="Sobrou"
        value="6627.90"
        flows={[
          { kind: 'in', label: 'Entrou', value: '16200' },
          { kind: 'out', label: 'Saiu', value: '9572.10' },
        ]}
      />,
    )
    const region = screen.getByRole('region', { name: 'Sobrou' })
    expect(region).toBeVisible()
    expect(screen.getByText('R$ 6.627,90')).toBeInTheDocument()
    expect(screen.getByText('Entrou')).toBeVisible()
    expect(screen.getByText('Entrou')).not.toHaveClass('sr-only')
    expect(screen.getByText('R$ 16.200,00')).toBeInTheDocument()
    expect(screen.getByText('Saiu')).not.toHaveClass('sr-only')
    expect(region.querySelector('p')).toHaveClass('text-hero')
    await expectNoA11yViolations(region)
  })

  it('o botão de olho oculta e mostra os valores, e some o valor do texto', async () => {
    const user = userEvent.setup()
    const { container } = renderV2(<HeroFigure caption="Sobrou" value="6627.90" visibilityToggle />)
    await user.click(screen.getByRole('button', { name: 'Ocultar valores' }))
    expect(container.textContent).not.toMatch(/6\.627/)
    const show = screen.getByRole('button', { name: 'Mostrar valores' })
    expect(show).toHaveAttribute('aria-pressed', 'true')
    await user.click(show)
    expect(screen.getByText('R$ 6.627,90')).toBeInTheDocument()
  })

  it('usa a cor de estouro quando o tom é danger', () => {
    const { container } = renderV2(<HeroFigure caption="Faltou" value="-100" tone="danger" />)
    expect(container.querySelector('.text-danger')).not.toBeNull()
  })
})

describe('MeterBar', () => {
  it('deriva o estado: ok, perto (80%) e estouro (>100%)', () => {
    expect(meterStateFor(50, 100)).toBe('ok')
    expect(meterStateFor(80, 100)).toBe('near')
    expect(meterStateFor(100, 100)).toBe('near')
    expect(meterStateFor(101, 100)).toBe('over')
    expect(meterStateFor(10, 0)).toBe('over')
    expect(meterStateFor(0, 0)).toBe('ok')
  })

  it('expõe progressbar com nome, percentual e estado em texto', () => {
    renderV2(
      <>
        <MeterBar label="Moradia" value={50} max={100} />
        <MeterBar label="Alimentação" value={90} max={100} />
        <MeterBar label="Lazer" value={150} max={100} />
      </>,
    )
    const ok = screen.getByRole('progressbar', { name: 'Moradia' })
    expect(ok).toHaveAttribute('aria-valuetext', '50%')
    expect(ok).toHaveAttribute('data-state', 'ok')
    expect(screen.getByRole('progressbar', { name: 'Alimentação' })).toHaveAttribute(
      'aria-valuetext',
      '90%, perto do limite',
    )
    const over = screen.getByRole('progressbar', { name: 'Lazer' })
    expect(over).toHaveAttribute('aria-valuetext', '150%, acima do limite')
    expect(over).toHaveAttribute('aria-valuenow', '100')
    expect(over.firstElementChild).toHaveClass('bg-danger')
    expect(over.firstElementChild).toHaveStyle({ width: '100%' })
  })

  it('aceita estado explícito e limites inválidos sem quebrar', () => {
    renderV2(<MeterBar label="Cartão" value={-5} max={0} state="near" />)
    const bar = screen.getByRole('progressbar', { name: 'Cartão' })
    expect(bar).toHaveAttribute('aria-valuenow', '0')
    expect(bar.firstElementChild).toHaveClass('bg-attention')
  })
})

describe('GoalRing', () => {
  it('é uma imagem com nome e percentual, limitado a 0-100', () => {
    renderV2(
      <>
        <GoalRing label="Reserva" percent={62} />
        <GoalRing label="Viagem" percent={180} tone="attention" />
      </>,
    )
    expect(screen.getByRole('img', { name: 'Reserva: 62%' })).toBeInTheDocument()
    const capped = screen.getByRole('img', { name: 'Viagem: 100%' })
    expect(capped.querySelectorAll('circle')[1]).toHaveClass('stroke-attention')
  })
})

describe('Sparkbars', () => {
  const items = [
    { key: '2026-10', shortLabel: 'out', name: 'Outubro', value: '2887.2' },
    { key: '2026-11', shortLabel: 'nov', name: 'Novembro', value: '-4359.65' },
    { key: '2026-12', shortLabel: 'dez', name: 'Dezembro', value: '6627.9' },
  ]

  it('seleciona por toque e por teclado, e marca a barra ativa', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    renderV2(
      <Sparkbars label="Últimos meses" items={items} selectedKey="2026-12" onSelect={onSelect} />,
    )
    expect(screen.getByRole('group', { name: 'Últimos meses' })).toBeInTheDocument()
    const nov = screen.getByRole('button', { name: 'Novembro: R$ 4.359,65' })
    expect(screen.getByRole('button', { name: /Dezembro/ })).toHaveAttribute('aria-pressed', 'true')
    await user.click(nov)
    expect(onSelect).toHaveBeenCalledWith('2026-11')
    nov.focus()
    await user.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledTimes(2)
  })

  it('negativo usa a cor de estouro; a altura é proporcional ao maior valor', () => {
    renderV2(<Sparkbars label="Meses" items={items} selectedKey="2026-11" onSelect={() => {}} />)
    const bars = screen.getAllByRole('button').map((b) => b.querySelector('span') as HTMLElement)
    expect(bars[1]).toHaveClass('bg-danger')
    expect(bars[2]).toHaveStyle({ height: '64px' })
    expect(bars[0]!.style.height).toBe('28px')
  })

  it('com valores ocultos o nome acessível não traz o valor', () => {
    renderV2(<Sparkbars label="Meses" items={items} onSelect={() => {}} />, { hidden: true })
    expect(screen.getByRole('button', { name: 'Novembro: valor oculto' })).toBeInTheDocument()
    expect(document.body.innerHTML).not.toMatch(/4\.359/)
  })

  it('showSelectedValue mostra o mês selecionado e o valor acima das barras', () => {
    renderV2(
      <Sparkbars
        label="Meses"
        items={items}
        selectedKey="2026-12"
        onSelect={() => {}}
        showSelectedValue
      />,
    )
    expect(screen.getByText(/^dezembro · R\$\s6\.627,90$/)).toBeVisible()
  })

  it('showSelectedValue mascara o valor quando os valores estão ocultos', () => {
    renderV2(
      <Sparkbars
        label="Meses"
        items={items}
        selectedKey="2026-12"
        onSelect={() => {}}
        showSelectedValue
      />,
      { hidden: true },
    )
    expect(screen.getByText('dezembro · •••')).toBeVisible()
    expect(document.body.innerHTML).not.toMatch(/6\.627/)
  })

  it('sem onSelect vira informativo (imagens, sem botões) e aceita frase própria', () => {
    renderV2(
      <Sparkbars
        label="Meses"
        items={items}
        describe={(item, value) => `${item.name}: sobrou ${value}`}
      />,
    )
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(screen.getByRole('img', { name: 'Dezembro: sobrou R$ 6.627,90' })).toBeInTheDocument()
  })
})
