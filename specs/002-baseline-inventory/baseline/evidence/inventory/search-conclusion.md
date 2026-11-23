# Conclusão — orçamento, recorrência e forecasting

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: inferência a partir de busca observada — `observed` (busca) +
`inferred` (conclusão de ausência de feature)
**Referências**: FR-006, FR-007; US1 AC2, US1 AC3

## Separação entre infraestrutura e feature de usuário

| Ocorrência | Natureza | Evidência | É feature de usuário? |
| --- | --- | --- | --- |
| `QueryBudgetIT`, `QueryCountingDataSourceConfig` | Orçamento de consultas (performance) | `server/src/test/.../QueryBudgetIT.java` | Não |
| `SyncScheduler` | Agendamento diário/mensal de sync | `connections/application/SyncScheduler.java` | Não |
| `WealthSnapshotJob` / `WealthSnapshotRetentionJob` | Snapshot patrimonial mensal e retenção | `wealth/application/*.java` | Não |
| `RetentionJob` | Retenção/expurgo | `privacy/application/RetentionJob.java` | Não |
| `KeyRotationRunner` | Rotação de chave | `shared/crypto/KeyRotationRunner.java` | Não |
| `provider_bill_month` / `billForecastDate` | Previsão de mês de fatura do provedor | `V002`, `CardCycleService` | Não |
| `ReportEntry` “projeção” | Projeção de leitura de relatório | `reporting/application/*` | Não |
| “non-recurring income” | Rótulo de taxonomia de categoria | `CategoryTaxonomy.java:133` | Não |
| “Assinatura de streaming” | Descrição fictícia em fixture | `client/screenshots/db.ts:725` | Não |
| “obrigação da fatura” | Total devido da fatura | `InvoiceBalanceService` | Não |

## Conclusão

1. **Orçamento**: `not_found` como feature de usuário. Existe apenas orçamento de
   consultas em testes/qualidade.
2. **Recorrência**: `not_found` como feature de usuário. Não há entidade, tabela,
   endpoint, rota, query key, tela ou teste de receita/despesa recorrente.
3. **Lançamentos programados / compromissos**: `not_found` como feature de
   usuário. `scheduled` refere-se a jobs internos; “obrigação” é total de fatura.
4. **Forecasting / projeção de gastos**: `not_found`. `forecast` é metadado de
   fatura do provedor; “projeção” é a projeção de leitura `ReportEntry`.

## Justificativa de `not_found`

A busca cobriu as dez superfícies do protocolo (backend, testes, frontend, E2E,
harness visual, especificação base, migrations, CI, docs e configuração) com
termos em português e inglês, e a evidência negativa está registrada em
[`search-budget-recurrence.md`](./search-budget-recurrence.md). A busca
complementar incluiu os sinônimos `budgeting`, `spending limit`, `limite de
gastos`, `repeating`, `obligation`, `bill due`, `conta a pagar`, `previsão` e
`agendamento`; os únicos hits novos são `InvoiceBalanceService.obligation` (total
devido da fatura) e `TimeSeriesChart.repeating-linear-gradient` (CSS). A ausência
de módulo com o nome esperado **não** foi usada isoladamente: a conclusão vem da
ausência de tabela, operação, rota, query key, teste e tela.

## O que isso significa para F01–F09

- Qualquer Feature de orçamento/recorrência começa de zero, sem módulo oculto.
- O agendamento existente (`SyncScheduler`, snapshots, retenção) não deve ser
  confundido nem reutilizado como scheduler de lançamentos recorrentes sem
  decisão registrada.
- `provider_bill_month` é o único “futuro” financeiro já modelado; ele pertence à
  fatura, não a orçamento.
- Não criar módulo de orçamento/recorrência antes de uma Feature que o exija.

## Pergunta aberta

Nenhuma. A busca é conclusiva no escopo definido. Se a F01 definir orçamento com
semântica diferente (por exemplo, limite por categoria apenas visual), a
classificação deve ser revisitada com nova evidência e novo commit.
