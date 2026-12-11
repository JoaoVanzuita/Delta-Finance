import {
  cardsApi,
  investmentsApi,
  wealthApi,
  type CardOverviewItem,
  type WealthItem,
  type WealthManualItem,
  type WealthManualItemInput,
} from '@/lib/api/finance'
import { useEffect, useMemo, useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Banknote, CreditCard, Landmark, TrendingUp } from 'lucide-react'
import { useLocation } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import {
  CompositionBar,
  HeroFigure,
  ListRow,
  ListSection,
  Money,
  Sheet,
  Sparkbars,
} from '@/components/ui/v2'
import type { SparkbarItem } from '@/components/ui/v2'
import { PageHeader } from '@/components/ui/page-header'
import { PageFrame } from '@/components/ui/v2/PageFrame'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { ApiError } from '@/lib/api/problem'
import { currentCivilMonth, formatCivilMonth, formatDate, formatMonthShort } from '@/lib/format'
import { invalidateWealthViews } from '@/lib/invalidation'
import { lastCivilMonths } from '@/lib/month/useMonthParam'
import { queryKeys } from '@/lib/query-keys'

import { formatReturnRate } from '@/features/investments/format'

import { AccountSheet } from '../components/AccountSheet'
import { CardSheet } from '../components/CardSheet'
import { ManualItemForm } from '../components/ManualItemForm'

const HISTORY_MONTHS = 12

function messageFrom(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback
}

function sum(items: readonly WealthItem[]): string {
  return items.reduce((total, item) => total + Number(item.value), 0).toFixed(2)
}

function historyStart(month: string): string {
  const first = lastCivilMonths(month, HISTORY_MONTHS)[0] ?? month
  return `${first}-01`
}

export function WealthPage() {
  return (
    <ValueVisibilityProvider>
      <WealthContent />
    </ValueVisibilityProvider>
  )
}

/**
 * Patrimônio v2 (F33): o destino único de "quanto eu tenho". Herói com o patrimônio líquido e a
 * evolução de 12 meses; abaixo, Contas, Investimentos, Cartões (passivo) e Outros bens. Contas e
 * cartões abrem em folha; os totais vêm do servidor e aqui só se organiza.
 */
function WealthContent() {
  const queryClient = useQueryClient()
  const location = useLocation()
  const month = currentCivilMonth()
  const [accountId, setAccountId] = useState<string | null>(null)
  const [cardId, setCardId] = useState<string | null>(null)
  const [form, setForm] = useState<'new' | WealthManualItem | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<WealthManualItem | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const overviewQuery = useQuery({
    queryKey: queryKeys.wealthOverview,
    queryFn: () => wealthApi.wealthOverview(),
  })
  const historyQuery = useQuery({
    queryKey: queryKeys.wealthHistoryRange(HISTORY_MONTHS),
    queryFn: () => wealthApi.wealthHistory(historyStart(month)),
  })
  const cardsQuery = useQuery({ queryKey: queryKeys.cardOverview, queryFn: cardsApi.cardOverview })
  const manualQuery = useQuery({
    queryKey: queryKeys.wealthManualItems,
    queryFn: () => wealthApi.wealthManualItems(),
  })
  const returnsQuery = useQuery({
    queryKey: queryKeys.investmentReturns(month, month),
    queryFn: () => investmentsApi.investmentReturns(undefined, month),
  })

  const overview = overviewQuery.data
  const manualItems = useMemo(() => manualQuery.data?.items ?? [], [manualQuery.data])
  const included = useMemo(
    () => (overview?.items ?? []).filter((item) => item.included),
    [overview],
  )
  const accountItems = included.filter((item) => item.sourceType === 'ACCOUNT')
  const investmentItems = included.filter((item) => item.sourceType === 'INVESTMENT')
  const cards = (cardsQuery.data?.items ?? []).filter(
    (card) => card.status === 'ACTIVE' && card.currency === 'BRL',
  )
  const selectedCard = cards.find((card) => card.accountId === cardId) ?? null
  const yieldMonth = returnsQuery.data?.months?.at(-1) ?? null

  const bars: SparkbarItem[] = useMemo(() => {
    const snapshots = historyQuery.data ?? []
    return lastCivilMonths(month, HISTORY_MONTHS).map((key) => {
      const snapshot = snapshots
        .filter((entry) => entry.referenceDate.startsWith(key))
        .sort((a, b) => b.referenceDate.localeCompare(a.referenceDate))[0]
      const value =
        key === month && overview?.hasData ? overview.netWorth : (snapshot?.netWorth ?? '0')
      return { key, shortLabel: formatMonthShort(key), name: formatCivilMonth(key), value }
    })
  }, [historyQuery.data, month, overview])

  // Mesmo snapshot que alimenta a barra do mês anterior; sem ele, não há variação.
  const previousMonth = lastCivilMonths(month, 2)[0] ?? month
  const previousNetWorth = useMemo(() => {
    const latest = (historyQuery.data ?? [])
      .filter((entry) => entry.referenceDate.startsWith(previousMonth))
      .sort((a, b) => b.referenceDate.localeCompare(a.referenceDate))[0]
    return latest?.netWorth ?? null
  }, [historyQuery.data, previousMonth])

  // Endereços antigos (/accounts, /cards, /investments) chegam com âncora para a seção.
  useEffect(() => {
    const id = location.hash.replace('#', '')
    if (!id || !overview) return
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView?.({ block: 'start' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [location.hash, overview])

  const save = useMutation({
    mutationFn: (input: WealthManualItemInput) =>
      form && form !== 'new'
        ? wealthApi.updateWealthManualItem(form.id, input)
        : wealthApi.createWealthManualItem(input),
    onSuccess: async () => {
      setFormError(null)
      setForm(null)
      await invalidateWealthViews(queryClient)
    },
    onError: (caught) => setFormError(messageFrom(caught, 'Não foi possível salvar o item.')),
  })
  const remove = useMutation({
    mutationFn: (item: WealthManualItem) => wealthApi.deleteWealthManualItem(item.id),
    onSuccess: async () => {
      setDeleting(null)
      setDeleteError(null)
      await invalidateWealthViews(queryClient)
    },
    onError: (caught) => setDeleteError(messageFrom(caught, 'Não foi possível excluir o item.')),
  })

  if (overviewQuery.isLoading) {
    return (
      <PageFrame width="wide" className="space-y-4">
        <PageHeader title="Patrimônio" />
        <div role="status" aria-live="polite" className="space-y-4">
          <span className="sr-only">Carregando patrimônio…</span>
          <Skeleton className="h-40 rounded-panel" />
          <Skeleton className="h-64 rounded-card" />
        </div>
      </PageFrame>
    )
  }
  if (overviewQuery.isError || !overview) {
    return (
      <PageFrame width="wide" className="space-y-4">
        <PageHeader title="Patrimônio" />
        <Alert variant="danger" title="Não foi possível carregar o patrimônio">
          {messageFrom(overviewQuery.error, 'Tente novamente em instantes.')}
        </Alert>
      </PageFrame>
    )
  }

  const delta =
    overview.hasData && previousNetWorth !== null
      ? Number(overview.netWorth) - Number(previousNetWorth)
      : null
  const monthName = formatCivilMonth(previousMonth).split(' de ')[0]?.toLowerCase()
  const manualAssets = sum(included.filter((item) => item.sourceType === 'MANUAL_ASSET'))
  const parts = [
    { key: 'accounts', label: 'Contas', value: sum(accountItems), color: 'var(--df-tone-blue)' },
    {
      key: 'investments',
      label: 'Investimentos',
      value: sum(investmentItems),
      color: 'var(--df-tone-green)',
    },
    { key: 'others', label: 'Outros bens', value: manualAssets, color: 'var(--df-tone-violet)' },
  ]
  const debts = Number(overview.liabilities)

  return (
    <PageFrame width="wide" className="pb-6">
      <PageHeader title="Patrimônio" />
      <HeroFigure
        caption="Patrimônio líquido"
        value={overview.hasData ? overview.netWorth : null}
        visibilityToggle
      >
        {delta !== null && Number.isFinite(delta) ? (
          <p className="text-secondary text-ink-muted">
            <Money
              value={delta.toFixed(2)}
              signDisplay="always"
              tone={delta < 0 ? 'danger' : 'income'}
              hideCents
            />{' '}
            desde {monthName}
          </p>
        ) : null}
      </HeroFigure>
      <Sparkbars label="Últimos 12 meses" items={bars} selectedKey={month} showSelectedValue />
      <div className="space-y-2 px-6 pt-4">
        <CompositionBar label="Composição" parts={parts} />
        {debts !== 0 ? (
          <p className="flex items-baseline justify-between text-secondary text-ink-muted">
            Dívidas
            <Money value={Math.abs(debts).toFixed(2)} tone="danger" />
          </p>
        ) : null}
      </div>

      <div className="px-4">
        <div id="contas" className="scroll-mt-4">
          <ListSection
            title="Contas"
            total={<Money value={sum(accountItems)} bare />}
            action={{ label: 'Nova conta', href: '/accounts/new' }}
          >
            {accountItems.map((item) => (
              <ListRow
                key={item.sourceId}
                icon={<Landmark />}
                title={item.description}
                value={<Money value={item.value} bare />}
                chevron
                onClick={() => setAccountId(item.sourceId)}
              />
            ))}
            {accountItems.length === 0 ? (
              <ListRow title="Conectar instituição" href="/settings/integration/connect" chevron />
            ) : null}
          </ListSection>
        </div>

        <div id="investimentos" className="scroll-mt-4">
          <ListSection
            title="Investimentos"
            total={<Money value={sum(investmentItems)} bare />}
            action={{ label: 'Ver', href: '/investments' }}
          >
            <ListRow
              icon={<TrendingUp />}
              tone="green"
              title="Rendimento do mês"
              subtitle={
                yieldMonth?.rate != null ? `${formatReturnRate(yieldMonth.rate)} no mês` : undefined
              }
              value={
                yieldMonth?.gain != null ? (
                  <Money value={yieldMonth.gain} bare tone="income" />
                ) : undefined
              }
              href="/investments"
              chevron
            />
          </ListSection>
        </div>

        {cards.length > 0 ? (
          <div id="cartoes" className="scroll-mt-4">
            <ListSection
              title="Cartões"
              total={
                <Money value={sum(included.filter((item) => item.sourceType === 'CARD'))} bare />
              }
            >
              {cards.map((card) => (
                <CardRow
                  key={card.accountId}
                  card={card}
                  onOpen={() => setCardId(card.accountId)}
                />
              ))}
            </ListSection>
          </div>
        ) : null}

        <div id="bens" className="scroll-mt-4">
          <ListSection
            title="Outros bens"
            action={{
              label: 'Adicionar',
              onClick: () => {
                setFormError(null)
                setForm('new')
              },
            }}
          >
            {manualItems.map((item) => (
              <ListRow
                key={item.id}
                icon={<Banknote />}
                title={item.description}
                subtitle={item.kind === 'LIABILITY' ? 'Passivo' : undefined}
                value={
                  <Money
                    value={item.referenceValue}
                    bare
                    tone={item.kind === 'LIABILITY' ? 'danger' : 'ink'}
                  />
                }
                chevron
                onClick={() => {
                  setFormError(null)
                  setForm(item)
                }}
              />
            ))}
          </ListSection>
        </div>
      </div>

      <AccountSheet accountId={accountId} onClose={() => setAccountId(null)} />
      <CardSheet card={selectedCard} onClose={() => setCardId(null)} />

      <Sheet
        open={form !== null}
        onClose={() => setForm(null)}
        title={form === 'new' || form === null ? 'Novo bem' : 'Editar bem'}
        description="Valor informado por você, não uma cotação."
        busy={save.isPending}
      >
        <div className="space-y-3 px-5 pb-4">
          {formError ? <Alert variant="danger">{formError}</Alert> : null}
          {form ? (
            <ManualItemForm
              key={form === 'new' ? 'new' : form.id}
              initial={form === 'new' ? undefined : form}
              pending={save.isPending}
              submitLabel="Salvar"
              onSubmit={(input) => save.mutate(input)}
              onCancel={() => setForm(null)}
            />
          ) : null}
          {form && form !== 'new' ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setDeleteError(null)
                setDeleting(form)
                setForm(null)
              }}
            >
              Excluir
            </Button>
          ) : null}
        </div>
      </Sheet>

      <Dialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={`Excluir “${deleting?.description ?? 'item'}”`}
        size="sm"
        busy={remove.isPending}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDeleting(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={remove.isPending}
              loadingLabel="Excluindo…"
              onClick={() => deleting && remove.mutate(deleting)}
            >
              Excluir
            </Button>
          </div>
        }
      >
        {deleteError ? <Alert variant="danger">{deleteError}</Alert> : null}
        <p className="text-copy text-ink-muted">O item deixa de compor o patrimônio.</p>
      </Dialog>
    </PageFrame>
  )
}

function CardRow({
  card,
  onOpen,
}: {
  readonly card: CardOverviewItem
  readonly onOpen: () => void
}) {
  const invoice = card.invoiceSummary
  const name = card.alias ?? card.institutionName ?? 'Cartão'
  return (
    <ListRow
      icon={<CreditCard />}
      tone={card.overdueAmount ? 'rose' : 'neutral'}
      title={name}
      subtitle={
        card.overdueAmount
          ? 'em atraso'
          : invoice
            ? `vence ${formatDate(invoice.dueDate).slice(0, 5)}`
            : undefined
      }
      value={invoice ? <Money value={invoice.amount} bare /> : undefined}
      chevron
      onClick={onOpen}
    />
  )
}
