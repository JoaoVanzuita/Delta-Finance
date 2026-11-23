import { useEffect, useMemo, useRef, useState } from 'react'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { invalidateIntegrationViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'

import { connectionsApi, integrationsApi, type Connection } from '@/lib/api/finance'
import { AdvancedPluggyCredentialsSection } from './AdvancedPluggyCredentialsSection'
import { ConnectionCodeStep } from './ConnectionCodeStep'
import { OnboardingStepIndicator, type OnboardingStep } from './OnboardingStepIndicator'
import { normalizeOnboardingFrom, type OnboardingFrom } from '../onboardingRoutes'

const STEPS: readonly OnboardingStep[] = ['intro', 'credentials', 'code']

interface ConnectionOnboardingWizardProps {
  /** Contexto de retorno; quando ausente é lido de `?from=`. */
  readonly from?: OnboardingFrom
  /** Etapa inicial; quando ausente é lida de `?step=`. */
  readonly initialStep?: string
}

function normalizeStep(value: string | null, credentialsConfigured: boolean): OnboardingStep {
  const requested = STEPS.includes(value as OnboardingStep) ? (value as OnboardingStep) : 'intro'
  if (requested === 'credentials' && credentialsConfigured) {
    return 'code'
  }
  if (requested === 'code' && !credentialsConfigured) {
    return 'credentials'
  }
  return requested
}

/**
 * Wizard de página inteira da jornada de conexão.
 *
 * `from`/`step` vivem apenas na URL; Client Secret e código da conexão ficam em
 * memória React e são redigitados após recarregar. A etapa é normalizada
 * conforme as credenciais configuradas.
 */
export function ConnectionOnboardingWizard({
  from: fromProp,
  initialStep,
}: ConnectionOnboardingWizardProps) {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [reviewingCredentials, setReviewingCredentials] = useState(false)

  const from = fromProp ?? normalizeOnboardingFrom(searchParams.get('from'))
  const requestedStep = initialStep ?? searchParams.get('step')

  const integrationQuery = useQuery({
    queryKey: queryKeys.integration,
    queryFn: integrationsApi.integration,
  })
  const connectionsQuery = useQuery({
    queryKey: queryKeys.connections,
    queryFn: connectionsApi.connections,
  })

  const integration = integrationQuery.data
  const configured = Boolean(integration?.clientIdMasked)
  const step = useMemo(() => {
    // Antes de a configuração carregar, não normaliza: evita reescrever a URL
    // com um palpite de “credenciais ausentes”.
    if (!integrationQuery.isSuccess) {
      return STEPS.includes(requestedStep as OnboardingStep)
        ? (requestedStep as OnboardingStep)
        : 'intro'
    }
    return normalizeStep(requestedStep, configured)
  }, [requestedStep, configured, integrationQuery.isSuccess])

  // Mantém a URL coerente com a etapa normalizada sem empilhar histórico.
  useEffect(() => {
    if (!integrationQuery.isSuccess) return
    if (searchParams.get('step') === step && searchParams.get('from') === from) return
    const next = new URLSearchParams(searchParams)
    next.set('from', from)
    next.set('step', step)
    setSearchParams(next, { replace: true })
  }, [integrationQuery.isSuccess, step, from, searchParams, setSearchParams])

  useEffect(() => {
    headingRef.current?.focus()
  }, [step])

  const connections = connectionsQuery.data?.items ?? []
  const connectionCount = integration?.connectionCount ?? connections.length
  const connectionLimit = integration?.connectionLimit
  const limitReached = connectionLimit !== undefined && connectionCount >= connectionLimit

  function goToStep(next: OnboardingStep) {
    const params = new URLSearchParams(searchParams)
    params.set('from', from)
    params.set('step', next)
    setSearchParams(params)
  }

  function handleConnected(connection: Connection) {
    void invalidateIntegrationViews(queryClient)
    navigate(`/settings/integration?connected=1&from=${from}`, {
      state: { connectionId: connection.id },
    })
  }

  const titles: Record<OnboardingStep, string> = {
    intro: 'Entenda como conectar sua instituição',
    credentials: 'Configure o Meu Pluggy',
    code: 'Informe o código da conexão',
  }

  return (
    <div className="space-y-6">
      <OnboardingStepIndicator current={step} credentialsRequired={!configured} />

      <div className="rounded-panel border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-7">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-section-title font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          {titles[step]}
        </h2>
        <p role="status" aria-live="polite" className="sr-only">
          Etapa{' '}
          {step === 'intro' ? 'inicial' : step === 'credentials' ? 'de credenciais' : 'de código'}.
        </p>

        {integrationQuery.isError ? (
          <Alert variant="danger" role="alert" className="mt-4">
            Não foi possível consultar a configuração do Meu Pluggy. Tente novamente.
          </Alert>
        ) : null}

        {step === 'intro' ? (
          <div className="mt-4 space-y-5">
            <div className="space-y-2 text-body-sm text-ink-muted">
              <p>
                A autorização da instituição acontece no{' '}
                <strong className="text-ink">Meu Pluggy</strong>. O Delta apenas lê os dados que
                você autorizar.
              </p>
              <ul className="list-disc space-y-1 pl-5">
                <li>O Delta não executa pagamentos.</li>
                <li>
                  A atualização dos dados costuma ocorrer na cadência suportada pelo provedor,
                  atualmente diária.
                </li>
                <li>
                  Você vai precisar do <strong className="text-ink">código da conexão</strong>,
                  exibido pelo Meu Pluggy depois da autorização.
                </li>
                <li>
                  {configured
                    ? 'Suas credenciais do Meu Pluggy já estão configuradas.'
                    : 'Será necessário informar as credenciais da sua aplicação pessoal Meu Pluggy.'}
                </li>
              </ul>
            </div>

            {limitReached &&
            connectionLimit !== undefined &&
            integration?.connectionLimitCheckedAt ? (
              <Alert variant="warning">
                O limite do conector foi atingido. Administre ou remova uma conexão antes de
                adicionar outra.
              </Alert>
            ) : null}

            <div className="flex flex-wrap items-center gap-3">
              <Button
                size="lg"
                disabled={limitReached}
                onClick={() => goToStep(configured ? 'code' : 'credentials')}
                leadingIcon={<ArrowRight aria-hidden="true" className="size-4" />}
              >
                Continuar
              </Button>
              <Link
                to="/settings/integration"
                className="inline-flex min-h-11 items-center text-body-sm font-semibold text-action underline underline-offset-4 hover:text-action-hover"
              >
                Voltar para instituições conectadas
              </Link>
            </div>
          </div>
        ) : null}

        {step === 'credentials' ? (
          <div className="mt-4 space-y-4">
            <p className="flex items-center gap-2 text-body-sm text-ink-muted">
              <ShieldCheck aria-hidden="true" className="size-4 text-ink-muted" />O Client Secret é
              write-only: não é exibido depois de salvo e não fica gravado no navegador.
            </p>
            <AdvancedPluggyCredentialsSection
              integration={integration}
              submitLabel="Salvar e continuar"
              onSaved={() => goToStep('code')}
              onCancel={() => goToStep('intro')}
            />
          </div>
        ) : null}

        {step === 'code' ? (
          <div className="mt-4">
            {configured ? (
              <div className="mb-4 rounded-card border border-line bg-surface-muted p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-body-sm text-ink-muted">
                    Meu Pluggy configurado · Client ID{' '}
                    <span className="font-medium text-ink">{integration?.clientIdMasked}</span>
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setReviewingCredentials((current) => !current)}
                  >
                    {reviewingCredentials ? 'Fechar revisão' : 'Revisar credenciais'}
                  </Button>
                </div>
                {reviewingCredentials ? (
                  <div className="mt-3 border-t border-line pt-3">
                    <AdvancedPluggyCredentialsSection
                      integration={integration}
                      submitLabel="Salvar credenciais"
                      onSaved={() => setReviewingCredentials(false)}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
            {limitReached ? (
              <Alert variant="warning" className="mb-4">
                O limite do conector foi atingido. O envio do código fica bloqueado até que uma
                conexão seja administrada ou removida.
              </Alert>
            ) : null}
            <ConnectionCodeStep
              connectionCount={connectionCount}
              connectionLimit={connectionLimit}
              connectionLimitCheckedAt={integration?.connectionLimitCheckedAt}
              onConnected={handleConnected}
              onManageConnections={() => navigate('/settings/integration')}
            />
            <div className="mt-4 border-t border-line pt-4">
              <Button
                variant="secondary"
                onClick={() => goToStep(configured ? 'intro' : 'credentials')}
              >
                Voltar
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
