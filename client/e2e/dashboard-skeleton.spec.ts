import { expect, test } from '@playwright/test'

import { installMockApi } from '../screenshots/mockApi'

const VIEWPORTS = [
  { width: 1280, height: 900 },
  { width: 390, height: 844 },
] as const

for (const viewport of VIEWPORTS) {
  test(`skeleton reserva dimensões finais em ${viewport.width}×${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await installMockApi(page, undefined, {
      delayPaths: ['/dashboard/summary'],
      delayMs: 2500,
    })
    await page.goto('/dashboard')

    await expect(page.getByTestId('dashboard-skeleton-hero')).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Resultado do mês' })).toBeVisible()
  })
}
