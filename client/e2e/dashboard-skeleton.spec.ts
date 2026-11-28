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

    const skeletonSelectors = {
      hero: '[data-testid="dashboard-skeleton-hero"]',
      attention: '[data-testid="dashboard-skeleton-attention"]',
      chart: '[data-testid="dashboard-skeleton-chart"]',
      movements: '[data-testid="dashboard-skeleton-movements"]',
    }
    const skeletonBoxes = Object.fromEntries(
      await Promise.all(
        Object.entries(skeletonSelectors).map(async ([key, selector]) => [
          key,
          await page.locator(selector).boundingBox(),
        ]),
      ),
    )
    await expect(page.getByTestId('dashboard-skeleton-hero')).toBeVisible()

    await expect(page.getByRole('heading', { level: 2, name: 'Saldo em contas' })).toBeVisible()
    for (const key of ['hero', 'attention', 'chart', 'movements'] as const) {
      const finalBox = await page.locator(`[data-dashboard-block="${key}"]`).boundingBox()
      const skeletonBox = skeletonBoxes[key]
      expect(skeletonBox, `${key} skeleton`).not.toBeNull()
      expect(finalBox, `${key} final`).not.toBeNull()
      expect(Math.abs((skeletonBox?.y ?? 0) - (finalBox?.y ?? 0))).toBeLessThanOrEqual(2)
      expect(
        Math.abs((skeletonBox?.height ?? 0) - (finalBox?.height ?? 0)),
        `${key} height`,
      ).toBeLessThanOrEqual(2)
    }
  })
}
