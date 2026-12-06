import { Link } from 'react-router'
import { Wallet } from 'lucide-react'

import { buttonVariants } from '@/components/ui/button-variants'
import { PageHeader } from '@/components/ui/page-header'
import { cn } from '@/lib/cn'
import { ConnectInstitutionLink } from '@/features/integration/components/ConnectInstitutionLink'

import { CardsSection } from '../components/CardsSection'

/**
 * Página transitória de cartões.
 *
 * `/cards` redireciona para Contas e cartões; esta página permanece disponível
 * para links não atualizados e para testes de composição da seção.
 */
export function CardsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Cartões de crédito"
        actions={
          <>
            <ConnectInstitutionLink from="cards" />
            <Link to="/accounts" className={cn(buttonVariants({ variant: 'secondary' }))}>
              <Wallet aria-hidden="true" className="size-4" />
              Ver contas
            </Link>
          </>
        }
      />
      <CardsSection />
    </div>
  )
}
