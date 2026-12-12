import { useRef, useState, type ReactNode } from 'react'

import {
  ArrowLeftRight,
  Car,
  CreditCard,
  Heart,
  Home,
  ShoppingCart,
  Utensils,
  Wallet,
} from 'lucide-react'

import {
  AmountInput,
  AttentionList,
  AttentionRow,
  digitsToDecimal,
  GoalRing,
  HeroFigure,
  ListRow,
  ListSection,
  MeterBar,
  Money,
  MonthHeader,
  CompositionBar,
  CompositionDonut,
  NumericKeypad,
  PageFrame,
  SegmentedControl,
  Sheet,
  Sparkbars,
  Stat,
  Switch,
  SyncPill,
  TONE_CLASSES,
  type Tone,
} from '@/components/ui/v2'
import { ValueVisibilityProvider, useValueVisibility } from '@/features/dashboard/visibility'

/**
 * Galeria do design system v2. Só existe em desenvolvimento (`/_ds`, ver
 * `app/dev-routes.tsx`); mostra todos os componentes lado a lado nos dois temas.
 */
export function DesignSystemPage() {
  return (
    <ValueVisibilityProvider namespace="design-system">
      <main className="min-h-dvh bg-canvas text-ink">
        <div className="mx-auto max-w-6xl px-4 py-8">
          <h1 className="text-title font-semibold">Design system v2</h1>
          <p className="mt-1 text-secondary text-ink-muted">
            Galeria de desenvolvimento. Cada tema usa os mesmos componentes e tokens.
          </p>
          <PrivacyDemo />
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <ThemePanel theme="light" title="Tema claro" />
            <ThemePanel theme="dark" title="Tema escuro" />
          </div>
        </div>
      </main>
    </ValueVisibilityProvider>
  )
}

function PrivacyDemo() {
  const { hidden, toggle } = useValueVisibility()
  return (
    <div className="mt-4 max-w-sm">
      <Switch
        label="Ocultar valores"
        description="Máscara de privacidade em todos os componentes."
        checked={hidden}
        onCheckedChange={toggle}
      />
    </div>
  )
}

const SWATCHES = [
  ['canvas', 'bg-canvas'],
  ['surface', 'bg-surface'],
  ['track', 'bg-track'],
  ['ink', 'bg-ink'],
  ['ink-muted', 'bg-ink-muted'],
  ['ink-faint', 'bg-ink-faint'],
  ['primary', 'bg-primary'],
  ['income', 'bg-income'],
  ['danger', 'bg-danger'],
  ['attention', 'bg-attention'],
  ['attention-soft', 'bg-attention-soft'],
  ['divider', 'bg-divider'],
] as const

const TONES = Object.keys(TONE_CLASSES) as Tone[]

const SPARK = [
  { key: '2026-07', shortLabel: 'jul', name: 'Julho', value: '2720' },
  { key: '2026-08', shortLabel: 'ago', name: 'Agosto', value: '4150' },
  { key: '2026-09', shortLabel: 'set', name: 'Setembro', value: '-710.4' },
  { key: '2026-10', shortLabel: 'out', name: 'Outubro', value: '2887.2' },
  { key: '2026-11', shortLabel: 'nov', name: 'Novembro', value: '4359.65' },
  { key: '2026-12', shortLabel: 'dez', name: 'Dezembro', value: '6627.9' },
] as const

function Block({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-2">
      <h3 className="text-secondary font-semibold text-ink-muted">{title}</h3>
      {children}
    </section>
  )
}

function ThemePanel({
  theme,
  title,
}: {
  readonly theme: 'light' | 'dark'
  readonly title: string
}) {
  const [month, setMonth] = useState('2026-12')
  const [selected, setSelected] = useState<string>('2026-12')
  const [kind, setKind] = useState('out')
  const [tab, setTab] = useState('dez')
  const [counts, setCounts] = useState(true)
  const [digits, setDigits] = useState('4290')
  const [amount, setAmount] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)
  const sheetTrigger = useRef<HTMLButtonElement>(null)

  return (
    <div
      data-theme={theme}
      className="space-y-8 rounded-sheet bg-canvas pb-8 text-ink ring-1 ring-line"
    >
      <h2 className="px-6 pt-5 text-title font-semibold">{title}</h2>

      <div className="space-y-8">
        <div className="px-4">
          <Block title="Cores">
            <div className="grid grid-cols-4 gap-2">
              {SWATCHES.map(([name, cls]) => (
                <div key={name} className="space-y-1">
                  <div className={`h-8 rounded-control ring-1 ring-line ${cls}`} />
                  <p className="text-micro text-ink-muted">{name}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {TONES.map((tone) => (
                <span
                  key={tone}
                  className={`flex size-8 items-center justify-center rounded-pill text-micro ${TONE_CLASSES[tone]}`}
                  title={tone}
                >
                  {tone.slice(0, 1).toUpperCase()}
                </span>
              ))}
            </div>
          </Block>
        </div>

        <div className="px-6">
          <Block title="Tipografia">
            <p className="text-hero font-[650] tracking-[-0.03em]">48/56</p>
            <p className="text-title font-semibold">Título 20</p>
            <p className="text-copy">Texto 15 — corpo e linhas de lista</p>
            <p className="text-secondary text-ink-muted">Secundário 13</p>
            <p className="text-micro text-ink-muted">Micro 11</p>
          </Block>
        </div>

        <MonthHeader
          as="h3"
          month={month}
          onChange={setMonth}
          trailing={
            <>
              <SyncPill
                status="fresh"
                label="há 2 h"
                description="Atualizado há 2 horas"
                onRefresh={() => {}}
              />
              <span
                aria-hidden="true"
                className="flex size-9 items-center justify-center rounded-pill bg-track text-secondary font-semibold"
              >
                AF
              </span>
            </>
          }
        />

        <HeroFigure
          caption="Sobrou"
          value="6627.90"
          visibilityToggle
          flows={[
            { kind: 'in', label: 'Entrou', value: '16200' },
            { kind: 'out', label: 'Saiu', value: '9572.10' },
          ]}
        />

        <HeroFigure caption="Faltou" value="-710.40" tone="danger" />

        <Sparkbars
          label="Últimos seis meses"
          items={SPARK}
          selectedKey={selected}
          onSelect={setSelected}
          describe={(item, value) =>
            `${item.name}: ${Number(item.value) < 0 ? 'faltou' : 'sobrou'} ${value}`
          }
        />

        <CompositionBar
          label="Gastos do mês"
          max={4}
          parts={[
            { key: 'a', label: 'Moradia', value: '2400', color: 'var(--df-category-1)' },
            { key: 'b', label: 'Alimentação', value: '1200', color: 'var(--df-category-2)' },
            { key: 'c', label: 'Transporte', value: '600', color: 'var(--df-category-3)' },
            { key: 'd', label: 'Lazer', value: '300', color: 'var(--df-category-4)' },
            { key: 'e', label: 'Saúde', value: '200', color: 'var(--df-category-5)' },
          ]}
        />

        <section aria-label="Experimento: donut de gastos" className="space-y-2">
          <h2 className="text-secondary text-ink-muted">
            Experimento: donut de gastos (5 categorias)
          </h2>
          <div className="rounded-card bg-surface p-5">
            <CompositionDonut
              label="Gastos por categoria"
              caption="Gastos"
              parts={[
                { key: 'a', label: 'Moradia', value: '2400', color: 'var(--df-category-1)' },
                { key: 'b', label: 'Alimentação', value: '1200', color: 'var(--df-category-2)' },
                { key: 'c', label: 'Transporte', value: '600', color: 'var(--df-category-3)' },
                { key: 'd', label: 'Lazer', value: '300', color: 'var(--df-category-4)' },
                { key: 'e', label: 'Saúde', value: '200', color: 'var(--df-category-5)' },
              ]}
            />
          </div>
        </section>

        <AttentionList label="Precisa de você">
          <AttentionRow icon={<CreditCard />} value={<Money value="310" bare />} onClick={() => {}}>
            Fatura Alfa vence em 3 dias
          </AttentionRow>
          <AttentionRow icon={<ArrowLeftRight />} onClick={() => {}}>
            2 transferências para confirmar
          </AttentionRow>
        </AttentionList>

        <div className="px-4">
          <ListSection title="Gastos" action={{ label: 'Ver todos', onClick: () => {} }}>
            <ListRow
              icon={<Home />}
              tone="blue"
              title="Moradia"
              value={<Money value="2500" bare />}
            />
            <ListRow
              icon={<Utensils />}
              tone="orange"
              title="Alimentação"
              value={<Money value="1546" bare />}
            />
            <ListRow
              icon={<ShoppingCart />}
              tone="green"
              title="Mercado"
              value={<Money value="1035" bare />}
            />
            <ListRow
              icon={<Car />}
              tone="violet"
              title="Transporte"
              value={<Money value="689" bare />}
            />
            <ListRow
              icon={<Heart />}
              tone="rose"
              title="Saúde"
              value={<Money value="300" bare />}
            />
          </ListSection>

          <ListSection
            title="Hoje"
            variant="group"
            headingLevel={3}
            total={<Money value="-42.90" bare />}
          >
            <ListRow
              icon={<Utensils />}
              tone="orange"
              title="iFood · Restaurante Sabor"
              subtitle="Conta Corrente"
              value={<Money value="-42.90" bare />}
              onClick={() => {}}
              onLongPress={() => {}}
            />
            <ListRow
              icon={<ArrowLeftRight />}
              title="Para a corretora"
              subtitle="Conta Corrente · não conta nos gastos"
              value={<Money value="-1000" bare />}
              muted
              onClick={() => {}}
            />
            <ListRow
              icon={<Wallet />}
              tone="green"
              title="Salário"
              subtitle="Conta Corrente"
              value={<Money value="15200" signDisplay="always" tone="income" bare />}
              selected
              onClick={() => {}}
            />
          </ListSection>
        </div>

        <div className="space-y-4 px-6">
          <Block title="MeterBar">
            <MeterBar label="Moradia" value={50} max={100} />
            <MeterBar label="Alimentação" value={88} max={100} />
            <MeterBar label="Lazer" value={146} max={100} />
            <MeterBar label="Cartão (limite)" value={7} max={100} size="sm" />
          </Block>

          <Block title="GoalRing">
            <div className="flex items-center gap-4">
              <GoalRing label="Reserva de emergência" percent={62} />
              <GoalRing label="Viagem" percent={18} tone="attention" />
              <GoalRing label="Entrada do carro" percent={100} tone="ink" />
            </div>
          </Block>

          <Block title="Money">
            <div className="space-y-1 text-copy">
              <p>
                <Money value="12627.90" />
              </p>
              <p>
                <Money value="-42.90" />
              </p>
              <p>
                <Money value="15200" signDisplay="always" tone="income" />
              </p>
              <p>
                <Money value="2500" bare hideCents />
              </p>
              <p>
                <Money value="199.9" currency="USD" />
              </p>
            </div>
          </Block>

          <Block title="Stat">
            <dl className="flex flex-wrap gap-6">
              <Stat label="Entradas" value={<Money value="16200" bare />} tone="income" />
              <Stat label="Saídas" value={<Money value="9572.10" bare />} />
              <Stat label="Saldo" value={<Money value="6627.90" bare />} align="end" />
            </dl>
          </Block>

          <Block title="AmountInput">
            <AmountInput
              digits={amount}
              onChange={setAmount}
              tone="danger"
              label="Valor da despesa"
            />
          </Block>

          <Block title="PageFrame">
            <PageFrame width="narrow" className="rounded-control bg-surface p-3 text-secondary">
              Narrow · 48rem
            </PageFrame>
            <PageFrame width="wide" className="rounded-control bg-surface p-3 text-secondary">
              Wide · 72rem
            </PageFrame>
          </Block>

          <Block title="SegmentedControl">
            <div className="space-y-3">
              <SegmentedControl
                label="Tipo"
                value={kind}
                onChange={setKind}
                options={[
                  { value: 'out', label: 'Saída' },
                  { value: 'in', label: 'Entrada' },
                  { value: 'transfer', label: 'Transferência' },
                ]}
              />
              <SegmentedControl
                label="Mês da fatura"
                role="tablist"
                width="fill"
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'nov', label: 'nov' },
                  { value: 'dez', label: 'dez' },
                  { value: 'jan', label: 'jan' },
                ]}
              />
            </div>
          </Block>

          <Block title="Switch">
            <Switch label="Conta nos gastos" checked={counts} onCheckedChange={setCounts} />
          </Block>

          <Block title="SyncPill">
            <div className="flex flex-wrap gap-2">
              <SyncPill status="fresh" label="há 2 h" description="Atualizado há 2 horas" />
              <SyncPill status="stale" label="há 3 dias" description="Desatualizado há 3 dias" />
              <SyncPill status="syncing" label="agora" onRefresh={() => {}} />
              <SyncPill status="error" label="falhou" description="Falha ao atualizar" />
            </div>
          </Block>

          <Block title="NumericKeypad">
            <p className="text-hero text-center">
              <Money value={digitsToDecimal(digits)} size="hero" />
            </p>
            <NumericKeypad value={digits} onChange={setDigits} className="px-0" />
          </Block>

          <Block title="Sheet">
            <button
              ref={sheetTrigger}
              type="button"
              onClick={() => setSheetOpen(true)}
              className="h-10 rounded-control bg-primary px-4 text-secondary font-semibold text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              Abrir folha
            </button>
            <Sheet
              open={sheetOpen}
              onClose={() => setSheetOpen(false)}
              title="Cartão Alfa"
              description="Folha inferior no celular; painel lateral no desktop."
            >
              <HeroFigure caption="Fatura de dezembro" value="310" className="px-0" />
              <MeterBar label="Limite usado" value={7} max={100} className="mt-4" />
            </Sheet>
          </Block>
        </div>
      </div>
    </div>
  )
}
