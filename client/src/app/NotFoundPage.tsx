import { Link } from 'react-router'

import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@/lib/cn'

/** 404: não revela nada sobre recursos de outros usuários. */
export function NotFoundPage({ authenticated = false }: { authenticated?: boolean }) {
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-page-title font-bold tracking-tight text-ink">Página não encontrada</h1>
      <div className="flex flex-wrap gap-3 pt-1">
        {authenticated ? (
          <>
            <Link to="/dashboard" className={cn(buttonVariants({ variant: 'primary' }))}>
              Ir para o Dashboard
            </Link>
            <Link to="/accounts" className={cn(buttonVariants({ variant: 'secondary' }))}>
              Ver contas
            </Link>
          </>
        ) : (
          <>
            <Link to="/" className={cn(buttonVariants({ variant: 'primary' }))}>
              Ir para o início
            </Link>
            <Link to="/login" className={cn(buttonVariants({ variant: 'secondary' }))}>
              Entrar
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
