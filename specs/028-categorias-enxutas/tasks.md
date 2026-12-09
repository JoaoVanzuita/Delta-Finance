# Tarefas — Categorias enxutas

**F28 · 028-categorias-enxutas · 09/12/2026** · [Especificação](spec.md) · [Plano](plan.md)

## Fase 1 — Dados
- [x] T001 `V040__category_history.sql`: histórico reversível das mudanças de dados de categorias.
- [x] T002 `LeanCategoriesMigrationService` + `LeanCategoriesMigrationRunner` (R7, R8, R2; simulação, idempotência, reversão).

## Fase 2 — US1/US2 · Taxonomia
- [x] T003 `CategoryService`/`CategoryTaxonomy`: 14 categorias, nomes e tipos novos.
- [x] T004 `ImportCategoryResolver` e `InvestmentCategoryRenameService`: tudo em Investimentos.

## Fase 3 — US3 · Crédito abate a categoria
- [x] T005 Remover o desvio para "Outros" (`ImportCategoryResolver`, `ManualTransactionService`).
- [x] T006 `ReportEntryAssembler` e `ReportCategoryAggregator`: abatimento na conta; Pix recebido segue receita.

## Fase 4 — Testes
- [x] T007 `LeanCategoriesMigrationIT`: invariante de 12 meses, idempotência, reversão, conflito de nome.
- [x] T008 `TransferCategoryIT` e `CategoryTaxonomyTest` atualizados.

## Fase 5 — Cliente e documentação
- [x] T009 Cliente: rótulos, ícones, mocks, filtros sem categorias inativas.
- [x] T010 ADR-0026, `docs/features.md`, `docs/screens.md`, `docs/operations.md`.
- [x] T011 Gates: `./mvnw verify`, `npm run verify`.

## Pendências (fora desta entrega)

- Remover o runner e os mapeamentos de nomes antigos depois que a base de referência estiver migrada.
- Drill-down de "Outras receitas" não lista o Pix recebido (a visão de receitas agrupa por categoria, o filtro por categoria não); decisão de interface da F31.
