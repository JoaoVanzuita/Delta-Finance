# Inventário — migrations Flyway V001–V019

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura de SQL) — `observed`
**Referências**: FR-003, FR-009, FR-010; US1 AC1

## Regras do diretório

- `server/src/main/resources/db/migration/README.md` define: versão crescente e
  imutável, expand/contract, `CREATE INDEX CONCURRENTLY` quando possível,
  `MigrationIT` em banco vazio e snapshot anterior.
- **Divergência observada**: o README diz “a próxima migração é `V019`”, mas
  `V019__provider_bill_finance_charges.sql` já existe. A próxima migração livre é
  **V020**. Registrar como lacuna documental (não corrigida na F00).
- `V001__baseline.sql` é uma baseline consolidada (2026-10-26) com 26 tabelas.

## V001 — baseline consolidada

Tabelas (26): `app_user`, `audit_event`, `card_profile`, `category`,
`external_identity_history`, `financial_account`, `financial_goal`,
`goal_allocation`, `goal_progress_snapshot`, `idempotency_key`, `internal_match`,
`investment_position`, `invoice`, `invoice_item`, `invoice_item_correction`,
`invoice_payment`, `login_attempt`, `manual_asset_liability`, `pluggy_connection`,
`pluggy_integration`, `spring_session`, `spring_session_attributes`, `sync_job`,
`sync_run`, `transaction`, `transaction_correction`.

Constraints de destaque:

- `app_user_status_ck` (`ACTIVE`/`DELETION_PENDING`/`DELETED`) e consistência de
  `deleted_at`.
- `app_user_username_length_ck` (3–40).
- `card_profile_day_ck` (fechamento/vencimento 1–31) e `card_profile_source_ck`
  (`PROVIDER`/`USER`).
- `category_kind_ck` (`INCOME`/`EXPENSE`/`TRANSFER`/`OTHER`).
- `sync_job_type_ck` (`SYNC_INTEGRATION`/`SYNC_CONNECTION`/`RECALCULATE_INVOICE`/`RECONCILE`).

## V002 — `card_bill_forecast`

- `transaction.provider_bill_month date` — mês de fatura previsto pelo provedor
  (`creditCardMetadata.billForecastDate`).

## V003 — `provider_bills`

- Cria `provider_bill` (Bill oficial): uniques `(user_id, id)` e
  `(user_id, card_account_id, external_bill_id_hash)`; FK composta por usuário.
- Cria `provider_bill_payment`: unique `(user_id, id)`, FK para Bill.
- Índice `provider_bill_due_idx`.

## V004 — `invoice_payment_dedup`

- `invoice_payment.dedup_key bytea` + unique `invoice_payment_dedup_uk`
  (deduplicação de evidência de pagamento).

## V005 — `card_metadata`

- `card_profile`: `brand`, `level`, `last4_enc`, `available_credit_limit_enc`
  (dados sensíveis cifrados).

## V006 — `provider_investments`

- Cria `provider_investment`, `provider_investment_transaction`,
  `provider_investment_sync`.
- Uniques por usuário, FKs compostas, check de moeda de 3 letras.
- Índices de status, conexão e data.

## V007 — `investment_income`

- Cria `investment_income` (renda manual), uniques por usuário, checks de alvo,
  tipo e origem (`MANUAL`), FKs para investimento/posição.
- Índice `investment_income_date_idx`.

## V008 — `investment_position_wealth_flag`

- `investment_position.exclude_from_wealth boolean not null default false`.

## V009 — `remove_manual_investment_positions`

- Substitui o check de alvo por `provider_investment_id is not null` e
  **remove** `investment_position` (posição manual de investimento).

## V010 — `display_names`

- `financial_account.display_name_enc bytea` e
  `pluggy_connection.display_name_enc bytea` (nomes cifrados).

## V011 — `wealth_snapshots`

- Cria `wealth_snapshot` (unique `(user_id, reference_date)`, check
  `SCHEDULED`/`MANUAL`) e `wealth_snapshot_item`.
- Índices de data, snapshot, fonte e classe.

## V012 — `transaction_source_currency`

- `transaction.source_currency varchar(3)`.

## V013 — `transaction_provider_metadata`

- `transaction.operation_type`, `provider_id`, `provider_bill_id`,
  `provider_bill_closing_date`.

## V014 — `account_investment_flag`

- `financial_account.investment_account boolean not null default false`.

## V015 — `reserved_balances`

- `financial_account`: `has_reserved_balance`, `reserved_balance_checked_at`,
  `reserved_balance_treatment`.
- Cria `reserved_balance` (unique por `provider_identification_hash`, FKs
  compostas) e índices.

## V016 — `wealth_snapshot_reserved_balance`

- Amplia o check de fonte de `wealth_snapshot_item` para incluir saldo reservado.

## V017 — `connection_reserved_balance_treatment`

- `pluggy_connection.reserved_balance_treatment varchar(32) default 'UNKNOWN'`.

## V018 — `category_predefined_key_unique`

- `CREATE UNIQUE INDEX category_user_predefined_uk` (chave predefinida única por
  usuário).

## V019 — `provider_bill_finance_charges`

- `provider_bill.finance_charges_total_enc bytea` (encargos cifrados).

## Testes e integridade

- `server/src/test/java/com/deltafinance/integration/MigrationIT.java` valida
  migração em banco vazio e snapshot.
- `server/src/test/java/com/deltafinance/integration/BackupRestoreIT.java` valida
  backup/restore do schema.
- Nenhuma migration foi criada, editada ou reaplicada na F00.
