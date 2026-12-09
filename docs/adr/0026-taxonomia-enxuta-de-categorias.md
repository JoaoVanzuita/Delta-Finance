# ADR-0026 — Taxonomia enxuta de categorias

**Status:** Aceita · **Data:** 09/12/2026 · **Contexto:** F28 / ADR-0013 / ADR-0025

## Contexto

Seis das 16 categorias predefinidas não eram gasto (Transferências, Transferências externas, Aplicações, Resgates, Investimentos, Rendimentos de investimentos). "Investimentos", "Aplicações" e "Resgates" disputavam o mesmo significado; "Transferências externas" tinha nome de movimento mas contava como despesa; e um crédito bancário em categoria de despesa ia para "Outros", enquanto no cartão abatia a categoria. A mesma devolução de mercado tinha efeito diferente conforme o meio de pagamento.

## Decisão

1. **R7 — Investimentos único.** Aplicações, Resgates (e o legado Aportes) são fundidos em **Investimentos** (`kind=TRANSFER`, fora das somas). A direção vem do sinal do lançamento, não da categoria. As categorias antigas ficam inativas (nunca apagadas) e as regras de categorização do titular que apontavam para elas são redirecionadas. "Rendimentos de investimentos" vira **Rendimentos** (receita).
2. **R8 — Pix e transferências.** "Transferências externas" passa a **Pix e transferências**, `kind=EXPENSE`. O débito é despesa; o crédito é receita de terceiros, tratado como "Outras receitas" pelo rótulo bidirecional do gráfico. A chave interna `transferencias_externas` é mantida como identificador estável.
3. **R2 — crédito abate a categoria.** Um crédito em categoria de despesa permanece nela e abate a despesa, na conta e no cartão (o `SpendingAllocator` já fazia isso). Somem o desvio para "Outros" (importação e lançamento manual) e a salvaguarda do Dashboard. Exceção: o crédito em Pix e transferências é receita, não devolução.
4. **Migração de dados em Java, reversível.** Nomes e a categoria do provedor são cifrados (AES-GCM, blind index HMAC); por isso a migração não é SQL. `LeanCategoriesMigrationService` roda na inicialização, é idempotente (marcador `DONE`), registra cada alteração em `category_history` (V040, sem valores nem nomes) e tem `rollbackUser`, que só desfaz o que ainda está como a migração deixou. Créditos que foram para "Outros" por R2 voltam à categoria do provedor, exceto os com `USER_OVERRIDE`/`USER_RULE` ou categoria editada.

## Taxonomia final

14 categorias: Moradia, Alimentação, Transporte, Saúde, Educação, Lazer, Compras, Serviços (despesa); Salário, Rendimentos (receita); Pix e transferências (despesa); Outros (neutra); **Transferências** e **Investimentos** (as duas únicas que não são gasto nem receita). O relatório e o plano falam em "13"; fundir apenas Aplicações e Resgates em Investimentos (R7) e renomear as demais (R8) resulta em 14, e a meta de "2 não-gasto" é atendida. Nenhuma outra fusão foi decidida sem pedido do titular.

## Alternativas consideradas

- **Mudar `predefined_key` de `transferencias_externas`.** Exigiria migrar o índice único e os mapeamentos sem ganho visível; mantida.
- **Crédito em Pix e transferências abatendo a categoria.** Pix recebido de terceiros não é devolução do que foi gasto; abater esconderia receita.
- **Migração em SQL.** Impossível: nome e categoria do provedor estão cifrados.
- **Apagar as categorias fundidas.** Perderia o histórico; ficam inativas.

## Consequências

- Em 12 meses o resultado (receitas − despesas) não muda; só a parcela dos créditos de R2 migra de receita para abatimento de despesa (`LeanCategoriesMigrationIT`). Lançamentos que estavam em "Investimentos" com `kind=OTHER` passam a ficar fora das somas; a contagem aparece no relatório da migração (`investimentosForaDosTotais`).
- `InvestmentContributionService` já usava sinal, conta e descrição, não a categoria; `InvestmentClassification` classifica ativos, não categorias, e não muda.
- Sem mudança de contrato OpenAPI.
