import type { RecurringImpact, RecurringTransaction } from '@/lib/api/finance'

import { ImpactSummary } from './ImpactSummary'
import { TransactionRecord } from './TransactionRecord'

/** Resultado de uma associação: o lançamento escolhido e o que ainda está previsto. */
export function MatchResult({
  transaction,
  impact,
}: {
  readonly transaction: RecurringTransaction | null
  readonly impact?: RecurringImpact | null
}) {
  return (
    <div className="space-y-3">
      {transaction ? <TransactionRecord transaction={transaction} linked /> : null}
      {impact ? <ImpactSummary impact={impact} settled /> : null}
    </div>
  )
}
