import type { ReactElement } from 'react'

import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'

import { ValueVisibilityProvider } from '@/features/dashboard/visibility'

const NAMESPACE = 'ds-test'
const KEY = `delta.dashboard.visibility.${NAMESPACE}`

/** Renderiza com roteador e com a privacidade ligada/desligada por usuário fictício. */
export function renderV2(ui: ReactElement, options: { hidden?: boolean } = {}) {
  window.localStorage.setItem(KEY, String(options.hidden ?? false))
  return render(
    <MemoryRouter>
      <ValueVisibilityProvider namespace={NAMESPACE}>{ui}</ValueVisibilityProvider>
    </MemoryRouter>,
  )
}

export function clearV2Storage() {
  window.localStorage.removeItem(KEY)
}
