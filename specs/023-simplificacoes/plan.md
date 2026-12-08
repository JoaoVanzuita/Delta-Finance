# Plano de implementação — Simplificações e remoções de baixo risco

**F21 · 023-simplificacoes · 08/12/2026** · Branch de trabalho `feature/simplificacao-conveniencia` · [Especificação](spec.md)

## Resumo

Agrupar oito remoções e simplificações de baixo risco, cada uma em um commit isolado, na ordem crescente de risco definida no plano técnico. Nenhuma delas altera saldo, fatura, patrimônio, provento ou total de análise. A entrega é majoritariamente frontal: reduz superfície visível e reaproveita caminhos já existentes. O backend só muda em dois pontos — a fonte da verdade da fatura em cartão importado e a depreciação contratual das operações que perdem o último consumidor.

O risco real não está em apagar código novo, e sim em remover algo que o titular usava. Por isso cada história começa por uma linha de base registrada em `evidence/`, termina com a invariante financeira conferida antes e depois, e pode ser revertida isoladamente.

## Contexto técnico

| Área | Decisão |
| --- | --- |
| Plataforma | Monólito modular Spring Boot e Java 25, PostgreSQL, JPA e Flyway. Cliente React 19, TypeScript, Vite e TanStack Query. Instalação privada por Docker Compose, desktop e mobile. |
| Domínio e serviços | Em `invoices`, a fatura de cartão importado passa a ter o total do banco como valor exibido e a divergência como informação derivada. Em `accounts`, o seletor de tratamento de reserva e o histórico deixam de existir, com o efeito atual no patrimônio preservado. `budgets`, `investments` e `wealth` não mudam de domínio; apenas perdem endpoints e telas consumidas. |
| Dinheiro e tempo | Money, BigDecimal e Clock no servidor. Valores em BRL, datas civis em America/Sao_Paulo. Cliente formata os resultados e não recalcula totais, conforme o princípio XI. |
| Contrato | `specs/001-finance/contracts/openapi.yaml` recebe `deprecated: true` em quatro operações e nenhuma rota nova. Tipos regenerados; `npm run openapi:check` sem diff. |
| Persistência | Nenhuma migração. Nenhuma coluna ou tabela é removida nesta entrega. Registros históricos de reserva, snapshots de patrimônio e vínculos de itens manuais continuam gravados e exportáveis. |
| Verificação | JUnit, PostgreSQL/Testcontainers, ArchUnit, Vitest, Testing Library, Playwright, axe e validação OpenAPI. [Roteiro de validação](quickstart.md) |

## Constitution Check

Revisão pré-pesquisa e pós-desenho segundo a [constituição](../../.specify/memory/constitution.md). O desenho atende aos princípios aplicáveis sem exigir emenda. Nenhuma exceção temporária é solicitada.

| Princípios | Aplicação e prova prevista |
| --- | --- |
| I, II, XI | A fatura do banco prevalece exatamente onde já é a origem da verdade; a diferença vira aviso, nunca um novo valor somado. Nenhuma remoção de tela muda classificação, sinal ou total. As invariantes de SC-005 são testadas por endpoint e por tela. |
| III, XIV | Toda leitura e ação tocada continua escopada pela sessão; recurso alheio responde 404 indistinguível. Dados que perdem edição permanecem exportáveis e cobertos pela rotação e pela exclusão de conta. |
| IV | Nenhum campo novo em claro. O aviso de divergência é calculado em memória depois de decifrar, e não persistido em texto claro. |
| V, VII, VIII | Controllers permanecem sem acesso a repositório. O contrato é atualizado primeiro; nenhuma abstração nova é criada para remover consumidores. `ModuleBoundaryTest` continua verde. |
| VI | Sem migração e sem remoção física. A remoção das colunas e das operações obsoletas fica para a limpeza da fase seguinte, com migração própria. |
| X | Remover automação não pode reabrir decisão manual silenciosa: a fatura importada deixa de aceitar ajuste manual, e a divergência passa a ser apenas informativa, sem alterar transações efetivadas. |
| XII, XIII, XV | Cada história reduz carga cognitiva e mantém WCAG 2.1 AA, teclado, leitor de tela e máscara. Testes de interação, axe e evidência visual antes/depois por história. |

## Estrutura e sequência de entrega

As fases abaixo seguem a ordem de risco do plano técnico: esconder detalhe, remover drawers redundantes, remover a aba Aportes, simplificar saldos reservados, simplificar regras e lote e, por último, faturas importadas.

1. **Contrato e linha de base.** Registrar em [evidence/baseline.md](evidence/baseline.md) a contagem de passos, drawers e conceitos técnicos visíveis de cada área antes da mudança. Incorporar o [recorte de API](contracts/api.md) ao contrato canônico, marcando as quatro operações obsoletas. Regenerar `client/src/lib/api/schema.d.ts` e conferir ausência de diff. Registrar a decisão em `docs/adr/0024-*`, conferindo a sequência no merge.
2. **US3 — Detalhe técnico recolhido.** Extrair o bloco de proveniência de `client/src/features/transactions/components/TransactionDetailDrawer.tsx` para um disclosure reutilizável em `client/src/components/ui/`, sem perder conteúdo. Cobrir máscara e leitor de tela.
3. **US2 — Um só caminho para os lançamentos.** Criar o construtor de link em `client/src/lib/transaction-links.ts` que traduz `{ categoria, mês, tag, conta }` em parâmetros de Transações. Trocar `BudgetEntriesDrawer` e os drawers de drill-down do Dashboard por esse link, preservando `month`. Remover os componentes e seus testes.
4. **US7 — Fim da aba Aportes.** Retirar a aba de `client/src/features/investments/pages/InvestmentsPage.tsx`, mover `netApplied` para `InvestmentReturnSection` e redirecionar `?tab=contributions` para `returns`. Aposentar `InvestmentContributionsSection`.
5. **US6 — Reserva em uma linha.** Reduzir `ReservedBalancesSection` a uma linha informativa, remover o seletor de tratamento e `ReservedBalanceHistory` da página de conta. Preservar o efeito atual do tratamento na composição do patrimônio.
6. **US5 e US4 — Regras e lote.** Oferecer a criação de regra no `CategoryQuickEdit` a partir da descrição, reutilizando o formulário e o serviço de regras existentes. Aplicar em lote direto até 50 itens, mantendo a prévia acima disso.
7. **US1 — Fatura importada reflete o banco.** Em `invoices/application`, fazer o total de cartão importado ser o total do banco e derivar a divergência. Restringir item e pagamento manual a cartão sem informação do banco. Retirar `ProviderReconciliationDialog` e a ação de conciliação de `InvoiceProviderComparison`.
8. **US8 — Patrimônio automático.** Remover a captura manual de `WealthHistorySection` e o acesso a `WealthSnapshotDrawer`, mantendo o histórico e os itens manuais.
9. **Release.** Executar gates de cada área, repetir a medição de `evidence/` e atualizar `docs/features.md` e `docs/screens.md`. Confirmar as invariantes financeiras e o isolamento entre titulares.

Cada fase é um commit próprio e deve passar nos gates locais sozinha. A ordem pode ser alterada apenas entre fases de mesmo risco; US1 fecha por último.

Os documentos da F21 ficam em `specs/023-simplificacoes/`. A [lista de tarefas](tasks.md) identifica os testes independentes e as dependências.

## Project Structure

### Documentation (this feature)

```text
specs/023-simplificacoes/
├── plan.md
├── spec.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── api.md
├── checklists/
│   └── requirements.md
├── evidence/
│   ├── baseline.md
│   └── verification.md
└── tasks.md
```

### Source Code (repository root)

```text
client/src/
├── components/ui/                       # disclosure de detalhes técnicos
├── lib/
│   ├── transaction-links.ts             # link de lançamentos por recorte
│   ├── query-keys.ts
│   └── api/{finance.ts, schema.d.ts, domains/*}
└── features/
    ├── transactions/components/         # TransactionDetailDrawer, CategoryQuickEdit, BatchPreviewDialog
    ├── budgets/                         # BudgetsPage, BudgetCategoryRow
    ├── dashboard/                       # DashboardPage, CategorySpendList, MonthResultCard
    ├── investments/                     # InvestmentsPage, InvestmentReturnSection
    ├── accounts/                        # AccountDetailPage, ReservedBalancesSection
    ├── invoices/                        # InvoiceDetailPage, InvoiceProviderComparison
    ├── categorization/                  # CategorizationRulesPage, RuleFormDialog
    └── wealth/                          # WealthPage, WealthHistorySection

server/src/main/java/com/deltafinance/
├── invoices/{api,application,domain}    # total do banco e divergência
├── accounts/{api,application,domain}    # seletor e histórico de reserva removidos
├── budgets/api/                         # operação obsoleta
├── investments/api/                     # operação obsoleta
└── privacy/application/                 # catálogo de exportação preservado
```

**Structure Decision**: repositório único com backend e cliente separados, mantendo a organização modular existente. A entrega não cria módulo novo; apenas reduz consumidores dentro dos pacotes atuais.
