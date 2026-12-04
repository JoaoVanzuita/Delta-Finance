# ADR-0015 — Proventos de conta de investimento como projeção em leitura

**Status** Aceito para a E01 · **Data** 04/12/2026

## Contexto

O provedor pode entregar rendimentos como crédito na conta marcada como investimento, sem enviar `INTEREST` na posição. Esses créditos já estão no extrato com a categoria `rendimentos`, mas não apareciam em Proventos. [Especificação](../../specs/010-proventos-conta-investimento/spec.md)

## Decisão

- **Projeção em leitura (R1).** `InvestmentIncomeAggregationService` monta, por requisição, o livro de proventos de todo o histórico: instituição, manuais e créditos de conta. Não há tabela, migration, backfill nem `INTEREST` sintético; a transação continua sendo a única fonte. `income`, `overview` e `holdings` leem o mesmo livro.
- **Elegibilidade (R2).** Crédito `POSTED` ou `RECONCILED`, em BRL, com categoria efetiva `rendimentos`, em conta bancária marcada como investimento, fora de transferência interna conciliada.
- **Precedência e pareamento (R6).** Instituição e manual prevalecem. O crédito pareado é ocultado, um para um, com mesma posição, até 5 dias de distância e diferença de até R$ 0,01 do líquido ou do bruto; para JCP, também 85% do bruto. A ordem é distância, data do crédito, ID da transação e chave da referência.
- **Ticker, tipo e posição (R3 a R5).** O código e a menção a JCP saem da descrição, decifrada só em memória. Com zero ou mais de um código, o item fica sem código. A posição da mesma conexão da conta tem preferência, depois a ativa; persistindo a ambiguidade, o item fica sem posição.
- **Possível duplicidade (R7).** Um manual sem par, mas com crédito exibido da mesma posição a até 5 dias, recebe `possibleDuplicate`. Nada é removido.
- **Agrupamento no servidor.** `byAsset` entrega valor, quantidade e percentual; o cliente não soma dinheiro (constituição XI).

## Limites conhecidos

- Valor líquido fora da tolerância, ou crédito a mais de 5 dias, aparece junto do registro da instituição ou manual.
- Descrição sem ticker reconhecível deixa o item em “Posição não identificada” e ele não participa do pareamento por posição.
- Units e ETFs terminados em `11` aparecem como “Aluguel de FII”; o tipo é só apresentação.
- Os créditos de conta continuam sendo receita no Dashboard; Proventos mostra a mesma renda com a origem indicada.
- O caixa ocioso do relatório de aportes não considera esses proventos (FR-015). Fica como follow-up.

## Alternativas consideradas

- **Persistir proventos de conta.** Criaria segunda fonte de verdade e exigiria backfill e reprocessamento a cada correção de categoria.
- **Gerar `INTEREST` sintético.** Misturaria dado inferido com dado informado pela instituição.
- **Deduplicar no cliente.** Totais de resumo e de posição divergiriam da lista.

## Consequências e verificação

Correção de categoria, valor ou marcação da conta reflete na próxima leitura. Cada leitura passa a decifrar os créditos elegíveis do histórico: sem consulta por item, mas com custo que cresce com o volume. Com 1.000 créditos sintéticos, a resposta passou de cerca de 6–10 ms para 31–38 ms, acima do limite de 2× planejado; o valor absoluto foi aceito até haver medição em extrato real. `WealthService` também chama `holdings()` e paga a agregação sem usar a renda.

Cobertura: `BankIncomeMatcherTest`, `BankIncomeClassifierTest`, `BankIncomeEligibilityTest`, `ResolvedIncomeLedgerTest` e `InvestmentBankIncomeIT`.
