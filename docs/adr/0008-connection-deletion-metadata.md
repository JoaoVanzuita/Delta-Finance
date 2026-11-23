# ADR-0008 — Metadados históricos de exclusão de conexão (`V021`)

**Status**: aceito
**Data**: 2026-11-23
**Contexto**: F02 (`specs/004-connected-institutions-journey`), FR-044, guardrails `G4`/`G6`.

## Contexto

“Desativar e manter dados” e “Excluir conexão e dados” precisam ter efeitos
distintos. A exclusão definitiva apaga transações importadas e o histórico
operacional da conexão, mas as notas e a categorização feitas nessas transações
têm valor histórico para a pessoa. Manter as transações como registros manuais
foi rejeitado por recriar dados financeiros e afetar saldos/relatórios.

## Decisão

1. Criar a migration **aditiva** `V021__connection_deletion_metadata.sql` com a
   tabela `connection_deletion_metadata`:
   `id`, `user_id`, `connection_id`, `transaction_fingerprint`, `category_id`,
   `category_name_enc`, `notes_enc`, `created_at`.
2. `user_id` referencia `app_user(id)` com `on delete cascade`; há índice por
   `(user_id, connection_id)`.
3. Antes de apagar as transações, `ConnectionService.remove(deleteHistory=true)`
   arquiva uma linha por transação importada com nota/categoria:
   - `notes_enc` é decifrado com o contexto da transação e **recifrado** com
     `(user_id, connection_deletion_metadata, notes, metadataId)`;
   - `category_name_enc` usa o snapshot do nome da categoria no mesmo contexto;
   - `transaction_fingerprint` reutiliza o HMAC/fingerprint já existente
     (`fingerprint`, `external_transaction_id_hash` ou `dedup_key`), sem Item ID
     nem identificador externo em claro.
4. A tabela **não** é exposta nas APIs de conexão. O dataset
   `connection_deletion_metadata` é incluído em `ExportDatasetCatalog` com
   `connectionId`, `categoryId`, `categoryName`, `notes` e `createdAt`; o
   fingerprint não é exportado.
5. `AccountDeletionService` expurga as linhas do titular (além do cascade da
   conta) e o `RetentionJob` operacional não as toca. Enquanto a conta existir,
   os metadados permanecem.
6. Consultas/expurgo/exportação são escopados por `user_id`; outro titular não
   recebe dados nem existência.

## Alternativas rejeitadas

- **Manter as transações importadas como manuais**: recriaria dados financeiros
  e alteraria saldos/relatórios (opção D rejeitada na clarificação).
- **Apagar notas/categorizações junto com a conexão**: perda de histórico
  explícita, contrária à FR-044.
- **Guardar texto claro**: violaria `G6` e a constituição.
- **Editar uma migration existente**: violaria `G4`.

## Consequências

- `MigrationIT` cobre banco vazio/migrado até `V020` e a nova tabela.
- `ConnectionRemovalIT` verifica que a exclusão arquiva notas, não afeta saldos e
  não expõe Item ID/segredo.
- `ExportIT` verifica exportação das notas e ausência do fingerprint.
- `AccountLifecycleIT` verifica o expurgo com a conta.
- Nenhuma migration anterior é editada; `V020` era a última no estado atual.
