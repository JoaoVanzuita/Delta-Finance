# Evidência — busca por orçamento, recorrência e forecasting

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22T21:30:00-03:00`
**Classe**: execução de busca (ripgrep) + leitura das ocorrências — `observed`
**Referências**: FR-006; US1 AC3

## Comando canônico

```bash
rg -n -i --glob '!client/node_modules/**' --glob '!server/target/**' \
  --glob '!client/dist/**' --glob '!backups/**' \
  'or[cç]amento|budget|recorr[êe]ncia|recurring|recorrente|lan[cç]amento programado|scheduled|compromisso|commitment|forecast|forecasting|proje[cç][ãa]o|projection' \
  server client specs/001-finance docs .github
```

## Buscas por conceito

| Conceito | Regex | Ocorrências | Superfícies com hit |
| --- | --- | --- | --- |
| Orçamento | `or[cç]amento|budget` | 16 | `server/src/test` (QueryBudgetIT, support), `docs/review-checklist.md`, `docs/release-checklist.md` |
| Recorrência | `recorr[êe]ncia|recurring|recorrente|subscription|assinatura` | 10 | `CategoryTaxonomy` (“non-recurring income”), `screenshots/db.ts` (descrição fictícia), `specs/001-finance` (histórico de webhooks), `client/docs/design-direction.md` (“assinatura visual”) |
| Lançamento programado | `lan[cç]amento programado|scheduled|agendad|programad` | 55 | Scheduler de sync, snapshots, retenção, rotação de chave, rate limiter, `SnapshotTrigger`, docs, `schema.d.ts`, `openapi.yaml` |
| Compromisso | `compromisso|commitment|obriga[cç][ãa]o` | 8 | `InvoiceBalanceService` (“obrigação da fatura”), `docs/operations.md`, `specs/001-finance` |
| Forecasting / projeção | `forecast|forecasting|proje[cç][ãa]o|projection|previs` | 59 | `billForecastDate`/`provider_bill_month`, `CardCycleService`, `InvoiceCycleLookup`, `ReportingService` (projeção `ReportEntry`), testes, docs |

## Ocorrências relevantes e classificação

### 1. “Orçamento” — apenas orçamento de consultas (não financeiro)

- `server/src/test/java/com/deltafinance/integration/QueryBudgetIT.java`
- `server/src/test/java/com/deltafinance/support/QueryCountingDataSourceConfig.java`
- `docs/review-checklist.md:45-46`, `docs/release-checklist.md:36`

Classificação: infraestrutura de qualidade de leitura; **não** é feature de
orçamento financeiro do usuário.

### 2. “Scheduled” — infraestrutura de agendamento

- `connections/application/SyncScheduler.java` (`@Scheduled` diário/mensal)
- `wealth/application/WealthSnapshotJob.java` (cron mensal)
- `wealth/application/WealthSnapshotRetentionJob.java`
- `privacy/application/RetentionJob.java`
- `shared/crypto/KeyRotationRunner.java`
- `integrations/infrastructure/PluggyRateLimiter.java`

Classificação: agendamento interno; **não** é lançamento programado do usuário.

### 3. “Forecast” — previsão de fatura do provedor

- `V002__card_bill_forecast.sql` (`provider_bill_month`)
- `invoices/application/CardCycleService.java`, `InvoiceCycleLookup.java`,
  `InvoiceGenerationService.java`
- `reporting/application/ReportingService.java` / `DrillDownService.java`
  (“projeção `ReportEntry`”, não previsão)
- Testes `InvoiceIT`, `ProviderBillIT`, `CardPendingReconciliationIT`,
  `FinalInvoiceIT`, `support/PluggyStub.java`

Classificação: metadado de alocação de fatura (`creditCardMetadata.billForecastDate`)
e projeção de leitura; **não** é forecasting de gastos.

### 4. “Assinatura/recorrência” — falso positivo

- `server/src/main/java/com/deltafinance/categories/application/CategoryTaxonomy.java:133`
  (“non-recurring income” → `OUTROS`) — nome de categoria.
- `client/screenshots/db.ts:725` — descrição fictícia de transação.
- `client/docs/design-direction.md:38-40` — “assinatura visual” (design).
- `specs/001-finance/tasks.md` cita `webhook_subscription` histórica; o schema
  atual **não** tem a tabela (`MigrationIT` verifica ausência).

### 5. “Compromisso/obrigação” — obrigação de fatura

- `InvoiceBalanceService` e `docs/operations.md` usam “obrigação” para o total
  devido da fatura. Não é compromisso financeiro futuro nem conta a pagar.

## Buscas complementares (S6, S10 e sinônimos)

Comando para a especificação base (S6) e a configuração (S10), incluindo os
sinônimos que faltavam no comando canônico:

```bash
rg -n -i --glob '!client/node_modules/**' --glob '!server/target/**' \
  --glob '!client/dist/**' --glob '!backups/**' \
  'or[cç]amento|budget|budgeting|spending limit|limite de gastos|recorr[êe]ncia|recurring|recorrente|repeating|subscription|assinatura|lan[cç]amento programado|scheduled|agendad|programad|compromisso|commitment|obligation|bill due|conta a pagar|forecast|forecasting|proje[cç][ãa]o|projection|previs[ãa]o' \
  .env.example compose.yaml compose.dev.yaml compose.release.yaml deploy \
  server/src/main/resources client/playwright.config.ts \
  client/playwright.screenshots.config.ts client/vite.config.ts specs/001-finance
```

Resultado: 32 ocorrências, todas classificadas como infraestrutura ou metadado
de fatura:

- `.env.example:44`, `deploy/README.md:57`, `application.yml:112` e
  `specs/001-finance/*` usam “programada/agendada” para sincronização, retenção e
  rotação de chave;
- `billForecastDate`/`provider_bill_month` são metadado de fatura;
- `projeção` em `specs/001-finance` é a projeção de leitura `ReportEntry`.

Busca específica dos sinônimos restantes:

```bash
rg -n -i --glob '!client/node_modules/**' --glob '!server/target/**' \
  --glob '!client/dist/**' --glob '!backups/**' \
  'budgeting|spending limit|limite de gastos|repeating|obligation|bill due|conta a pagar' \
  server client specs/001-finance docs .github .env.example compose*.yaml deploy
```

Resultado: 3 ocorrências, nenhuma é feature de usuário:

- `InvoiceBalanceService.java:203-204` — `obligation` é o total devido da fatura;
- `TimeSeriesChart.tsx:159` — `repeating-linear-gradient` é CSS de gráfico.

## Evidência negativa por superfície

| Superfície | Resultado |
| --- | --- |
| Backend `server/src/main/java` | Nenhum módulo, entidade, serviço ou endpoint de orçamento/recorrência |
| Testes `server/src/test/java` | Só `QueryBudgetIT` (orçamento de queries) |
| Frontend `client/src` | Nenhuma feature/rota/query key de orçamento ou recorrência; `repeating-linear-gradient` é CSS |
| E2E `client/e2e` | Nenhum fluxo de orçamento/recorrência |
| Harness `client/screenshots` | Nenhuma captura de orçamento/recorrência; uma descrição fictícia contém “Assinatura” |
| Especificação base `specs/001-finance` | Nenhuma feature; “programada” é sincronização e `projeção` é `ReportEntry` |
| OpenAPI | Nenhuma operação de orçamento/recorrência |
| Migrations V001–V019 | Nenhuma tabela/coluna de orçamento/recorrência; `billForecastDate` é fatura |
| CI `.github/workflows` | Nenhuma referência |
| Docs | Apenas checklists de orçamento de consulta e obrigação de fatura |
| Configuração `.env.example`, `compose*.yaml`, `application*.yml`, `Dockerfile*` | Apenas comentário de sincronização programada; nenhum orçamento/recorrência |

## Conclusão provisória

Não foi encontrada feature de usuário para orçamento, recorrência, lançamentos
programados, compromissos ou forecasting. As ocorrências são infraestrutura de
agendamento, orçamento de consultas, previsão de fatura do provedor ou falsos
positivos. A classificação final está em
[`search-conclusion.md`](./search-conclusion.md).
