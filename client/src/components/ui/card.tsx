import type { HTMLAttributes } from 'react'

import { cn } from '@/lib/cn'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  readonly variant?: 'default' | 'muted' | 'primary' | 'danger'
}

const cardVariants = {
  default: 'border-line bg-surface',
  muted: 'border-line bg-surface-muted',
  primary: 'border-primary/25 bg-primary-soft',
  danger: 'border-expense/35 bg-expense-soft',
} as const

export function Card({ className, variant = 'default', ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-card border text-ink shadow-[var(--shadow-card)]',
        cardVariants[variant],
        className,
      )}
      {...props}
    />
  )
}
