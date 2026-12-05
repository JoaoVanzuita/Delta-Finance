import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, it } from 'vitest'

import { MonthStepper } from '../month-stepper'

it('desloca um mês e confirma ou cancela a escolha com retorno de foco', async () => {
  function Example() {
    const [month, setMonth] = useState('2026-01')
    return <MonthStepper month={month} onChange={setMonth} />
  }
  render(<Example />)
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
  const trigger = screen.getByRole('button', { name: /dezembro de 2025/ })
  await user.click(trigger)
  let dialog = within(screen.getByRole('dialog', { name: 'Escolher mês' }))
  await user.selectOptions(dialog.getByLabelText('Mês'), '02')
  await user.keyboard('{Escape}')
  expect(trigger).toHaveFocus()
  await user.click(trigger)
  dialog = within(screen.getByRole('dialog', { name: 'Escolher mês' }))
  await user.selectOptions(dialog.getByLabelText('Mês'), '02')
  await user.clear(dialog.getByLabelText('Ano'))
  await user.type(dialog.getByLabelText('Ano'), '2024')
  await user.click(dialog.getByRole('button', { name: 'Confirmar' }))
  expect(screen.getByRole('button', { name: /fevereiro de 2024/ })).toHaveFocus()
  await user.click(screen.getByRole('button', { name: 'Próximo mês' }))
  expect(screen.getByRole('button', { name: /março de 2024/ })).toBeVisible()
})
