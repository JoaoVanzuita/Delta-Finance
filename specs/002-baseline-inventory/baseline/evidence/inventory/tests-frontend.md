# Inventário — testes frontend e E2E

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura) — `observed`
**Referências**: FR-003, FR-008, FR-023; US1 AC1

## Vitest / Testing Library

- 43 arquivos em `client/src/**/__tests__`.
- 197 declarações `it(`/`test(` no commit registrado; a execução expande
  tabelas/loops para **210 testes** (ver `qa/frontend.md`).
- Ambiente `jsdom`; acessibilidade com `axe-core` (`src/test/axe.ts`).

| Arquivo | Testes | Área |
| --- | --- | --- |
| `src/app/__tests__/App.test.tsx` | 2 | Composição |
| `src/app/__tests__/HomePage.a11y.test.tsx` | 1 | Home + a11y |
| `src/app/__tests__/layouts.test.tsx` | 8 | Layouts/rotas |
| `src/components/layout/__tests__/AppShell.test.tsx` | 6 | Navegação |
| `src/components/ui/__tests__/button.test.tsx` | 3 | UI |
| `src/components/ui/__tests__/dialog.test.tsx` | 4 | UI |
| `src/components/ui/__tests__/drawer.test.tsx` | 1 | UI |
| `src/components/ui/__tests__/field.test.tsx` | 3 | UI |
| `src/components/ui/__tests__/states.test.tsx` | 3 | UI |
| `src/features/accounts/__tests__/AccountDetail.test.tsx` | 5 | Contas |
| `src/features/accounts/__tests__/AccountsPage.test.tsx` | 2 | Contas |
| `src/features/auth/__tests__/AuthFlow.test.tsx` | 16 | Auth |
| `src/features/auth/__tests__/SessionExpiry.test.tsx` | 5 | Auth/sessão |
| `src/features/cards/__tests__/CardDetail.test.tsx` | 3 | Cartões |
| `src/features/cards/__tests__/CardsPage.test.tsx` | 2 | Cartões |
| `src/features/categories/__tests__/CategoriesPage.test.tsx` | 2 | Categorias |
| `src/features/categories/__tests__/visuals.test.ts` | 4 | Categorias (visual) |
| `src/features/dashboard/__tests__/Dashboard.test.tsx` | 12 | Dashboard |
| `src/features/dashboard/__tests__/format.test.ts` | 2 | Dashboard |
| `src/features/goals/__tests__/GoalProgress.test.tsx` | 8 | Metas |
| `src/features/integration/__tests__/ConnectionsList.test.tsx` | 4 | Integração |
| `src/features/integration/__tests__/SyncStatus.test.tsx` | 3 | Sync |
| `src/features/investments/__tests__/InvestmentIncome.test.tsx` | 2 | Investimentos |
| `src/features/investments/__tests__/InvestmentsDashboard.test.tsx` | 8 | Investimentos |
| `src/features/investments/__tests__/NoAdvice.test.tsx` | 3 | Investimentos (sem recomendação) |
| `src/features/investments/__tests__/visuals.test.ts` | 2 | Investimentos (visual) |
| `src/features/invoices/__tests__/CardCycleSettings.test.tsx` | 5 | Faturas |
| `src/features/invoices/__tests__/InvoiceDetail.test.tsx` | 6 | Faturas |
| `src/features/invoices/__tests__/InvoicesPage.test.tsx` | 2 | Faturas |
| `src/features/privacy/__tests__/PrivacySettings.test.tsx` | 4 | Privacidade |
| `src/features/reconciliation/__tests__/ReconciliationPage.test.tsx` | 3 | Reconciliação |
| `src/features/settings/__tests__/Preferences.test.tsx` | 4 | Preferências |
| `src/features/transactions/__tests__/ManualEntryForm.test.tsx` | 6 | Transações |
| `src/features/transactions/__tests__/Transactions.test.tsx` | 4 | Transações |
| `src/features/wealth/__tests__/WealthOverview.test.tsx` | 5 | Patrimônio |
| `src/lib/__tests__/donut.test.ts` | 4 | Gráfico |
| `src/lib/__tests__/invalidation.test.ts` | 6 | Query invalidation |
| `src/lib/api/__tests__/client.test.ts` | 7 | Cliente HTTP |
| `src/lib/format/__tests__/decimal.test.ts` | 9 | Formatação |
| `src/lib/format/__tests__/format.test.ts` | 8 | Formatação |
| `src/lib/theme/__tests__/contrast.test.ts` | 1 | Contraste |
| `src/lib/theme/__tests__/theme-provider.test.tsx` | 4 | Tema |
| `src/lib/theme/__tests__/tokens.test.ts` | 5 | Tokens |

## Playwright E2E

- 15 specs em `client/e2e` (43 declarações `test(`, expandidas para 91
  execuções por loops/tabelas — ver `qa/e2e.md`).
- `auditRoutes.ts` define 27 rotas para auditoria de a11y/responsividade.
- Configuração sobe preview local com API mockada.

| Spec | Testes | Rota/fluxo |
| --- | --- | --- |
| `a11y-app.spec.ts` | 2 | A11y em rotas autenticadas |
| `a11y.spec.ts` | 8 | A11y em rotas públicas/estados |
| `dashboard.spec.ts` | 2 | Dashboard |
| `financial-regression.spec.ts` | 5 | Regressão financeira |
| `goals.spec.ts` | 1 | Metas |
| `integration-setup.spec.ts` | 5 | Integração/conexões |
| `investments.spec.ts` | 3 | Investimentos |
| `invoices.spec.ts` | 2 | Faturas |
| `isolation.spec.ts` | 5 | Isolamento entre usuários |
| `manual-reconciliation.spec.ts` | 2 | Reconciliação |
| `privacy.spec.ts` | 1 | Privacidade |
| `responsive-app.spec.ts` | 2 | Responsividade autenticada |
| `responsive.spec.ts` | 2 | Responsividade pública |
| `transactions.spec.ts` | 1 | Transações |
| `wealth.spec.ts` | 2 | Patrimônio |

## Harness visual

`client/screenshots/screenshots.spec.ts` gera 230 variantes a partir de 59
entradas (`captures.ts`) — ver
[`../visual/matrix.md`](../visual/matrix.md).

## Observações

- Contagens são declarações estáticas; a execução real (pass/fail/skip) está em
  [`../qa/frontend.md`](../qa/frontend.md) e [`../qa/e2e.md`](../qa/e2e.md).
- Nenhum teste de orçamento/recorrência ou de transferência dedicada existe.
- Nenhum teste foi criado ou alterado pela F00.
