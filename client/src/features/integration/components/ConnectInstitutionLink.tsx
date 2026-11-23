import type { ReactNode } from 'react'

import { Landmark } from 'lucide-react'
import { Link } from 'react-router'

import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@/lib/cn'

import { connectInstitutionPath, type OnboardingFrom } from '../onboardingRoutes'

interface ConnectInstitutionLinkProps {
  readonly from: OnboardingFrom
  readonly label?: string
  readonly variant?: 'primary' | 'secondary' | 'ghost'
  readonly size?: 'sm' | 'md' | 'lg'
  readonly className?: string
  readonly showIcon?: boolean
  readonly children?: ReactNode
}

/**
 * CTA compartilhada “Conectar instituição”.
 *
 * Todas as entradas (Contas, Cartões, Dashboard vazio e página central) usam o
 * mesmo componente e a mesma rota para preservar o contexto de retorno.
 */
export function ConnectInstitutionLink({
  from,
  label = 'Conectar instituição',
  variant = 'primary',
  size = 'md',
  className,
  showIcon = true,
  children,
}: ConnectInstitutionLinkProps) {
  return (
    <Link
      to={connectInstitutionPath(from)}
      className={cn(buttonVariants({ variant, size }), className)}
    >
      {showIcon ? <Landmark aria-hidden="true" className="size-4" /> : null}
      <span>{children ?? label}</span>
    </Link>
  )
}
