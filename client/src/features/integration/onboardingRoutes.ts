/** Contexto de origem da jornada; nunca contém dado sensível (FR-003). */
export type OnboardingFrom = 'accounts' | 'cards' | 'dashboard' | 'settings'

export const ONBOARDING_FROM_VALUES: readonly OnboardingFrom[] = [
  'accounts',
  'cards',
  'dashboard',
  'settings',
]

/** Rota única da jornada, com origem tipada. */
export function connectInstitutionPath(from: OnboardingFrom): string {
  return `/settings/integration/connect?from=${from}&step=intro`
}

export function normalizeOnboardingFrom(value: string | null): OnboardingFrom {
  return ONBOARDING_FROM_VALUES.includes(value as OnboardingFrom)
    ? (value as OnboardingFrom)
    : 'settings'
}
