# Especificação F28 — Categorias enxutas

**Feature** `028-categorias-enxutas` · **Data** 09/12/2026 · **Estado** Implementada · **Dependência** F27, ADR-0013/0025 · **Plano** `docs/plans/Delta Finance — Refatoração de produto e UI (plano técnico).md`, seção 028 · **ADR** [0026](../../docs/adr/0026-taxonomia-enxuta-de-categorias.md)

Seis das 16 categorias não eram gasto, "Investimentos", "Aplicações" e "Resgates" disputavam o mesmo significado, "Transferências externas" tinha nome de movimento mas contava como despesa e o crédito em categoria de despesa tinha efeito diferente na conta (ia para "Outros") e no cartão (abatia a categoria). Esta entrega enxuga a taxonomia e uniformiza o abatimento. Sem funcionalidade nova.

## Cenários de uso e aceitação

### US1 — Investimentos único (R7, P1, MVP)

**Teste independente:** importar aplicação e resgate, migrar um usuário com Aplicações/Resgates legados e conferir categoria, regras e totais.

1. Aplicação (débito) e resgate (crédito) importados caem em **Investimentos** (`kind=TRANSFER`), fora de receitas e despesas; a direção vem do sinal.
2. A migração move transações e regras de categorização de Aplicações, Resgates e Aportes para Investimentos e desativa as categorias antigas, sem apagá-las.
3. "Rendimentos de investimentos" passa a "Rendimentos".

### US2 — Pix e transferências (R8, P1)

1. "Transferências externas" passa a "Pix e transferências", `kind=EXPENSE`.
2. O débito é despesa. O crédito continua sendo receita e o gráfico o mostra como "Outras receitas".

### US3 — Crédito abate a categoria (R2, P1)

1. Um crédito bancário em categoria de despesa permanece nela e abate a despesa, como no cartão.
2. Créditos que a regra antiga mandou para "Outros" voltam à categoria do provedor, exceto quando há escolha do titular (`USER_OVERRIDE`, `USER_RULE` ou categoria editada).

## Requisitos

- **FR-001** `CategoryService` cria 14 categorias predefinidas; Aplicações e Resgates deixam de ser criadas.
- **FR-002** `CategoryTaxonomy` mapeia Aportes, Aplicações, Resgates e "Investments" para `investimentos`; `ImportCategoryResolver` não separa mais por sinal.
- **FR-003** `ImportCategoryResolver` e `ManualTransactionService` deixam de desviar crédito em categoria de despesa para "Outros".
- **FR-004** `ReportEntryAssembler` trata crédito bancário em categoria `EXPENSE` como `EXPENSE_REDUCTION`, exceto em "Pix e transferências"; `ReportCategoryAggregator` agrupa o Pix recebido em "Outros" na visão de receitas e perde a salvaguarda genérica.
- **FR-005** `LeanCategoriesMigrationService` executa a migração em Java (dados cifrados), por usuário, em transação, com modo simulação, relatório só de contagens e histórico em `category_history` (V040).
- **FR-006** A migração é idempotente (marcador `DONE`; cada passo verifica o estado atual) e reversível (`rollbackUser`), sem desfazer recategorizações posteriores do titular.
- **FR-007** Regras de categorização que apontam para categoria fundida são redirecionadas, com `definition_version` incrementada.
- **FR-008** Cliente: rótulos, ícones e mocks da nova taxonomia; categorias inativas saem dos filtros de Transações e Recorrências (a menos que já selecionadas).
- **FR-009** Nenhuma mudança de contrato OpenAPI.

## Critérios de sucesso

- **SC-001** Invariante: em 12 meses o resultado (receitas − despesas) é idêntico antes e depois; só o valor dos créditos restaurados por R2 migra de receita para abatimento (`LeanCategoriesMigrationIT`).
- **SC-002** Segunda execução da migração não altera nada, também sem o marcador.
- **SC-003** Reversão restaura categorias, nomes, tipos, transações e regras, e preserva escolhas posteriores.
- **SC-004** Gates do servidor e do cliente verdes.

## Decisões registradas (sem consulta ao titular)

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | A taxonomia final tem **14** categorias, não 13. | O plano pede fundir Aplicações + Resgates + Investimentos (16 → 14) e renomear as demais; fundir mais uma não foi pedido. A meta "2 não-gasto" é atendida (Transferências e Investimentos). |
| D2 | Migração em Java, com tabela `category_history` (V040) só para auditoria e reversão. | Nomes e `provider_category` são cifrados; SQL não os lê. O plano prevê "histórico em `category_history`", que não existia. |
| D3 | A migração roda na inicialização (`enabled` por padrão), com marcador `DONE` por usuário. | O titular aprovou as migrações; sem isso a base ficaria com nomes e categorias antigos. Desligar, simular e desfazer por propriedade. |
| D4 | A chave `transferencias_externas` permanece como identificador de "Pix e transferências". | Evita migrar o índice único e os mapeamentos; só nome e tipo mudam. |
| D5 | O crédito em "Pix e transferências" é receita (não abatimento) e aparece como "Outras receitas". | Pix recebido é dinheiro de terceiros, não devolução; é o que R8 pede. A salvaguarda do Dashboard ficou restrita a essa categoria. |
| D6 | Só créditos de tipo `CREDIT` em conta que não é cartão são restaurados. | Era o único caso desviado pela regra antiga; `REFUND`/`CHARGEBACK` já seguiam a compra original. |
| D7 | `InvestmentClassification` e o relatório de aportes não mudam. | O primeiro classifica ativos, não categorias; o segundo já usa sinal, conta e descrição. |
| D8 | Lançamentos que estavam em "Investimentos" com `kind=OTHER` passam a ficar fora das somas (`TRANSFER`). | É a intenção de R7; a contagem aparece no relatório da migração. |
