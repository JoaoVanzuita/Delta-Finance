# Verificação — Simplificações e remoções de baixo risco

Comparação antes/depois por área, executada ao fim da implementação da F21. A linha de base está
em [baseline.md](baseline.md); o roteiro funcional está em [quickstart.md](../quickstart.md).

**Coleta.** Backend real apontado para o clone do banco de desenvolvimento
(`./qa/clone-dev-db.sh` + `QA_SERVER_PORT=8081 ./qa/start-backend.sh`), titular `delta`, mesmos
recortes fixos de `baseline.md`. Medição refeita com o código desta entrega: os números abaixo são
o "depois"; o "antes" é o registrado em `baseline.md` e reconferido com o binário anterior.

## Medição por área

| Área | Passos antes | Passos depois | Superfícies removidas | Termos técnicos na 1ª camada antes → depois | Gates |
| --- | --- | --- | --- | --- | --- |
| US3 · Detalhe técnico recolhido | 3 | 3 | 0 (conteúdo mantido, recolhido) | 6 → 0 | `tsc`, `eslint`, `vitest` 726, `playwright` categorização/a11y |
| US2 · Um só caminho para lançamentos | 4 e 3 | 2 e 2 | 3 drawers (`BudgetEntriesDrawer`, `DashboardDrillDownDrawer`, `DashboardCategoryDrawer`) | 2 → 0 | `vitest`, `playwright` budgets/dashboard |
| US7 · Investimentos sem Aportes | 3 | 2 | 1 aba (`contributions`) | 2 → 1 | `vitest`, `playwright` investments |
| US6 · Reserva em uma linha | 3 | 2 | seletor de tratamento + histórico de reserva | 3 → 1 | `vitest`, ITs `ReservedBalanceIT`/`WealthIT` |
| US5 · Regra na hora | 5 | 3 | página como único caminho | 0 → 0 | `vitest`, IT `CategorizationRuleIT` |
| US4 · Lote sem prévia | 5 | 2 | prévia obrigatória até 50 | 0 → 0 | `vitest`, IT `CategorizationBatchIT`, `playwright` categorização |
| US1 · Fatura importada reflete o banco | 5 e 4 | 2 e 2 | 1 diálogo + 2 ações + 1 rota sem consumidor | 1 → 0 | ITs `InvoiceIT` (50), `ProviderBillIT` (12), `playwright` invoices/a11y |
| US8 · Patrimônio automático | 3 | 2 | captura manual + drawer de registro | 0 → 0 | `vitest`, ITs `WealthIT`/`WealthSnapshotIT` |

Passos contados pelo caminho mais curto para concluir a tarefa na interface, como em
`baseline.md`. "Termos técnicos na 1ª camada" conta rótulos de auditoria visíveis sem expandir
nada; em US3 eles passam a viver no bloco recolhido.

## Invariante financeira

Medição com o código desta entrega, mesmos recortes e mesmo clone.

| Indicador | Antes | Depois | Diferença |
| --- | --- | --- | --- |
| Saldo por conta (Início) | 156,99 | 156,99 | 0,00 |
| Faturas em aberto (Início) | 470,59 | 470,59 | 0,00 |
| Total de fatura, pago e saldo devedor (platinum 2026-10-13) | 427,01 / 427,01 / 0,00 | 427,01 / 427,01 / 0,00 | 0,00 |
| Total de fatura, pago e saldo devedor (platinum 2026-09-13) | 455,75 / 455,75 / 0,00 | 455,75 / 455,75 / 0,00 | 0,00 |
| Total de fatura, pago e saldo devedor (SICOOB 2026-10-02) | 57,42 / 1.773.865,10 / 0,00 | 57,42 / 1.773.865,10 / 0,00 | 0,00 |
| Total do banco e diferença (três faturas comparáveis) | 427,01 / 455,75 / 57,42 e 0,00 | 427,01 / 455,75 / 57,42 e 0,00 | 0,00 |
| Entradas, saídas e saldo do recorte 1 (todas as contas, mês) | 28,76 / 120,91 / −92,15 (18) | 28,76 / 120,91 / −92,15 (18) | 0,00 |
| Entradas, saídas e saldo do recorte 2 (uma conta corrente, mês) | 28,76 / 120,91 / −92,15 (18) | 28,76 / 120,91 / −92,15 (18) | 0,00 |
| Total do recorte 3 (Alimentação, trimestre) | 510,53 (24) | 510,53 (24) | 0,00 |
| Resultado do mês (Início) | −92,15 | −92,15 | 0,00 |
| Totais por categoria (Início) | 120,91 | 120,91 | 0,00 |
| Patrimônio líquido e composição | 48.750,76 / 470,59 / 48.280,17 | 48.750,76 / 470,59 / 48.280,17 | 0,00 |
| Proventos do mês | 243,69 | 243,69 | 0,00 |
| Aplicado no mês (`netApplied`) | 1,50 | 1,50 | 0,00 |
| Reserva da conta Mercado Pago | 11.239,15 | 11.239,15 | 0,00 |

O clone não tem nenhuma fatura com divergência entre compras conhecidas e total do banco, então o
total exibido das faturas importadas também permanece igual. A precedência do banco é exercitada
pelos ITs de `InvoiceIT`/`ProviderBillIT`, onde a divergência é construída.

## Isolamento

| Caso | Resultado esperado | Observado |
| --- | --- | --- |
| Leitura de fatura de outro titular | 404 | 404 em `InvoiceIT.itensEPagamentosDeFaturaAlheiaRespondem404Indistinguivel` e em `playwright` `isolation.spec.ts` (mesmo texto de uma fatura inexistente) |
| Item ou pagamento em fatura alheia | 404 | 404 nos três caminhos de item e no pagamento, no mesmo IT |
| Item ou pagamento em fatura `PROVIDER_BILL` | 409 `INVOICE_MANAGED_BY_PROVIDER` | 409 nos quatro caminhos, com a fatura do ciclo sem Bill aceitando as mesmas ações |
| Lote de outro titular | 404 | 404 em `CategorizationBatchIT.loteDeOutroUsuarioRetorna404` |
| Regra de outro titular | 404 | coberto em `CategorizationRuleIT` |
| Conta e saldo reservado de outro titular | 404 | coberto em `ReservedBalanceIT`/`WealthIT` |
| Composição de categoria de outro titular | 404 | 404 em `BudgetEntriesIT.categoriaAlheiaOuInexistenteRetornaO404IndistinguivelNaComposicao` |
| Registro patrimonial de outro titular | 404 | 404 em `WealthSnapshotIT` |

## Contrato

| Gate | Resultado |
| --- | --- |
| `npm run openapi:lint` | verde (só os avisos de caminhos ambíguos já existentes) |
| `npm run openapi:types` sem diff em `schema.d.ts` | verde |
| `npm run openapi:check` | verde |
| Quatro operações com `deprecated: true` | verde em `ContractSurfaceIT.operacoesObsoletasContinuamNoContratoMarcadasComoObsoletas` |
| Nenhuma rota nova | verde no mesmo IT (`contratoEControllersDeclaramAsMesmasOperacoes`) |
| Operações obsoletas continuam respondendo | `POST /invoices/{id}/reconcile-provider`, `PUT /accounts/{id}/reserved-balance-treatment`, `GET /budgets/months/{month}/entries` e `GET /investments/contributions` seguem cobertos pelos ITs de fatura, saldo reservado, orçamento e investimentos |

## Acessibilidade

Todas as combinações rodadas em `playwright` (`a11y.spec.ts`, `a11y-app.spec.ts`,
`a11y-dashboard.spec.ts`, `card-month-a11y.spec.ts`) nos temas claro e escuro, com valores ocultos
onde a superfície tem máscara.

| Superfície | 320 | 375 | 768 | 1280 | axe | Máscara |
| --- | --- | --- | --- | --- | --- | --- |
| Detalhe da transação com detalhes técnicos | ok | ok | ok | ok | 0 violações | n/d |
| Transações aberta por link de recorte | ok | ok | ok | ok | 0 violações | ok |
| Detalhe da fatura importada com divergência | ok | ok | ok | ok | 0 violações | ok (`MoneyText` no aviso) |
| Conta com linha de reserva | ok | ok | ok | ok | 0 violações | ok |
| Investimentos → Rendimento com aplicado no mês | ok | ok | ok | ok | 0 violações | ok |
| Patrimônio com série mensal | ok | ok | ok | ok | 0 violações | ok |

## Exportação e preservação

| Verificação | Resultado |
| --- | --- |
| Série histórica de reserva presente na exportação | verde em `ExportIT` (`reserved_balances`) |
| Snapshots patrimoniais presentes na exportação | verde em `ExportIT` (`wealth_snapshots`, `wealth_snapshot_items`) |
| Itens manuais em fatura importada consultáveis e exportáveis | verde: `invoice_items` na exportação e `GET /invoices/{id}` continua devolvendo os itens manuais, agora fora do total exibido |
| Exclusão de conta abrange os dados preservados | verde em `AccountLifecycleIT` (itens manuais e registros patrimoniais zerados com a conta) |
| Rotação de chaves cobre os campos cifrados mantidos | verde em `KeyRotationIT` |
| Nenhuma migração Flyway nesta entrega | verde: última versão segue `V039__goals_single_source.sql`; `MigrationIT` 25/25 |

## Gates finais

| Gate | Resultado |
| --- | --- |
| `./mvnw verify` (server) | verde |
| `npm run verify` (client) | verde |
| `npm run format:check` (client) | verde |
| Nenhuma falha nova além de `KF-001` a `KF-003` | confirmado |
