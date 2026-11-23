import { Plus } from 'lucide-react'
import { Link } from 'react-router'

import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@/lib/cn'
import { ConnectInstitutionLink } from '@/features/integration/components/ConnectInstitutionLink'

/**
 * Estado inicial do Dashboard sem conexões e sem dados importados.
 *
 * A CTA primária é “Conectar instituição”; a conta manual é secundária. Não
 * substitui o Dashboard com dados.
 */
export function DashboardEmptyOnboarding() {
  return (
    <section
      aria-labelledby="dashboard-onboarding-heading"
      className="rounded-panel border border-dashed border-line-strong bg-surface p-6 sm:p-8"
    >
      <p className="overline text-ink-muted">Primeiros passos</p>
      <h2
        id="dashboard-onboarding-heading"
        className="mt-1 text-section-title font-semibold text-ink"
      >
        Comece conectando uma instituição
      </h2>
      <p className="mt-2 max-w-prose text-body-sm text-ink-muted">
        A autorização acontece no Meu Pluggy. O Delta apenas lê os dados que você autorizar e não
        executa pagamentos. A atualização ocorre na cadência suportada pelo provedor, atualmente
        diária.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <ConnectInstitutionLink from="dashboard" />
        <Link to="/accounts/new" className={cn(buttonVariants({ variant: 'secondary' }))}>
          <Plus aria-hidden="true" className="size-4" />
          Criar conta manual
        </Link>
      </div>
    </section>
  )
}
