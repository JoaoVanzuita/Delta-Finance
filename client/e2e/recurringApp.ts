import { expect, type Page } from '@playwright/test'

import { createRecurringMock } from '../screenshots/recurringMock'
import { installMockApi } from '../screenshots/mockApi'

/** Aplicação com relógio fixo e estado sintético das previsões sob controle do teste. */
export async function openRecurring(page: Page, day = '2027-05-04') {
  let today = day
  await page.clock.setFixedTime(new Date(`${today}T12:00:00-03:00`))
  await installMockApi(page)
  const recurring = createRecurringMock(() => today)
  await page.route('**/api/v1/recurring/**', async (route) => {
    const request = route.request()
    const response = recurring.handle(
      request.method(),
      new URL(request.url()),
      request.method() === 'GET' ? null : request.postDataJSON(),
    )
    await route.fulfill({
      status: response?.status ?? 404,
      contentType: 'application/json',
      body: JSON.stringify(response?.body ?? {}),
    })
  })
  await page.goto('/recurring')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agenda de compromissos')
  return {
    recurring,
    async moveTo(next: string) {
      today = next
      await page.clock.setFixedTime(new Date(`${today}T12:00:00-03:00`))
      await page.reload()
    },
  }
}
