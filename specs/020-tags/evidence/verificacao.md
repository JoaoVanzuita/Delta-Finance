# Verificação — F16 Tags

**Data:** 07/12/2026 · **Ambiente:** Java 25, Node 24, PostgreSQL/Testcontainers e
Playwright (Chromium), dados sintéticos.

## Contrato e tipos

- `npm run openapi:lint`: válido (2 avisos preexistentes de caminhos ambíguos).
- `npm run openapi:types`: `schema.d.ts` regenerado com `Tag`, `TagListResponse`,
  `TagRequest`, `TagUpdateRequest`, `TransactionTagUpdateRequest`, `tags` em
  `Transaction` e `tagId`/`targetTagId` nos lotes.
- `npm run typecheck`: sem erros.

## Flyway e persistência

- `V037__tags.sql` aplicada do zero e a partir da V036 em `MigrationIT`.
- `TagIT` (7 testes): criação/lista, unicidade com caixa/espaços, cor padrão,
  PUT integral e idempotente, tag arquivada, 404 atômico para ID alheio, filtro de
  lista/resumo/relatório, lote ADD_TAG/REMOVE_TAG com undo e exclusão que libera o
  nome.
- Constraints exercitadas: `tag_user_name_uk`, `transaction_tag_pk`, FKs com
  cascata, `categorization_batch_mode_ck` e `categorization_batch_mode_target_ck`.

## Isolamento e finanças

- Dois titulares com “café” independentes; ID alheio responde 404 na lista, no
  resumo e no relatório; PUT com ID válido + alheio não grava nada.
- `TransactionSearchIT`, `TransactionSummaryIT`, `CategorizationBatchIT`,
  `ExportIT`, `KeyRotationIT` e `AccountLifecycleIT` foram executados no gate
  direcionado sem regressões.
- `ExportIT` valida `tags`/`transaction_tags` no JSONL/CSV, tag ativa, arquivada e
  vínculo; `AccountLifecycleIT` confirma a remoção explícita.
- `./mvnw verify`: **315 testes unitários + 609 de integração, 0 falhas, 0 erros,
  1 ignorado**; Spotless e ArchUnit aprovados.

## Cliente

- `npm run test`: 109 arquivos, 696 testes aprovados.
- `npm run lint`: 0 erros (4 avisos preexistentes de fast refresh).
- `npm run format:check`: aprovado.

## Acessibilidade e responsividade

- `npx playwright test e2e/categorization.spec.ts`: 6/6.
- `npx playwright test e2e/transactions-totals.spec.ts`: 11/11, incluindo axe nos
  temas claro/escuro e larguras 320/375/768/1280 px.
- Gestão de tags em Configurações → Categorias coberta com diálogo acessível,
  confirmação de exclusão e cor legível pelo texto (`#RRGGBB` + nome).

## Falhas conhecidas

- Avisos de caminhos ambíguos no OpenAPI são preexistentes (`transfer-candidates`
  e `category-batches`) e não afetam os tipos gerados.
- Nenhuma falha nova KF-00x foi observada; a baseline KF-001 a KF-003 permanece a
  documentada em `docs/review-checklist.md`.
