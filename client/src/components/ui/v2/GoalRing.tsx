import { cn } from '@/lib/cn'

export interface GoalRingProps {
  /** 0 a 100; valores fora do intervalo são limitados. */
  readonly percent: number
  /** Nome acessível (ex.: `Reserva de emergência`); o percentual é anunciado junto. */
  readonly label: string
  readonly tone?: 'income' | 'attention' | 'ink'
  readonly size?: number
  readonly className?: string
}

const STROKE: Record<NonNullable<GoalRingProps['tone']>, string> = {
  income: 'stroke-income',
  attention: 'stroke-attention',
  ink: 'stroke-ink',
}

const RADIUS = 18
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/** Anel de progresso de meta (44 px por padrão). Verde no caminho, âmbar quando atrasa. */
export function GoalRing({ percent, label, tone = 'income', size = 44, className }: GoalRingProps) {
  const safe = Math.max(0, Math.min(100, Number.isFinite(percent) ? Math.round(percent) : 0))
  return (
    <svg
      role="img"
      aria-label={`${label}: ${safe}%`}
      viewBox="0 0 44 44"
      width={size}
      height={size}
      className={cn('shrink-0', className)}
    >
      <circle cx="22" cy="22" r={RADIUS} fill="none" strokeWidth="5" className="stroke-track" />
      <circle
        cx="22"
        cy="22"
        r={RADIUS}
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={`${(safe / 100) * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
        transform="rotate(-90 22 22)"
        className={STROKE[tone]}
      />
    </svg>
  )
}
