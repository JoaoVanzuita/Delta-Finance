# ADR-0028 — Limite de orçamento com vigência

**Status:** Aceita · **Data:** 09/12/2026 · **Contexto:** F32 / F06 / R15–R16 (decisão Q5)

## Contexto

O limite valia só no mês em que foi definido (`monthly_budget_limit.month_start`). Quase ninguém muda o limite todo mês, então o titular refazia a configuração mensalmente. O limite geral também era independente das categorias e os dois números podiam se contradizer.

## Decisão

1. **Vigência.** A tabela ganha `effective_from` (primeiro dia do mês). O limite de um alvo no mês M é o registro mais recente com `effective_from <= M`. Remover é gravar um registro sem valor (`limit_amount_enc` nulo) a partir de M; meses anteriores não mudam. Nada é copiado: a leitura resolve a vigência (`BudgetLimitTimeline`) e não grava.
2. **Migração V041.** Cada limite existente vira `effective_from = month_start`. `month_start` continua gravado com o mesmo valor (check `effective_from = month_start`), o que mantém válidos os índices únicos existentes. Idempotente; reversão: apagar as linhas sem valor, restaurar `NOT NULL` e remover coluna, check e índice.
3. **Escopo da edição.** `PUT/DELETE .../limits/...?apply=FROM_HERE|ONLY_THIS_MONTH` (padrão `FROM_HERE`). `FROM_HERE` grava em M e vale até o próximo registro do alvo. `ONLY_THIS_MONTH` grava em M e, se M+1 não tiver registro, grava nele o valor anterior (ou a remoção). A UI só pergunta quando o mês é anterior ao corrente.
4. **Geral = soma das categorias (R16).** Com ao menos um limite por categoria vigente no mês, o geral é a soma (`limitDerived = true`, sem token). `PUT .../limits/general` nesse caso responde 409 `BUDGET_GENERAL_DERIVED`. Sem limites por categoria, vale o valor próprio do geral. **Comparação (refinamento, 12/12/2026):** o geral derivado só é comparado com o gasto das categorias que têm limite (`limitedSpent`, base de `remaining`, `percentage` e `band`); `spent` continua sendo o gasto do mês todo, mostrado à parte no Planejar. Sem isso, gastar fora das categorias com limite estourava o "Ainda pode gastar" do Planejar e do Início.
5. **Contrato.** `BudgetLimit` e `BudgetGroup` expõem `effectiveFrom`/`limitEffectiveFrom` e `derived`/`limitDerived`; `writeToken` fica nulo no geral calculado. A escrita segue com `Budget-Precondition`; o token identifica o registro vigente observado.

## Alternativas consideradas

- **Copiar o limite para o mês seguinte na virada.** Cria dados sem ação do titular e precisa de job; a vigência resolve na leitura.
- **Tabela nova de vigências.** Duplicaria cifragem, rotação de chave e exportação já cobertas por `monthly_budget_limit`.
- **Preencher o limite geral automaticamente a partir das categorias.** Esconderia a soma; o calculado é explícito e não editável.

## Consequências

- Editar um mês passado muda os seguintes até o próximo registro; por isso a pergunta "só este mês / daqui em diante".
- Exportação e rotação de chave toleram registros sem valor.
- Contas fixas (horizonte fixo, `status` PAID/DUE/OVERDUE) e metas (`ACTIVE/DONE/ARCHIVED`, `behindSchedule`) na mesma feature; campos antigos ficam `deprecated` e saem na F35.
