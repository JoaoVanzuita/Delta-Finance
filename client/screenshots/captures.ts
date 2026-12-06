/**
 * Registro e expansão das capturas do roteiro de screenshots.
 *
 * Cada entrada corresponde a uma tela (rota) ou a um estado de componente
 * (diálogo, drawer, dropdown, formulário inválido, carregamento etc.). A matriz
 * combina viewports e temas exigidos pela Fase 6 sem multiplicar estados
 * interativos por todas as combinações.
 */
import type { Page } from '@playwright/test'

export type ViewportId =
  'desktop' | 'desktop-wide' | 'tablet-wide' | 'tablet' | 'mobile-sm' | 'mobile'
export type ThemeMode = 'light' | 'dark'
export type FixtureMode =
  'default' | 'empty' | 'empty-period' | 'all-clear' | 'stale' | 'partial' | 'error'

export interface ViewportPreset {
  readonly id: ViewportId
  readonly label: string
  readonly width: number
  readonly height: number
}

export const VIEWPORTS: Record<ViewportId, ViewportPreset> = {
  desktop: { id: 'desktop', label: '1280', width: 1280, height: 900 },
  'desktop-wide': { id: 'desktop-wide', label: '1440', width: 1440, height: 900 },
  'tablet-wide': { id: 'tablet-wide', label: '1024', width: 1024, height: 768 },
  tablet: { id: 'tablet', label: '768', width: 768, height: 1024 },
  'mobile-sm': { id: 'mobile-sm', label: '360', width: 360, height: 800 },
  mobile: { id: 'mobile', label: '390', width: 390, height: 844 },
}

export interface Capture {
  /** Nome de arquivo base (sem extensão), prefixado para ordenar a galeria. */
  readonly slug: string
  /** Título legível exibido na galeria. */
  readonly name: string
  /** Rota a visitar. */
  readonly route: string
  /** Abre um estado de componente antes do screenshot (opcional). */
  readonly setup?: (page: Page) => Promise<void>
  /** `false` para capturar apenas a viewport (diálogos/overlays). */
  readonly fullPage?: boolean
  /** Rota normal ou estado de componente. */
  readonly variantMode?: 'route' | 'state'
  /** Adiciona a variante 1280×900 no tema escuro. */
  readonly dark?: boolean
  /** Viewports explícitos (light); ausente usa a matriz padrão da variante. */
  readonly viewports?: readonly ViewportId[]
  /** Viewports explícitos no tema escuro (F03); não amplia a matriz padrão. */
  readonly darkViewports?: readonly ViewportId[]
  /** Banco de dados alternativo para estados vazios/erro. */
  readonly fixture?: FixtureMode
  /** Rotas com resposta atrasada para capturar carregamento. */
  readonly delayPaths?: readonly string[]
  /** Rotas com erro controlado. */
  readonly failPaths?: readonly string[]
  /** `immediate` não espera a rede ociosa (loading/submitting). */
  readonly settle?: 'network' | 'immediate'
  /** `false` simula visitante sem sessão (Home e 404 públicos). */
  readonly authenticated?: boolean
}

export interface CaptureVariant extends Capture {
  readonly key: string
  readonly file: string
  readonly renderName: string
  readonly viewport: ViewportPreset
  readonly theme: ThemeMode
}

const ROUTE_POINTS: ReadonlyArray<{ viewport: ViewportId; theme: ThemeMode }> = [
  { viewport: 'desktop', theme: 'light' },
  { viewport: 'desktop-wide', theme: 'light' },
  { viewport: 'tablet', theme: 'light' },
  { viewport: 'mobile-sm', theme: 'light' },
  { viewport: 'mobile', theme: 'light' },
]

const STATE_POINTS: ReadonlyArray<{ viewport: ViewportId; theme: ThemeMode }> = [
  { viewport: 'desktop', theme: 'light' },
  { viewport: 'mobile', theme: 'light' },
]

const THEME_LABELS: Record<ThemeMode, string> = { light: 'claro', dark: 'escuro' }

function variantSuffix(viewport: ViewportPreset, theme: ThemeMode): string {
  if (viewport.id === 'desktop' && theme === 'light') return ''
  return `--${viewport.label}-${theme}`
}

function renderName(name: string, viewport: ViewportPreset, theme: ThemeMode): string {
  if (viewport.id === 'desktop' && theme === 'light') return name
  return `${name} (${viewport.label} · ${THEME_LABELS[theme]})`
}

/** Expande a matriz de rotas/estados em variantes determinísticas. */
export function expandCaptures(captures: readonly Capture[] = CAPTURES): CaptureVariant[] {
  const variants: CaptureVariant[] = []
  for (const capture of captures) {
    const mode = capture.variantMode ?? 'route'
    const points = capture.viewports
      ? capture.viewports.map((viewport) => ({ viewport, theme: 'light' as ThemeMode }))
      : [...(mode === 'route' ? ROUTE_POINTS : STATE_POINTS)]
    if (capture.darkViewports) {
      for (const viewport of capture.darkViewports) {
        points.push({ viewport, theme: 'dark' })
      }
    } else if (capture.dark) {
      points.push({ viewport: 'desktop', theme: 'dark' })
    }
    for (const point of points) {
      const viewport = VIEWPORTS[point.viewport]
      const suffix = variantSuffix(viewport, point.theme)
      variants.push({
        ...capture,
        key: `${capture.slug}${suffix}`,
        file: `${capture.slug}${suffix}.png`,
        renderName: renderName(capture.name, viewport, point.theme),
        viewport,
        theme: point.theme,
      })
    }
  }
  return variants
}

export const CAPTURES: readonly Capture[] = [
  // ── Telas públicas ────────────────────────────────────────────────
  { slug: '01-home', name: 'Home pública', route: '/', dark: true, authenticated: false },
  { slug: '02-login', name: 'Login', route: '/login', dark: true, authenticated: false },
  { slug: '03-register', name: 'Cadastro', route: '/register', authenticated: false },
  { slug: '04-not-found', name: 'Página não encontrada (autenticada)', route: '/rota-inexistente' },
  {
    slug: '04-not-found-public',
    name: 'Página não encontrada (visitante)',
    route: '/rota-inexistente',
    variantMode: 'state',
    authenticated: false,
  },
  {
    slug: '02-login-validation',
    name: 'Login — validação',
    route: '/login',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page.getByRole('button', { name: 'Entrar' }).click()
      await page.locator('#login-username-error').waitFor({ timeout: 5000 })
    },
  },
  {
    slug: '02-login-submitting',
    name: 'Login — ação em andamento',
    route: '/login',
    variantMode: 'state',
    fullPage: false,
    delayPaths: ['/auth/login'],
    settle: 'immediate',
    setup: async (page) => {
      await page.getByLabel('Nome de usuário').fill('alice.familia')
      await page.getByLabel('Senha').fill('senha-de-teste-123')
      await page.getByRole('button', { name: 'Entrar' }).click()
      await page.getByRole('button', { name: 'Entrando…' }).waitFor({ timeout: 5000 })
    },
  },

  // ── Dashboard ─────────────────────────────────────────────────────
  { slug: '10-dashboard', name: 'Dashboard', route: '/dashboard', dark: true },
  {
    slug: '10-dashboard-income-categories',
    name: 'Dashboard — receitas por categoria',
    route: '/dashboard',
    variantMode: 'state',
    setup: async (page) => {
      await page.getByRole('button', { name: 'Ver análise' }).click()
      const analysis = page.getByRole('dialog', { name: 'Análise do período' })
      await analysis.getByRole('tab', { name: 'Receitas' }).click()
      await analysis
        .getByRole('img', { name: /Composição de receitas por categoria/ })
        .waitFor({ timeout: 5000 })
    },
  },
  {
    slug: '10-dashboard-drilldown',
    name: 'Dashboard — drill-down por categoria',
    route: '/dashboard',
    variantMode: 'state',
    fullPage: false,
    dark: true,
    setup: async (page) => {
      await page.getByRole('button', { name: 'Ver análise' }).click()
      const analysis = page.getByRole('dialog', { name: 'Análise do período' })
      await analysis.getByRole('tab', { name: 'Despesas' }).click()
      await analysis.getByRole('button', { name: 'Feira' }).first().click()
      await page.getByText('Categoria: Feira').waitFor({ timeout: 5000 })
    },
  },
  {
    slug: '10-dashboard-loading',
    name: 'Dashboard — carregando',
    route: '/dashboard',
    variantMode: 'state',
    fullPage: false,
    settle: 'immediate',
    delayPaths: [
      '/dashboard/summary',
      '/dashboard/categories',
      '/dashboard/timeseries',
      '/dashboard/entries',
    ],
  },
  {
    slug: '10-dashboard-empty',
    name: 'Dashboard — período sem dados',
    route: '/dashboard',
    variantMode: 'state',
    fixture: 'empty-period',
    viewports: ['desktop-wide', 'tablet-wide', 'mobile'],
    darkViewports: ['desktop-wide', 'tablet-wide', 'mobile'],
  },
  {
    slug: '10-dashboard-error',
    name: 'Dashboard — erro de carregamento',
    route: '/dashboard',
    variantMode: 'state',
    failPaths: ['/dashboard/summary'],
    setup: async (page) => {
      await page.getByText('Não foi possível carregar o dashboard').waitFor({ timeout: 10_000 })
    },
  },
  {
    slug: '10-dashboard-stale',
    name: 'Dashboard — referência desatualizada',
    route: '/dashboard',
    variantMode: 'state',
    fixture: 'stale',
    viewports: ['desktop-wide', 'tablet-wide', 'mobile'],
    darkViewports: ['desktop-wide', 'tablet-wide', 'mobile'],
  },
  {
    slug: '10-dashboard-partial',
    name: 'Dashboard — cobertura parcial',
    route: '/dashboard',
    variantMode: 'state',
    fixture: 'partial',
    viewports: ['desktop-wide', 'tablet-wide', 'mobile'],
    darkViewports: ['desktop-wide', 'tablet-wide', 'mobile'],
  },
  {
    slug: '10-dashboard-all-clear',
    name: 'Dashboard — tudo em dia',
    route: '/dashboard',
    variantMode: 'state',
    fixture: 'all-clear',
    viewports: ['desktop-wide', 'tablet-wide', 'mobile'],
    darkViewports: ['desktop-wide', 'tablet-wide', 'mobile'],
  },
  {
    slug: '10-dashboard-f03',
    name: 'Dashboard — primeira dobra F03',
    route: '/dashboard',
    viewports: ['desktop-wide', 'tablet-wide', 'mobile'],
    darkViewports: ['desktop-wide', 'tablet-wide', 'mobile'],
  },
  {
    slug: '10-dashboard-values-hidden',
    name: 'Dashboard — valores ocultos',
    route: '/dashboard',
    variantMode: 'state',
    viewports: ['desktop-wide', 'tablet-wide', 'mobile'],
    darkViewports: ['mobile'],
    setup: async (page) => {
      await page.getByRole('button', { name: 'Ocultar valores' }).click()
      await page.getByText('R$ ••••').first().waitFor({ timeout: 5_000 })
    },
  },
  {
    slug: '10-navigation-bottom-bar',
    name: 'Navegação — barra inferior mobile',
    route: '/dashboard',
    fullPage: false,
    viewports: ['mobile'],
    darkViewports: ['mobile'],
  },
  {
    slug: '10-navigation-avatar',
    name: 'Navegação — menu do avatar',
    route: '/dashboard',
    variantMode: 'state',
    fullPage: false,
    viewports: ['desktop-wide', 'mobile'],
    setup: async (page) => {
      await page.getByRole('button', { name: /Menu da conta/ }).click()
      await page.getByRole('dialog', { name: 'Menu da conta' }).waitFor({ timeout: 5_000 })
    },
  },
  {
    slug: '30-settings-index',
    name: 'Configurações — índice das seções',
    route: '/settings',
    viewports: ['desktop-wide', 'mobile'],
    darkViewports: ['desktop-wide'],
  },

  // ── Contas ────────────────────────────────────────────────────────
  { slug: '11-accounts', name: 'Contas', route: '/accounts', dark: true },
  { slug: '12-account-manual', name: 'Detalhe da conta manual', route: '/accounts/acc-cash' },
  { slug: '13-account-imported', name: 'Detalhe da conta importada', route: '/accounts/acc-bank' },
  {
    slug: '13-account-imported-reserved-history',
    name: 'Detalhe da conta importada — evolução da reserva',
    route: '/accounts/acc-bank',
    variantMode: 'state',
    setup: async (page) => {
      await page.getByText('Evolução mensal da reserva').click()
      await page.waitForTimeout(250)
    },
  },
  {
    slug: '13-account-imported-settings',
    name: 'Detalhe da conta importada — configurações',
    route: '/accounts/acc-bank?tab=settings',
  },
  {
    slug: '13-account-imported-rename',
    name: 'Detalhe da conta importada — renomear',
    route: '/accounts/acc-bank',
    variantMode: 'state',
    setup: async (page) => {
      await page.getByRole('tab', { name: 'Configurações' }).click()
      const settings = page.getByRole('tabpanel', { name: 'Configurações' })
      await settings.getByRole('button', { name: 'Renomear' }).click()
      await page.getByLabel('Nome de exibição').waitFor({ timeout: 5000 })
    },
  },
  { slug: '14-account-card', name: 'Detalhe do cartão (conta)', route: '/accounts/acc-card' },
  { slug: '15-account-new', name: 'Nova conta manual', route: '/accounts/new' },
  { slug: '16-account-edit', name: 'Editar conta manual', route: '/accounts/acc-cash/edit' },

  // ── Cartões e faturas ─────────────────────────────────────────────
  { slug: '17-cards', name: 'Cartões de crédito', route: '/cards', dark: true },
  { slug: '18-card-detail', name: 'Detalhe do cartão', route: '/cards/acc-card' },
  {
    slug: '18-card-detail-installments',
    name: 'Detalhe do cartão — parcelas futuras expandidas',
    route: '/cards/acc-card',
    variantMode: 'state',
    setup: async (page) => {
      await page.getByText('Parcelas futuras').click()
      await page
        .getByText(/parcela \d+\/\d+/)
        .first()
        .waitFor({ timeout: 5000 })
    },
  },
  { slug: '19-invoices', name: 'Faturas do cartão', route: '/cards/acc-card/invoices' },
  {
    slug: '20-invoice-open',
    name: 'Detalhe da fatura aberta',
    route: '/invoices/inv-open',
    dark: true,
  },
  {
    slug: '20-invoice-open-item-dialog',
    name: 'Detalhe da fatura — adicionar item',
    route: '/invoices/inv-open',
    variantMode: 'state',
    fullPage: false,
    dark: true,
    setup: async (page) => {
      await page.getByRole('button', { name: 'Adicionar item' }).click()
      await page.getByRole('dialog').waitFor({ timeout: 5000 })
    },
  },
  {
    slug: '20-invoice-open-payment-dialog',
    name: 'Detalhe da fatura — registrar pagamento',
    route: '/invoices/inv-open',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page.getByRole('button', { name: 'Registrar pagamento' }).click()
      await page.getByRole('dialog').waitFor({ timeout: 5000 })
    },
  },
  {
    slug: '20-invoice-open-reconcile-dialog',
    name: 'Detalhe da fatura — conciliar com a Bill',
    route: '/invoices/inv-open',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page.getByRole('button', { name: 'Conciliar fatura' }).click()
      await page.getByRole('dialog').waitFor({ timeout: 5000 })
    },
  },
  { slug: '21-invoice-paid', name: 'Detalhe da fatura paga', route: '/invoices/inv-paid' },
  {
    slug: '21-invoice-paid-reconcile-dialog',
    name: 'Detalhe da fatura paga — conciliar Bill divergente',
    route: '/invoices/inv-paid',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page.getByRole('button', { name: 'Conciliar fatura' }).click()
      await page.getByRole('dialog').waitFor({ timeout: 5000 })
    },
  },
  {
    slug: '21-invoice-duplicate',
    name: 'Detalhe da fatura — possível duplicidade manual/importada',
    route: '/invoices/inv-duplicate',
    dark: true,
  },

  // ── Transações ────────────────────────────────────────────────────
  { slug: '22-transactions', name: 'Transações', route: '/transactions', dark: true },
  {
    slug: '22-transactions-search',
    name: 'Transações — busca no histórico',
    route: '/transactions?q=aluguel',
    viewports: ['desktop', 'desktop-wide', 'tablet-wide', 'tablet', 'mobile-sm', 'mobile'],
    darkViewports: ['desktop', 'mobile'],
  },
  {
    slug: '22-transactions-search-empty',
    name: 'Transações — busca sem resultados',
    route: '/transactions?q=zzzz',
    viewports: ['desktop', 'mobile'],
  },
  {
    slug: '22-transactions-search-partial',
    name: 'Transações — busca parcial',
    route: '/transactions?q=aluguel&partial=true',
    viewports: ['desktop', 'mobile'],
  },
  {
    slug: '22-transactions-search-error',
    name: 'Transações — índice indisponível',
    route: '/transactions?q=erro',
    viewports: ['desktop', 'mobile'],
  },
  {
    slug: '22-transactions-actions',
    name: 'Transações — menu de ações',
    route: '/transactions',
    variantMode: 'state',
    fullPage: false,
    dark: true,
    setup: async (page) => {
      await page
        .getByRole('button', { name: /Ações de/ })
        .first()
        .click()
      await page.getByRole('dialog', { name: /Ações de/ }).waitFor({ timeout: 5000 })
    },
  },
  {
    slug: '22-transactions-detail',
    name: 'Transações — detalhes no drawer',
    route: '/transactions',
    variantMode: 'state',
    fullPage: false,
    dark: true,
    setup: async (page) => {
      await page
        .getByRole('button', { name: /Ações de Aluguel/ })
        .first()
        .click()
      await page.getByRole('button', { name: 'Ver detalhes' }).click()
      await page.getByRole('dialog', { name: 'Detalhes da transação' }).waitFor({ timeout: 5000 })
    },
  },
  {
    slug: '22-transactions-correction',
    name: 'Transações — corrigir lançamento',
    route: '/transactions',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page
        .getByRole('button', { name: /Ações de/ })
        .first()
        .click()
      await page.getByRole('button', { name: 'Corrigir transação' }).click()
      await page.getByRole('dialog').waitFor({ timeout: 5000 })
    },
  },
  {
    slug: '22-transactions-batch-preview',
    name: 'Transações — prévia de lote',
    route: '/transactions',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page.getByLabel('Selecionar Aluguel').check()
      await page.getByLabel('Categoria de destino').selectOption({ label: 'Alimentação' })
      await page.getByRole('button', { name: 'Revisar e aplicar' }).click()
      await page.getByRole('dialog', { name: 'Prévia do lote' }).waitFor({ timeout: 5000 })
    },
  },
  { slug: '23-transaction-new', name: 'Novo lançamento manual', route: '/transactions/new' },
  {
    slug: '23-transaction-new-imported-account',
    name: 'Novo lançamento — conta importada',
    route: '/transactions/new',
    variantMode: 'state',
    setup: async (page) => {
      const account = page.locator('#manual-entry-account')
      await page
        .locator('#manual-entry-account option', { hasText: 'Conta Corrente' })
        .waitFor({ state: 'attached', timeout: 5000 })
      await account.selectOption({ label: 'Conta Corrente' })
      await page.getByText(/o saldo da instituição não é ajustado/i).waitFor({ timeout: 5000 })
    },
  },

  // ── Categorias e reconciliação ────────────────────────────────────
  { slug: '24-categories', name: 'Categorias', route: '/categories' },
  {
    slug: '24-categories-edit',
    name: 'Categorias — editar linha',
    route: '/categories',
    variantMode: 'state',
    setup: async (page) => {
      await page.getByRole('button', { name: 'Editar' }).first().click()
      await page.getByRole('button', { name: 'Salvar categoria' }).waitFor({ timeout: 5000 })
    },
  },
  {
    slug: '24-categories-deactivate',
    name: 'Categorias — desativar',
    route: '/categories',
    variantMode: 'state',
    setup: async (page) => {
      await page.getByRole('button', { name: 'Desativar' }).first().click()
      await page.getByText('Confirmar desativação').waitFor({ timeout: 5000 })
    },
  },
  { slug: '25-reconciliation', name: 'Reconciliação', route: '/reconciliation' },
  {
    slug: '30-categories-rules',
    name: 'Regras de categorização',
    route: '/categories/rules',
    dark: true,
  },
  {
    slug: '30-categories-rules-preview',
    name: 'Regras — preview em transações',
    route: '/categories/rules',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page.getByRole('button', { name: 'Testar' }).click()
      await page.getByRole('dialog', { name: 'Testar regra em transações' }).waitFor({
        timeout: 5000,
      })
    },
  },

  // ── Investimentos, patrimônio e metas ─────────────────────────────
  { slug: '26-investments', name: 'Investimentos', route: '/investments', dark: true },
  {
    slug: '26-investments-allocation-class',
    name: 'Investimentos — posições da classe',
    route: '/investments',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page.getByRole('button', { name: /Fundos imobiliários:/ }).click()
      await page.getByRole('dialog', { name: 'Fundos imobiliários' }).waitFor({ timeout: 5000 })
    },
  },
  {
    slug: '26-investments-positions',
    name: 'Investimentos — posições',
    route: '/investments?tab=positions',
  },
  {
    slug: '26-investments-income',
    name: 'Investimentos — proventos',
    route: '/investments?tab=income',
  },
  {
    slug: '26-investments-contributions',
    name: 'Investimentos — aportes',
    route: '/investments?tab=contributions',
  },
  {
    slug: '26-investments-holding-details',
    name: 'Investimentos — detalhes da posição',
    route: '/investments',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page.getByRole('tab', { name: 'Posições' }).click()
      await page.getByRole('button', { name: 'Ver detalhes' }).first().click()
      await page.getByLabel('Custo informado (BRL)').waitFor({ timeout: 5000 })
    },
  },
  {
    slug: '26-investments-income-form',
    name: 'Investimentos — registrar provento manual',
    route: '/investments',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page.getByRole('tab', { name: 'Proventos' }).click()
      await page.getByRole('button', { name: 'Registrar provento' }).click()
      await page.getByLabel('Posição').waitFor({ timeout: 5000 })
    },
  },
  {
    slug: '26-investments-empty',
    name: 'Investimentos — sem posições',
    route: '/investments',
    variantMode: 'state',
    fixture: 'empty',
  },
  { slug: '27-wealth', name: 'Patrimônio', route: '/wealth', dark: true },
  {
    slug: '27-wealth-history-detail',
    name: 'Patrimônio — detalhe do snapshot',
    route: '/wealth',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      const history = page.getByRole('region', { name: 'Evolução patrimonial' })
      await history.getByText('Ver tabela do histórico').click()
      await history.getByRole('button', { name: 'Detalhe' }).first().click()
      await page.getByRole('dialog', { name: /Posição de/ }).waitFor({ timeout: 5000 })
    },
  },
  {
    slug: '27-wealth-empty',
    name: 'Patrimônio — sem dados',
    route: '/wealth',
    variantMode: 'state',
    fixture: 'empty',
  },
  { slug: '28-goals', name: 'Metas', route: '/goals', dark: true },
  {
    slug: '28-goals-history',
    name: 'Metas — histórico de progresso',
    route: '/goals',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page.getByRole('button', { name: 'Ver detalhes' }).first().click()
      await page.getByText('Histórico de progresso').click()
      await page
        .getByText(/Registro sob demanda/)
        .first()
        .waitFor({ timeout: 5000 })
    },
  },

  // ── Configurações e privacidade ───────────────────────────────────
  { slug: '29-preferences', name: 'Preferências', route: '/settings/preferences', dark: true },
  {
    slug: '29-integration',
    name: 'Instituições conectadas',
    route: '/settings/integration',
    dark: true,
  },
  {
    slug: '29-integration-connected',
    name: 'Instituições conectadas — resultado da conexão',
    route: '/settings/integration?connected=1',
    dark: true,
  },
  {
    slug: '29-integration-connect-intro',
    name: 'Conectar instituição — introdução',
    route: '/settings/integration/connect?from=accounts&step=intro',
  },
  {
    slug: '29-integration-connect-code',
    name: 'Conectar instituição — código da conexão',
    route: '/settings/integration/connect?from=cards&step=code',
  },
  {
    slug: '29-integration-connect-validation',
    name: 'Conectar instituição — código inválido',
    route: '/settings/integration/connect?from=accounts&step=code',
    variantMode: 'state',
    fullPage: false,
    failPaths: ['/connections'],
    setup: async (page) => {
      await page.getByLabel(/Código da conexão/).fill('codigo-invalido')
      await page.getByRole('button', { name: 'Validar e conectar' }).click()
      await page
        .getByText(/Não foi possível|não pertence|inválido/i)
        .first()
        .waitFor({ timeout: 5_000 })
    },
  },
  {
    slug: '29-integration-remove-dialog',
    name: 'Instituições conectadas — desativar ou excluir',
    route: '/settings/integration',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page.getByRole('button', { name: 'Remover' }).first().click()
      await page.getByRole('dialog').waitFor({ timeout: 5_000 })
    },
  },
  {
    slug: '29-integration-connect-credentials',
    name: 'Conectar instituição — credenciais Meu Pluggy',
    route: '/settings/integration/connect?from=accounts&step=credentials',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page.route('**/api/v1/integrations/pluggy', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 'integration-1',
            provider: 'MEU_PLUGGY',
            status: 'INCOMPLETE',
            connectionCount: 0,
            connectionLimit: 5,
            connectionLimitCheckedAt: '2026-10-27',
          }),
        }),
      )
      await page.goto('/settings/integration/connect?from=accounts&step=credentials')
      await page
        .getByRole('heading', { name: 'Configure o Meu Pluggy' })
        .waitFor({ timeout: 5_000 })
    },
  },
  {
    slug: '29-integration-result-pending',
    name: 'Instituições conectadas — resultado pendente',
    route: '/settings/integration?connected=1',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      const pending = {
        id: 'connection-1',
        itemIdMasked: 'item…-001',
        institutionName: 'Banco Alfa',
        displayName: 'Banco Alfa',
        nameCustomized: false,
        status: 'ACTIVE',
        accountCount: 0,
        quality: {
          state: 'IMPORT_PENDING',
          reasonCode: 'IMPORT_PENDING',
          action: 'WAIT_IMPORT',
          actionRequired: false,
          providerLastUpdatedAt: null,
          metadataCheckedAt: '2026-10-27T09:30:00Z',
          lastImportCompletedAt: null,
          lastImportCompletedStatus: null,
          nextAutoSyncAt: null,
          coverageState: 'UNKNOWN',
        },
      }
      await page.route('**/api/v1/connections', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ items: [pending], hasMore: false }),
        }),
      )
      await page.route('**/api/v1/connections/*/quality', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            summary: pending.quality,
            products: [
              {
                product: 'ACCOUNTS',
                originAvailability: 'AVAILABLE',
                importStatus: 'PENDING',
                resourceCount: 0,
                availableResourceCount: 0,
                pendingResourceCount: 0,
                unavailableResourceCount: 0,
                action: 'WAIT_IMPORT',
              },
            ],
          }),
        }),
      )
      await page.goto('/settings/integration?connected=1')
      await page.getByText('Importação inicial em andamento').first().waitFor({ timeout: 5_000 })
    },
  },
  {
    slug: '29-integration-result-partial',
    name: 'Instituições conectadas — resultado parcial',
    route: '/settings/integration?connected=1',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      const partial = {
        id: 'connection-1',
        itemIdMasked: 'item…-001',
        institutionName: 'Banco Alfa',
        displayName: 'Banco Alfa',
        nameCustomized: false,
        status: 'SYNCED',
        accountCount: 2,
        quality: {
          state: 'PARTIAL',
          reasonCode: 'COVERAGE_PARTIAL',
          action: 'CHECK_AVAILABLE_DATA',
          actionRequired: false,
          providerLastUpdatedAt: '2026-10-27T09:25:00Z',
          metadataCheckedAt: '2026-10-27T09:30:00Z',
          lastImportCompletedAt: '2026-10-27T09:30:05Z',
          lastImportCompletedStatus: 'PARTIAL',
          nextAutoSyncAt: null,
          coverageState: 'PARTIAL',
          coverageSummary: {
            knownProducts: 3,
            availableProducts: 2,
            pendingProducts: 1,
            unavailableProducts: 0,
            unknownProducts: 0,
          },
        },
      }
      await page.route('**/api/v1/connections', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ items: [partial], hasMore: false }),
        }),
      )
      await page.route('**/api/v1/connections/*/quality', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            summary: partial.quality,
            products: [
              {
                product: 'ACCOUNTS',
                originAvailability: 'AVAILABLE',
                importStatus: 'IMPORTED',
                resourceCount: 2,
                availableResourceCount: 2,
                pendingResourceCount: 0,
                unavailableResourceCount: 0,
                action: 'NONE',
              },
              {
                product: 'CREDIT_CARDS',
                originAvailability: 'PENDING_AUTHORIZATION',
                importStatus: 'PARTIAL',
                resourceCount: 1,
                availableResourceCount: 0,
                pendingResourceCount: 1,
                unavailableResourceCount: 0,
                action: 'AUTHORIZE_AT_BANK',
              },
            ],
          }),
        }),
      )
      await page.goto('/settings/integration?connected=1')
      await page.getByText('Importação parcial').first().waitFor({ timeout: 5_000 })
    },
  },
  {
    slug: '29-integration-limit',
    name: 'Instituições conectadas — limite do conector atingido',
    route: '/settings/integration',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page.route('**/api/v1/integrations/pluggy', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 'integration-1',
            provider: 'MEU_PLUGGY',
            clientIdMasked: 'clie…ente',
            status: 'ACTIVE',
            connectionCount: 5,
            connectionLimit: 5,
            connectionLimitCheckedAt: '2026-10-27',
          }),
        }),
      )
      await page.goto('/settings/integration')
      await page
        .getByText(/Limite atingido/)
        .first()
        .waitFor({ timeout: 5_000 })
    },
  },
  {
    slug: '20-budgets',
    name: 'Orçamento — resumo do mês e categoria longa excedida',
    route: '/budgets?month=2026-10',
    dark: true,
  },
  {
    slug: '20-budgets-drawer',
    name: 'Orçamento — composição aberta',
    route: '/budgets?month=2026-10',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page.getByRole('button', { name: 'Ver composição' }).first().click()
      await page.getByRole('dialog').waitFor({ timeout: 5_000 })
    },
  },
  {
    slug: '20-budgets-error',
    name: 'Orçamento — falha de leitura com retry',
    route: '/budgets?month=2026-10',
    variantMode: 'state',
    fullPage: false,
    failPaths: ['/budgets/months/2026-10'],
  },
  {
    slug: '09-dashboard-onboarding',
    name: 'Dashboard — comece conectando uma instituição',
    route: '/dashboard',
    fixture: 'empty',
    dark: true,
  },
  { slug: '30-privacy', name: 'Privacidade e dados', route: '/settings/privacy', dark: true },
  {
    slug: '30-privacy-disconnect-dialog',
    name: 'Privacidade — desconectar integração',
    route: '/settings/privacy',
    variantMode: 'state',
    fullPage: false,
    setup: async (page) => {
      await page.getByRole('button', { name: 'Desconectar integração' }).click()
      await page.getByRole('dialog').waitFor({ timeout: 5000 })
    },
  },
  {
    slug: '30-privacy-delete-dialog',
    name: 'Privacidade — excluir conta',
    route: '/settings/privacy',
    variantMode: 'state',
    fullPage: false,
    dark: true,
    setup: async (page) => {
      await page.getByRole('button', { name: 'Excluir minha conta' }).click()
      await page.getByRole('dialog').waitFor({ timeout: 5000 })
    },
  },
  { slug: '31-account-settings', name: 'Configurações da conta', route: '/account', dark: true },
]
