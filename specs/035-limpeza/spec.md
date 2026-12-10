# Especificação F35 — Limpeza

**Feature** `035-limpeza` · **Data** 10/12/2026 · **Estado** Implementada · **Dependência** F29–F34

Remove o que a refatoração de produto e UI deixou sem uso: telas e componentes sem rota, operações e campos `deprecated` do contrato e do servidor, e os runners de manutenção já aplicados. Fecha também as pendências herdadas das features anteriores.

## Cenários de uso e aceitação

### US1 — Código sem sobra (P1)

1. Páginas e componentes substituídos, sem rota nem importação, saem do cliente. `legacy-redirects` fica.
2. Nenhuma operação do contrato tem `deprecated: true` (`ContractSurfaceIT`).

### US2 — Contrato enxuto (P1)

1. O cliente migra antes de cada remoção; `schema.d.ts` é regenerado e `openapi:check` passa.
2. Colunas de dados não são removidas; a tabela `investment_preference` fica.

### US3 — Runners históricos fora (P1)

Os 9 runners já aplicados e seus serviços saem. `InvoiceMergeRunner` e `LeanCategoriesMigrationRunner` ficam. `docs/operations.md` registra a remoção.

### US4 — Pendências herdadas (P2)

Cobertura de investimentos no Diagnóstico; `WealthItem.sourceType` com `RESERVED_BALANCE`; "Entrou" abre o Extrato com `direction=IN`.

### US5 — Régua de simplicidade (P2)

Início ≤9 números e ≤55 palavras na dobra; Extrato ≤70 palavras; Planejar com o 1º valor em Y ≤170. Meta inviável é justificada no README da régua.
