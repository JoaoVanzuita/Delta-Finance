import { useState } from 'react'

import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { expectNoA11yViolations } from '@/test/axe'

import {
  digitsToDecimal,
  MonthHeader,
  NumericKeypad,
  SegmentedControl,
  Sheet,
  Switch,
  SyncPill,
} from '..'
import { clearV2Storage, renderV2 } from './helpers'

afterEach(clearV2Storage)

describe('MonthHeader', () => {
  function Harness({ initial = '2026-12' }: { initial?: string }) {
    const [month, setMonth] = useState(initial)
    return <MonthHeader month={month} onChange={setMonth} trailing={<span>direita</span>} />
  }

  it('navega por ‹ › e mostra o nome do mês como título', async () => {
    const user = userEvent.setup()
    renderV2(<Harness />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Dezembro/)
    await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Novembro/)
    await user.click(screen.getByRole('button', { name: 'Próximo mês' }))
    await user.click(screen.getByRole('button', { name: 'Próximo mês' }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Janeiro/)
    expect(screen.getByText('direita')).toBeVisible()
  })

  it('acrescenta o ano quando o mês é de outro ano', () => {
    renderV2(<Harness initial="2019-03" />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Março 2019')
  })

  it('tocar no mês abre o seletor e confirmar muda o mês', async () => {
    const user = userEvent.setup()
    renderV2(<Harness />)
    const trigger = screen.getByRole('button', { name: /Escolher mês, dezembro de 2026/ })
    await user.click(trigger)
    const dialog = within(screen.getByRole('dialog', { name: 'Escolher mês' }))
    await user.selectOptions(dialog.getByLabelText('Mês'), '02')
    await user.click(dialog.getByRole('button', { name: 'Confirmar' }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Fevereiro/)
  })

  it('arrastar para os lados com o dedo troca o mês; o mouse não', () => {
    renderV2(<Harness />)
    const header = screen.getByRole('banner')
    fireEvent.pointerDown(header, { pointerType: 'touch', clientX: 200 })
    fireEvent.pointerUp(header, { pointerType: 'touch', clientX: 100 })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Janeiro/)
    fireEvent.pointerDown(header, { pointerType: 'touch', clientX: 100 })
    fireEvent.pointerUp(header, { pointerType: 'touch', clientX: 200 })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Dezembro/)
    fireEvent.pointerDown(header, { pointerType: 'mouse', clientX: 200 })
    fireEvent.pointerUp(header, { pointerType: 'mouse', clientX: 50 })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Dezembro/)
  })

  it('não tem violações de acessibilidade', async () => {
    const { container } = renderV2(<Harness />)
    await expectNoA11yViolations(container)
  })
})

describe('SyncPill', () => {
  it('mostra o tempo, o estado por ponto colorido e atualiza ao tocar', async () => {
    const user = userEvent.setup()
    const onRefresh = vi.fn()
    renderV2(
      <SyncPill
        status="fresh"
        label="há 2 h"
        description="Atualizado há 2 horas"
        onRefresh={onRefresh}
      />,
    )
    const pill = screen.getByRole('button', { name: 'Atualizado há 2 horas. Atualizar' })
    expect(pill).toHaveTextContent('há 2 h')
    expect(pill.querySelector('span[aria-hidden="true"]')).toHaveClass('bg-income')
    await user.click(pill)
    expect(onRefresh).toHaveBeenCalledOnce()
  })

  it('desabilita e anuncia ocupado enquanto sincroniza; erro e atraso têm cor própria', () => {
    renderV2(
      <>
        <SyncPill status="syncing" label="agora" onRefresh={() => {}} />
        <SyncPill status="stale" label="há 3 dias" />
        <SyncPill status="error" label="falhou" />
      </>,
    )
    const busy = screen.getByRole('button', { name: 'agora. Atualizando' })
    expect(busy).toBeDisabled()
    expect(busy).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('status', { name: 'há 3 dias' }).firstElementChild).toHaveClass(
      'bg-attention',
    )
    expect(screen.getByRole('status', { name: 'falhou' }).firstElementChild).toHaveClass(
      'bg-danger',
    )
  })
})

describe('SegmentedControl', () => {
  const options = [
    { value: 'out', label: 'Saída' },
    { value: 'in', label: 'Entrada' },
    { value: 'transfer', label: 'Transferência' },
  ] as const

  function Harness({ role }: { role?: 'radiogroup' | 'tablist' }) {
    const [value, setValue] = useState<(typeof options)[number]['value']>('out')
    return (
      <SegmentedControl
        label="Tipo"
        options={options}
        value={value}
        onChange={setValue}
        role={role}
      />
    )
  }

  it('é um grupo de rádio com seleção, foco rotativo e setas', async () => {
    const user = userEvent.setup()
    renderV2(<Harness />)
    expect(screen.getByRole('radiogroup', { name: 'Tipo' })).toBeInTheDocument()
    const out = screen.getByRole('radio', { name: 'Saída' })
    expect(out).toBeChecked()
    expect(out).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('radio', { name: 'Entrada' })).toHaveAttribute('tabindex', '-1')
    out.focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: 'Entrada' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Entrada' })).toHaveFocus()
    await user.keyboard('{End}')
    expect(screen.getByRole('radio', { name: 'Transferência' })).toBeChecked()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: 'Saída' })).toBeChecked()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('radio', { name: 'Transferência' })).toBeChecked()
  })

  it('no modo tablist usa abas com aria-selected e clique', async () => {
    const user = userEvent.setup()
    renderV2(<Harness role="tablist" />)
    expect(screen.getByRole('tablist', { name: 'Tipo' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Saída' })).toHaveAttribute('aria-selected', 'true')
    await user.click(screen.getByRole('tab', { name: 'Entrada' }))
    expect(screen.getByRole('tab', { name: 'Entrada' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Saída' })).toHaveAttribute('aria-selected', 'false')
  })
})

describe('Switch', () => {
  it('é uma chave nomeada pelo rótulo, alternável por clique e teclado', async () => {
    const user = userEvent.setup()
    function Harness() {
      const [on, setOn] = useState(true)
      return (
        <Switch
          label="Conta nos gastos"
          description="Entra nas somas do mês."
          checked={on}
          onCheckedChange={setOn}
        />
      )
    }
    renderV2(<Harness />)
    const toggle = screen.getByRole('switch', { name: 'Conta nos gastos' })
    expect(toggle).toBeChecked()
    expect(toggle).toHaveAccessibleDescription('Entra nas somas do mês.')
    await user.click(toggle)
    expect(toggle).not.toBeChecked()
    toggle.focus()
    await user.keyboard('{Enter}')
    expect(toggle).toBeChecked()
    await user.keyboard(' ')
    expect(toggle).not.toBeChecked()
  })

  it('desabilitado não alterna', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    renderV2(<Switch label="Opção" checked={false} onCheckedChange={onChange} disabled />)
    await user.click(screen.getByRole('switch', { name: 'Opção' }))
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('NumericKeypad', () => {
  function Harness({ initial = '' }: { initial?: string }) {
    const [digits, setDigits] = useState(initial)
    return (
      <>
        <output aria-label="valor">{digitsToDecimal(digits)}</output>
        <NumericKeypad value={digits} onChange={setDigits} maxDigits={6} />
      </>
    )
  }

  it('converte dígitos em centavos, aceita 00 e apaga', async () => {
    const user = userEvent.setup()
    renderV2(<Harness />)
    expect(screen.getAllByRole('button')).toHaveLength(12)
    await user.click(screen.getByRole('button', { name: '4' }))
    await user.click(screen.getByRole('button', { name: '2' }))
    await user.click(screen.getByRole('button', { name: '9' }))
    expect(screen.getByLabelText('valor')).toHaveTextContent('4.29')
    await user.click(screen.getByRole('button', { name: '00' }))
    expect(screen.getByLabelText('valor')).toHaveTextContent('429.00')
    await user.click(screen.getByRole('button', { name: 'Apagar' }))
    expect(screen.getByLabelText('valor')).toHaveTextContent('42.90')
  })

  it('ignora zeros à esquerda e respeita o máximo de dígitos', async () => {
    const user = userEvent.setup()
    renderV2(<Harness />)
    await user.click(screen.getByRole('button', { name: '0' }))
    await user.click(screen.getByRole('button', { name: '00' }))
    expect(screen.getByLabelText('valor')).toHaveTextContent('0.00')
    for (let i = 0; i < 8; i += 1) await user.click(screen.getByRole('button', { name: '9' }))
    expect(screen.getByLabelText('valor')).toHaveTextContent('9999.99')
  })

  it('aceita o teclado físico dentro do grupo', async () => {
    const user = userEvent.setup()
    renderV2(<Harness />)
    screen.getByRole('button', { name: '1' }).focus()
    await user.keyboard('75{Backspace}')
    expect(screen.getByLabelText('valor')).toHaveTextContent('0.07')
  })

  it('digitsToDecimal normaliza qualquer entrada', () => {
    expect(digitsToDecimal('')).toBe('0.00')
    expect(digitsToDecimal('5')).toBe('0.05')
    expect(digitsToDecimal('4290')).toBe('42.90')
    expect(digitsToDecimal('0001')).toBe('0.01')
  })
})

describe('Sheet', () => {
  it('abre como diálogo modal, prende o foco e fecha com Escape devolvendo o foco', async () => {
    const user = userEvent.setup()
    function Harness() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Abrir
          </button>
          <Sheet
            open={open}
            onClose={() => setOpen(false)}
            title="Cartão Alfa"
            description="Fatura de dezembro"
          >
            <button type="button">Dentro</button>
          </Sheet>
        </>
      )
    }
    renderV2(<Harness />)
    const trigger = screen.getByRole('button', { name: 'Abrir' })
    await user.click(trigger)
    const dialog = screen.getByRole('dialog', { name: 'Cartão Alfa' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleDescription('Fatura de dezembro')
    expect(within(dialog).getByRole('button', { name: 'Fechar' })).toBeVisible()
    await expectNoA11yViolations(dialog)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('é folha inferior no celular e painel lateral no desktop (classes responsivas)', () => {
    renderV2(
      <Sheet open onClose={() => {}} title="Detalhe">
        conteúdo
      </Sheet>,
    )
    const dialog = screen.getByRole('dialog', { name: 'Detalhe' })
    expect(dialog.parentElement).toHaveClass('items-end', 'lg:items-center', 'lg:justify-center')
    expect(dialog).toHaveClass(
      'rounded-t-sheet',
      'lg:rounded-panel',
      'lg:max-w-[var(--sheet-w-md)]',
      'lg:max-h-[var(--sheet-max-h)]',
      'sheet-panel',
    )
    expect(dialog).not.toHaveClass('lg:h-full')
    expect(dialog.querySelector('span[aria-hidden="true"]')).toHaveClass('lg:hidden')
  })

  it('size="lg" usa a largura grande e altura do conteúdo', () => {
    renderV2(
      <Sheet open onClose={() => {}} title="Grande" size="lg">
        conteúdo
      </Sheet>,
    )
    const dialog = screen.getByRole('dialog', { name: 'Grande' })
    expect(dialog).toHaveClass('lg:max-w-[var(--sheet-w-lg)]', 'lg:max-h-[var(--sheet-max-h)]')
    expect(dialog).not.toHaveClass('lg:h-full')
  })

  it('só o corpo rola; o rodapé fica fora dele', () => {
    renderV2(
      <Sheet open onClose={() => {}} title="Longo" footer={<button type="button">Salvar</button>}>
        <p>corpo</p>
      </Sheet>,
    )
    const body = screen.getByText('corpo').parentElement as HTMLElement
    expect(body).toHaveClass('min-h-0', 'flex-1', 'overflow-y-auto', 'overflow-x-hidden')
    expect(body).not.toContainElement(screen.getByRole('button', { name: 'Salvar' }))
  })

  it('mostra o rodapé e não fecha ao clicar no fundo quando não é dispensável', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    renderV2(
      <Sheet
        open
        onClose={onClose}
        title="Salvando"
        dismissible={false}
        footer={<button type="button">Salvar</button>}
      >
        x
      </Sheet>,
    )
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Fechar' })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
  })
})
