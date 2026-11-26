# Baseline delta — F04

**Feature**: `006-transactions-search-categorization`
**Data da conferência**: 2026-11-24
**Snapshot histórico**: `a6eef76310483596b8be504a909191811ec31b50` (2026-11-22)
**HEAD conferido**: `104fb2f7161160fc4fd2cc1b8de9e05109325545`

Este documento registra o delta entre o snapshot da baseline e o HEAD da branch no início da
implementação da F04. Nenhuma evidência histórica é reescrita: o snapshot continua válido para a
data em que foi capturado e o delta abaixo explica apenas o que mudou depois dele.

## 1. Estado do schema

- Migrations Flyway aplicadas até `V021`.
- `transaction` já possui valor/descrição cifrados, `edited_fields`, `source_currency`,
  `provider_bill_month`, `operation_type` e metadados do provedor (`V012`–`V019`).
- `categorization_rule`, `categorization_batch`, `categorization_batch_item`,
  `transaction_search_token` e `transaction_search_index_state` **não existem**.
- `transaction.category_source`, `category_rule_id`, `category_rule_version` e
  `provider_category_enc` **não existem**.
- `transaction_correction` não possui `origin`, `old_category_id`, `new_category_id`,
  `category_source_before/after`, `category_rule_id` ou `categorization_batch_id`; `new_value_enc`
  é `not null`.

Conclusão: a F04 reserva `V022`–`V025` sem editar `V001`–`V021`.

## 2. Estado do contrato

- `specs/001-finance/contracts/openapi.yaml`: **65 paths / 88 operações**.
- `client/src/lib/api/schema.d.ts` gerado a partir desse contrato.
- `GET /api/v1/transactions` aceita `cursor`, `limit`, `accountId`, `categoryId`, `status`, `type`,
  `origin`, `from`, `to`, `minAmount`, `maxAmount`.
- Não existem `q`, `prefix`, `uncategorized`, `currency`, `total`, `coverage`,
  `GET /transactions/{id}` nem `GET /transactions/{id}/category-history`.
- Não existem operações de regras de categorização nem de lotes.

## 3. Estado da busca

- `client/src/features/transactions/pages/TransactionsPage.tsx` filtra **apenas os registros já
  carregados** na página corrente.
- O teste `client/src/features/transactions/__tests__/Transactions.test.tsx:165` descreve
  explicitamente “busca apenas nos registros carregados”.
- Não há índice de busca, HMAC de termo, normalizador, parser de consulta, rate limiter de busca,
  cobertura de índice nem backfill.
- `IndexHmacService` cobre autenticação, dedup e fingerprint; não há `searchToken`.

## 4. Estado da categorização

- `ImportCategoryResolver` resolve a categoria canônica durante a importação, mas não registra a
  origem (`PROVIDER`/`DEFAULT_TAXONOMY`) nem preserva a categoria bruta do provedor.
- `TransactionCorrectionService` grava `transaction_correction` por campo, porém sem origem, IDs de
  categoria anterior/nova, regra ou lote; não suporta “sem categoria”.
- `CategoryService.deactivate` reatribui/remove categoria via SQL direto, sem proveniência.
- Não existem regras locais, lotes, preview, stale detection, undo ou histórico de categoria.

## 5. Estado da reconciliação

- `InternalMatchService`/`InternalMatchView` expõem `score`, `criteriaVersion`, `reason`, `status` e
  `decidedAt`, mas não as pernas (`debit`/`credit`) nem a diferença monetária calculada no backend.
- `ReconciliationPage` depende das 100 transações mais recentes para montar a fila.

## 6. Evidência e guardrails aplicáveis

- `G8` (reuso): a F04 estende `TransactionQueryService`, `TransactionImportService`,
  `TransactionCorrectionService`, `CategoryService`, `IndexHmacService`, `InternalMatchService` e
  `InternalMatchDecisionService`.
- `G9` (snapshot datado): este delta é a evidência de 2026-11-24; a baseline `a6eef76` permanece
  intacta.
- `INV-005` (idempotência/dedup): preservados; busca é leitura e não altera dedup.
- `INV-010` (reconciliação): sugestão/confirmação/rejeição continuam humanas.
- `INV-022` (transações): a tela continua sendo o ponto operacional do histórico.
- `INV-031` (contrato): qualquer extensão é aditiva e regenera `schema.d.ts` no mesmo commit.
- `evidence/reuse-validation.md` §4: confirma que os componentes acima são a base reutilizável da
  F04.

## 7. Fora do delta

Nenhuma funcionalidade de F05–F08, IA remota, enriquecimento pago ou serviço externo de busca foi
introduzida. Nenhuma linha de transação, valor, descrição ou termo em texto puro é criada por esta
feature.
