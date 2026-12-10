import type { RecurringRule } from '@/lib/api/finance'
import { formatDate } from '@/lib/format'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

import { ACCOUNT_REMOVED, FREQUENCIES, RULE_STATES } from '../labels'
import { RuleLifecycle } from './RuleLifecycle'

export function RuleList({
  rules,
  onEdit,
  onHistory,
}: {
  readonly rules: readonly RecurringRule[]
  readonly onEdit: (rule: RecurringRule) => void
  readonly onHistory: (rule: RecurringRule) => void
}) {
  return (
    <section aria-labelledby="rules-title" className="space-y-3">
      <h2 id="rules-title" className="text-section-title font-semibold text-ink">
        Regras
      </h2>
      {rules
        .filter((rule) => rule.state !== 'ENDED')
        .map((rule) => (
          <article
            key={rule.id}
            aria-label={rule.name}
            className="space-y-2 rounded-card border border-line bg-surface p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-body font-semibold text-ink">{rule.name}</h3>
              {rule.state === 'PAUSED' ? <Badge>{RULE_STATES[rule.state]}</Badge> : null}
            </div>
            <p className="text-body-sm text-ink-muted">
              {FREQUENCIES[rule.frequency]}
              {rule.state === 'ACTIVE' && rule.nextExpectedOn
                ? ` · Próxima data: ${formatDate(rule.nextExpectedOn)}`
                : ''}
            </p>
            {rule.account == null && rule.state !== 'ENDED' ? (
              <p className="text-body-sm text-ink">{ACCOUNT_REMOVED}</p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {rule.actions.includes('EDIT') ? (
                <Button type="button" variant="secondary" onClick={() => onEdit(rule)}>
                  Editar
                </Button>
              ) : null}
              <RuleLifecycle rule={rule} />
              <Button type="button" variant="ghost" onClick={() => onHistory(rule)}>
                Histórico
              </Button>
            </div>
          </article>
        ))}
    </section>
  )
}
