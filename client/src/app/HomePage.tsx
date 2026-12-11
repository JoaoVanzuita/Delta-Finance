import {
  ArrowLeftRight,
  LayoutDashboard,
  ShieldCheck,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { Link } from 'react-router'

import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@/lib/cn'

const MODULES = [
  {
    icon: Wallet,
    title: 'Contas e cartões',
    description: 'Saldos, faturas e limites organizados por instituição e ciclo.',
  },
  {
    icon: ArrowLeftRight,
    title: 'Transações e categorias',
    description: 'Movimentações importadas ou manuais, com correção e auditoria.',
  },
  {
    icon: TrendingUp,
    title: 'Investimentos e patrimônio',
    description: 'Posições, proventos e a composição entre ativos e passivos.',
  },
  {
    icon: Target,
    title: 'Metas e transferências',
    description: 'Planejamento explícito e conciliação com a instituição.',
  },
] as const

/**
 * Home pública independente. Visitantes autenticados são encaminhados ao
 * Dashboard pela rota, sem renderizar a sidebar autenticada aqui.
 */
export function HomePage() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-10">
      <header className="space-y-4">
        <p className="overline text-ink-muted">Controle financeiro pessoal</p>
        <div className="max-w-2xl space-y-3">
          <h1 className="text-display font-bold tracking-tight text-ink">Delta Finance</h1>
          <div aria-hidden="true" className="period-thread w-24" />
          <p className="text-body text-ink-muted">
            Um painel privado para acompanhar quanto você tem, quanto entrou, quanto saiu e o que
            precisa de atenção.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link to="/login" className={cn(buttonVariants({ variant: 'primary', size: 'lg' }))}>
            Entrar
          </Link>
          <Link to="/register" className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }))}>
            Criar conta
          </Link>
        </div>
      </header>

      <section aria-labelledby="modules-heading" className="space-y-4">
        <div className="space-y-1">
          <h2 id="modules-heading" className="text-section-title font-semibold text-ink">
            O que você encontra
          </h2>
        </div>

        <ul className="grid gap-3 sm:grid-cols-2">
          {MODULES.map((module) => (
            <li key={module.title}>
              <div className="flex h-full gap-3 rounded-card border border-line bg-surface p-4 shadow-card">
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-soft text-primary"
                >
                  <module.icon className="size-5" />
                </span>
                <div className="space-y-1">
                  <h3 className="text-copy font-semibold text-ink">{module.title}</h3>
                  <p className="text-secondary text-ink-muted">{module.description}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface-muted p-4">
        <div className="flex items-center gap-3">
          <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-income" />
          <p className="text-copy text-ink">
            Instalação self-hosted. Nenhum dado é enviado a serviços de terceiros pela interface.
          </p>
        </div>
        <Link to="/dashboard" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}>
          Abrir Início
          <LayoutDashboard aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </div>
  )
}
