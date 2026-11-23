import { cn } from '@/lib/cn'

export type OnboardingStep = 'intro' | 'credentials' | 'code'

interface OnboardingStepIndicatorProps {
  readonly current: OnboardingStep
  readonly credentialsRequired: boolean
}

const LABELS: Record<OnboardingStep, string> = {
  intro: 'Entender',
  credentials: 'Credenciais',
  code: 'Conectar',
}

/**
 * Progresso do fluxo em `<ol>` — não é um tablist.
 *
 * A etapa atual recebe `aria-current="step"`; o texto visível evita depender
 * apenas de cor.
 */
export function OnboardingStepIndicator({
  current,
  credentialsRequired,
}: OnboardingStepIndicatorProps) {
  const order: OnboardingStep[] = credentialsRequired
    ? ['intro', 'credentials', 'code']
    : ['intro', 'code']

  return (
    <nav aria-label="Etapas da conexão">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-muted">
        {order.map((step, index) => {
          const active = step === current
          return (
            <li key={step} className="flex items-center gap-2">
              {index > 0 ? (
                <span aria-hidden="true" className="text-line-strong">
                  /
                </span>
              ) : null}
              <span
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'inline-flex min-h-8 items-center gap-1.5 rounded-pill px-2 font-semibold',
                  active ? 'bg-primary-soft text-ink' : 'text-ink-muted',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-5 items-center justify-center rounded-pill text-[0.6875rem]',
                    active ? 'bg-primary text-on-primary' : 'bg-surface-muted text-ink-muted',
                  )}
                >
                  {index + 1}
                </span>
                {LABELS[step]}
              </span>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
