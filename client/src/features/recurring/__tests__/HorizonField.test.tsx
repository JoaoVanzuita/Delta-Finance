import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { recurringApi } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

import { HorizonField } from '../components/HorizonField'

const settings = { horizonDays: 30, version: 2, today: '2027-05-04', endsOn: '2027-06-02' }

async function submit(value: string) {
  const field = screen.getByLabelText('Dias de previsão', { selector: 'input' })
  await userEvent.clear(field)
  await userEvent.type(field, value)
  await userEvent.click(screen.getByRole('button', { name: 'Salvar dias de previsão' }))
}

describe('HorizonField', () => {
  beforeEach(() => vi.restoreAllMocks())

  it.each(['1', '90'])('aceita %s', async (value) => {
    const update = vi.spyOn(recurringApi, 'updateSettings').mockResolvedValue(settings)
    renderWithProviders(<HorizonField settings={settings} />)
    await submit(value)
    await waitFor(() => expect(update).toHaveBeenCalledWith(Number(value), 2))
  })

  it.each(['0', '91'])('recusa %s sem alterar a preferência', async (value) => {
    const update = vi.spyOn(recurringApi, 'updateSettings')
    renderWithProviders(<HorizonField settings={settings} />)
    await submit(value)
    expect(screen.getByText('Escolha de 1 a 90 dias.')).toBeVisible()
    expect(update).not.toHaveBeenCalled()
  })
})
