import { useState } from 'react'
import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Home, Receipt } from 'lucide-react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { expectNoA11yViolations } from '@/test/axe'

import { AttentionList, AttentionRow, ListRow, ListSection, Money } from '..'
import { clearV2Storage, renderV2 } from './helpers'

afterEach(() => {
  clearV2Storage()
  vi.useRealTimers()
})

describe('ListRow', () => {
  it('mostra ícone tonal, título, subtítulo e valor em uma linha de lista', () => {
    renderV2(
      <ul>
        <ListRow
          icon={<Home />}
          tone="blue"
          title="Moradia"
          subtitle="Conta Corrente"
          value={<Money value="-2500" bare />}
        />
      </ul>,
    )
    const item = screen.getByRole('listitem')
    expect(item).toHaveTextContent('Moradia')
    expect(item).toHaveTextContent('Conta Corrente')
    expect(screen.getByText('−R$ 2.500,00')).toBeInTheDocument()
    expect(item.querySelector('svg')?.parentElement).toHaveClass('bg-tone-blue-soft')
    expect(item.querySelector('svg')?.parentElement).toHaveAttribute('aria-hidden', 'true')
  })

  it('limita o título a duas linhas e atenua linhas de baixa ênfase', () => {
    renderV2(
      <ul>
        <ListRow title="Transferência para a corretora" muted />
      </ul>,
    )
    const title = screen.getByText('Transferência para a corretora')
    expect(title).toHaveClass('line-clamp-2', 'text-ink-muted')
  })

  it('vira botão com onClick e link com href', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    renderV2(
      <ul>
        <ListRow title="Abrir" onClick={onClick} />
        <ListRow title="Ir" href="/transactions" chevron />
      </ul>,
    )
    await user.click(screen.getByRole('button', { name: 'Abrir' }))
    expect(onClick).toHaveBeenCalledOnce()
    expect(screen.getByRole('link', { name: 'Ir' })).toHaveAttribute('href', '/transactions')
  })

  describe('toque longo', () => {
    beforeEach(() => {
      vi.useFakeTimers()
    })

    it('dispara onLongPress após 500 ms e não conta como clique', () => {
      const onClick = vi.fn()
      const onLongPress = vi.fn()
      renderV2(
        <ul>
          <ListRow title="Compra" onClick={onClick} onLongPress={onLongPress} />
        </ul>,
      )
      const row = screen.getByRole('button', { name: 'Compra' })
      fireEvent.pointerDown(row, { button: 0 })
      act(() => {
        vi.advanceTimersByTime(499)
      })
      expect(onLongPress).not.toHaveBeenCalled()
      act(() => {
        vi.advanceTimersByTime(2)
      })
      expect(onLongPress).toHaveBeenCalledOnce()
      fireEvent.pointerUp(row)
      fireEvent.click(row)
      expect(onClick).not.toHaveBeenCalled()
      fireEvent.click(row)
      expect(onClick).toHaveBeenCalledOnce()
    })

    it('soltar antes de 500 ms cancela o toque longo', () => {
      const onLongPress = vi.fn()
      renderV2(
        <ul>
          <ListRow title="Compra" onLongPress={onLongPress} />
        </ul>,
      )
      const row = screen.getByRole('button', { name: 'Compra' })
      fireEvent.pointerDown(row, { button: 0 })
      act(() => {
        vi.advanceTimersByTime(300)
      })
      fireEvent.pointerUp(row)
      act(() => {
        vi.advanceTimersByTime(600)
      })
      expect(onLongPress).not.toHaveBeenCalled()
    })
  })

  it('tem alternativa de teclado ao toque longo e marca a seleção', async () => {
    const user = userEvent.setup()
    const onLongPress = vi.fn()
    renderV2(
      <ul>
        <ListRow title="Compra" onLongPress={onLongPress} selected />
      </ul>,
    )
    const row = screen.getByRole('button', { name: 'Compra' })
    expect(row).toHaveAttribute('aria-pressed', 'true')
    row.focus()
    await user.keyboard('{Shift>}{Enter}{/Shift}')
    expect(onLongPress).toHaveBeenCalledOnce()
  })

  it('com valores ocultos o valor da linha não aparece', () => {
    const { container } = renderV2(
      <ul>
        <ListRow title="Salário" value={<Money value="15200" bare />} />
      </ul>,
      { hidden: true },
    )
    expect(container.textContent).not.toMatch(/15\.200/)
  })
})

describe('ListRow expanded', () => {
  it('anuncia aria-expanded e alterna ao clicar', async () => {
    const user = userEvent.setup()
    function Toggle() {
      const [open, setOpen] = useState(false)
      return (
        <ul>
          <ListRow title="Mais opções" expanded={open} onClick={() => setOpen((v) => !v)} />
        </ul>
      )
    }
    renderV2(<Toggle />)
    const row = screen.getByRole('button', { name: 'Mais opções' })
    expect(row).toHaveAttribute('aria-expanded', 'false')
    await user.click(row)
    expect(row).toHaveAttribute('aria-expanded', 'true')
  })
})

describe('ListSection', () => {
  it('agrupa linhas sob um título e um total à direita, sem card por linha', async () => {
    renderV2(
      <ListSection
        title="Gastos"
        total={<Money value="9572.10" />}
        action={{ label: 'Ver todos', href: '/transactions' }}
      >
        <ListRow title="Moradia" value={<Money value="2500" bare />} />
        <ListRow title="Saúde" value={<Money value="300" bare />} />
      </ListSection>,
    )
    const section = screen.getByRole('region', { name: 'Gastos' })
    expect(within(section).getByRole('heading', { level: 2, name: 'Gastos' })).toBeVisible()
    expect(within(section).getAllByRole('listitem')).toHaveLength(2)
    expect(within(section).getByRole('link', { name: 'Ver todos' })).toHaveAttribute(
      'href',
      '/transactions',
    )
    expect(section.querySelector('ul')).toHaveClass('divide-y', 'rounded-card')
    await expectNoA11yViolations(section)
  })

  it('variante de grupo usa cabeçalho de 13 px e a lista pode ser plana', () => {
    renderV2(
      <ListSection title="Hoje" variant="group" flat headingLevel={3} total="−42,90">
        <ListRow title="iFood" />
      </ListSection>,
    )
    expect(screen.getByRole('heading', { level: 3, name: 'Hoje' })).toHaveClass('text-secondary')
    expect(screen.getByRole('list')).not.toHaveClass('rounded-card')
  })

  it('a ação pode ser um botão', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    renderV2(
      <ListSection title="Cartões" action={{ label: 'Ver todos', onClick }}>
        <ListRow title="Cartão Alfa" />
      </ListSection>,
    )
    await user.click(screen.getByRole('button', { name: 'Ver todos' }))
    expect(onClick).toHaveBeenCalledOnce()
  })
})

describe('ListSection rodapé e vazio', () => {
  it('o rodapé é a última linha, com adicionar (ícone) e ação secundária', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    renderV2(
      <ListSection
        title="Metas"
        footer={{
          add: { label: 'Nova meta', onClick },
          secondary: { label: 'Arquivadas (2)', href: '/goals' },
        }}
      >
        <ListRow title="Viagem" />
      </ListSection>,
    )
    const items = screen.getAllByRole('listitem')
    const last = items[items.length - 1] as HTMLElement
    const add = within(last).getByRole('button', { name: 'Nova meta' })
    expect(add.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(add).toHaveClass('text-copy', 'text-primary', 'min-h-11')
    expect(within(last).getByRole('link', { name: 'Arquivadas (2)' })).toHaveClass(
      'text-secondary',
      'text-primary',
    )
    await user.click(add)
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('mostra a linha vazia só quando não há filhos', () => {
    const { rerender } = renderV2(
      <ListSection title="Metas" empty="Nenhuma meta.">
        {[]}
      </ListSection>,
    )
    expect(screen.getByText('Nenhuma meta.')).toHaveClass('text-copy', 'text-ink-muted')
    rerender(
      <ListSection title="Metas" empty="Nenhuma meta.">
        <ListRow title="Viagem" />
      </ListSection>,
    )
    expect(screen.queryByText('Nenhuma meta.')).toBeNull()
  })
})

describe('AttentionRow', () => {
  it('é uma linha com ícone âmbar, frase curta, valor e ação por toque', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    renderV2(
      <AttentionList label="Precisa de você">
        <AttentionRow icon={<Receipt />} value={<Money value="310" bare />} onClick={onClick}>
          Fatura Alfa vence em 3 dias
        </AttentionRow>
        <AttentionRow icon={<Receipt />} href="/transactions">
          2 transferências para confirmar
        </AttentionRow>
      </AttentionList>,
    )
    const region = screen.getByRole('region', { name: 'Precisa de você' })
    const first = within(region).getByRole('button', { name: /Fatura Alfa vence em 3 dias/ })
    expect(first).toHaveTextContent('R$ 310,00')
    expect(first.querySelector('span[aria-hidden="true"]')).toHaveClass(
      'bg-attention-soft',
      'text-attention',
    )
    await user.click(first)
    expect(onClick).toHaveBeenCalledOnce()
    expect(
      within(region).getByRole('link', { name: '2 transferências para confirmar' }),
    ).toHaveAttribute('href', '/transactions')
    await expectNoA11yViolations(region)
  })

  it('não renderiza nada quando não há o que mostrar (silêncio)', () => {
    const { container } = renderV2(<AttentionList label="Precisa de você">{[]}</AttentionList>)
    expect(container).toBeEmptyDOMElement()
  })
})
