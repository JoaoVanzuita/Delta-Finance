# ADR-0030 — Reserva soma no patrimônio e fim da taxa de referência

**Status:** Aceita · **Data:** 09/12/2026 · **Contexto:** F33 / R19–R21 (decisões Q6, Q8, Q10, Q11)

## Contexto

Cofrinhos e caixinhas nasciam com tratamento `UNKNOWN`, que não soma no patrimônio: o total ficava menor sem aviso. Além disso, o rendimento tinha uma taxa de referência pessoal que gerava um terceiro número para a mesma pergunta.

## Decisão

1. **Reserva (R19/Q6).** O padrão do tratamento nas conexões passa a `SEPARATE_ASSET` (campo da entidade e `default` da coluna). A migração V042 converte as conexões em `UNKNOWN` e registra os ids convertidos em `pluggy_connection_treatment_v042`. O tratamento da conta (override) não é tocado; `UNKNOWN` na conta continua significando "herdar da conexão". O patrimônio passa a somar a reserva como ativo à parte; os snapshots mensais antigos não são reescritos e a tela avisa que meses antigos não somam reservas.
2. **Taxa de referência (Q8/Q10/Q11).** A taxa sai da interface. `PUT /investments/preferences` e os campos `preference`, `reference` e `differencePp` de `/investments/returns` ficam `deprecated` e saem na F35. A V042 apaga as linhas de `investment_preference` agora (versão única) e a exportação deixa de incluir `investment_preferences`.
3. **Reversão.** O tratamento é reversível (atualizar para `UNKNOWN` as conexões listadas em `pluggy_connection_treatment_v042` e restaurar o default). A remoção da taxa não é reversível: os valores cifrados foram apagados por decisão aprovada.

## Consequências

O patrimônio atual sobe pelo valor das reservas; a série histórica mostra a diferença na virada. A pergunta de tratamento some da interface; o endpoint de override por conta continua `deprecated`.
