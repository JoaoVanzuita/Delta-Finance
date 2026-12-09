# Plano de implementação — Categorias enxutas

**F28 · 028-categorias-enxutas · 09/12/2026** · [Especificação](spec.md) · [Tarefas](tasks.md)

## Resumo

Atualizar a taxonomia (14 categorias) e a regra de crédito em categoria de despesa, e migrar os dados existentes em Java com histórico reversível. Contrato inalterado; cliente só nos nomes, ícones, mocks e filtros.

## Contexto técnico

| Área | Decisão |
| --- | --- |
| Categorias | `CategoryService.PREDEFINED` com 14 entradas; `CategoryTaxonomy` mapeia Aportes/Aplicações/Resgates para `investimentos` e reconhece os nomes novos. |
| Importação | `ImportCategoryResolver` sem divisão por sinal e sem desvio para "Outros"; `ManualTransactionService` sem o mesmo desvio. |
| Relatórios | `ReportEntryAssembler.reducesExpenseCategory`: crédito bancário em categoria `EXPENSE` vira `EXPENSE_REDUCTION`, exceto "Pix e transferências". `ReportCategoryAggregator` mantém o Pix recebido como "Outras receitas". |
| Migração | `LeanCategoriesMigrationService` (JDBC + entidades `Category`), `LeanCategoriesMigrationRunner` na inicialização; V040 cria `category_history`. |
| Cliente | `visuals.ts`, `format.ts`, mocks em `e2e/mocks`, filtros sem categorias inativas. |
| Verificação | `LeanCategoriesMigrationIT` (invariante, idempotência, reversão, conflito de nome), `TransferCategoryIT` atualizado, `./mvnw verify`, `npm run verify`. |

## Sequência

1. V040 e serviço de migração. 2. Taxonomia, importação e relatórios. 3. Testes de invariante. 4. Cliente. 5. ADR-0026 e docs.

## Riscos

| Risco | Mitigação |
| --- | --- |
| Reatribuir créditos de "Outros" muda o gráfico histórico | Só registros sem escolha do titular; relatório de contagens; reversão pelo histórico |
| Nome novo colide com categoria personalizada | O passo de renomeação detecta pelo HMAC e mantém o nome antigo (`renameConflicts`) |
| Reexecução a cada inicialização | Marcador `DONE` por usuário; sem ele os passos também são idempotentes |
| Decifrar `provider_category` | Só em Java, via `EncryptedValueReader`; nada de valores em log |
